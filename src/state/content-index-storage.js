/**
 * 正文索引的本地持久化。
 *
 * 为什么单独一个文件而不是塞进 agent-tabs.json：
 * 1. agent-tabs.json 是页签与设置，体积小、每次操作都写；正文索引动辄几 MB，
 *    混在一起会让「关个页签」也触发几 MB 的写盘。
 * 2. 正文属于会话内容，用户可能想单独清掉它而保留页签顺序。
 * 3. 备份与云同步里这两类数据的敏感度不同，分开才能单独解释。
 *
 * 结构是「一份清单 + 每个会话一个文件」：
 * - manifest.json 只放元数据（id / updatedAt / 字符数 / 最后使用时间），
 *   打开查找器时只读它，开销恒定，不随会话数增长；
 * - <编码id>.json 放正文片段，只有真的搜到这个会话才读。
 * 整份索引塞一个文件的话，读清单就等于读全部正文，按需读取就无从谈起。
 */
import {CONTENT_PARSER_VERSION} from "../constants.js";

/** 存储目录名。改动它等于让旧索引失联，所以带版本号。 */
export const CONTENT_STORAGE_DIR = "agent-session-content-v1";
export const CONTENT_MANIFEST_NAME = CONTENT_STORAGE_DIR + "/manifest.json";

/**
 * 会话 id 转文件名。
 *
 * 会话 id 目前都是 `20261112161445-nkh6r6o` 这种安全字符，但存储层不能
 * 假设这一点：id 里出现 `/` 会把条目写到别的目录，出现 `..` 更是路径穿越。
 * 这里把不安全字符逐个转成 `_` 加四位十六进制码位，是单射，
 * 不同 id 不会撞成同一个文件。
 */
export function encodeEntryName(id) {
    const raw = String(id || "");
    let name = "";
    for (const ch of raw) {
        if (/[A-Za-z0-9_-]/.test(ch)) {
            name += ch;
        } else {
            name += "_" + ch.codePointAt(0).toString(16).padStart(4, "0");
        }
    }
    if (!name) {
        return "_";
    }
    // 文件名过长在部分文件系统上会直接失败，截断后加一段派生后缀避免撞名。
    if (name.length > 120) {
        let hash = 0;
        for (let index = 0; index < name.length; index++) {
            hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
        }
        name = name.slice(0, 100) + "-" + hash.toString(16);
    }
    return name;
}

/** 条目文件的完整存储名。 */
export function entryPath(id) {
    return CONTENT_STORAGE_DIR + "/" + encodeEntryName(id) + ".json";
}

function isPlainObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}

/**
 * 字符串按 UTF-8 编码后的字节数。
 *
 * 设置页要显示索引占用空间，而索引文件是 UTF-8 的 JSON：
 * 中文一个字 3 字节，直接拿字符串 length 当大小会少算三分之二。
 * 不用 TextEncoder / Blob 是为了在测试桩与各种渲染进程里都能跑。
 */
export function utf8Bytes(text) {
    let bytes = 0;
    const value = String(text);
    for (let index = 0; index < value.length; index++) {
        const code = value.charCodeAt(index);
        if (code < 0x80) {
            bytes += 1;
        } else if (code < 0x800) {
            bytes += 2;
        } else if (code >= 0xd800 && code <= 0xdbff && index + 1 < value.length) {
            // 代理对合起来是一个 4 字节的码位，低半区跳过。
            bytes += 4;
            index++;
        } else {
            bytes += 3;
        }
    }
    return bytes;
}

function sanitizeSegments(raw) {
    if (!Array.isArray(raw)) {
        return [];
    }
    const segments = [];
    for (const item of raw) {
        if (!isPlainObject(item)) {
            continue;
        }
        const text = typeof item.text === "string" ? item.text : "";
        if (!text) {
            continue;
        }
        segments.push({role: item.role === "assistant" ? "assistant" : "user", text});
    }
    return segments;
}

/** 一段正文的字符数。和 content-index.js 里的口径保持一致（只算正文字符）。 */
function textChars(segments) {
    let total = 0;
    for (const segment of segments) {
        total += segment.text.length;
    }
    return total;
}

/**
 * 清单解析。
 *
 * 解析失败一律返回空清单而不是抛错：索引坏了顶多是「第一次搜索慢一点」，
 * 但抛错会让插件在 onload 阶段整个挂掉，用户连界面都看不到。
 * parserVersion 对不上时整批作废——提取规则变了，旧片段就不能再用。
 */
export function parseManifest(raw) {
    const empty = {schemaVersion: 1, parserVersion: CONTENT_PARSER_VERSION, entries: [], chars: 0, bytes: 0, lastWriteAt: 0};
    if (!isPlainObject(raw)) {
        return empty;
    }
    if (raw.parserVersion !== CONTENT_PARSER_VERSION) {
        return empty;
    }
    const entries = [];
    let chars = 0;
    let bytes = 0;
    const list = Array.isArray(raw.entries) ? raw.entries : [];
    for (const item of list) {
        if (!isPlainObject(item)) {
            continue;
        }
        const id = typeof item.id === "string" ? item.id : "";
        if (!id) {
            continue;
        }
        const charCount = Number(item.chars);
        const byteCount = Number(item.bytes);
        const entry = {
            id,
            updatedAt: Number(item.updatedAt) || 0,
            revision: Number(item.revision) || 0,
            chars: Number.isFinite(charCount) && charCount > 0 ? charCount : 0,
            segments: Number(item.segments) || 0,
            lastUsed: Number(item.lastUsed) || 0,
            // 0.5.x 的清单没有 scope，按默认的正文范围处理；扩展范围条目不能复用。
            scope: item.scope === "extended" ? "extended" : "text",
            // 0.4.0 写出的清单没有 bytes，先记 0，第一次读占用时再补算。
            bytes: Number.isFinite(byteCount) && byteCount > 0 ? byteCount : 0,
        };
        chars += entry.chars;
        bytes += entry.bytes;
        entries.push(entry);
    }
    return {
        schemaVersion: 1,
        parserVersion: CONTENT_PARSER_VERSION,
        entries,
        chars,
        bytes,
        lastWriteAt: Number(raw.lastWriteAt) || 0,
    };
}

/**
 * 创建持久化层。
 *
 * options:
 * - plugin: 思源 Plugin 实例，只需要 loadData / saveData / removeData
 * - isAlive: () => boolean
 * - warn: (key, ...args) => void
 * - budgetChars / budgetEntries: 磁盘预算，超出按 lastUsed 淘汰
 *
 * 所有方法都不抛异常：持久化是"加速层"，坏了要退化成纯内存模式，
 * 不能让正文搜索因此不可用。
 */
export function createContentIndexStorage(options) {
    const plugin = options.plugin;
    const isAlive = typeof options.isAlive === "function" ? options.isAlive : () => true;
    const warn = typeof options.warn === "function" ? options.warn : () => {};
    const budgetChars = Number(options.budgetChars) > 0 ? Number(options.budgetChars) : 0;
    const budgetEntries = Number(options.budgetEntries) > 0 ? Number(options.budgetEntries) : 0;

    /** 清单在内存里的副本：省得每读一个条目都重读整份清单。 */
    let manifest = {schemaVersion: 1, parserVersion: CONTENT_PARSER_VERSION, entries: [], chars: 0, bytes: 0, lastWriteAt: 0};
    let manifestLoaded = false;
    /** 写队列：同一个 id 的写要串行，不同 id 之间不需要。 */
    const writeChain = new Map();
    let disposed = false;

    async function readManifest() {
        if (manifestLoaded) {
            return manifest;
        }
        manifestLoaded = true;
        try {
            const raw = await plugin.loadData(CONTENT_MANIFEST_NAME);
            manifest = parseManifest(raw);
        } catch (error) {
            // 文件不存在是最常见的情况（第一次用），不该刷警告。
            manifest = {schemaVersion: 1, parserVersion: CONTENT_PARSER_VERSION, entries: [], chars: 0, bytes: 0, lastWriteAt: 0};
        }
        return manifest;
    }

    function findMeta(id) {
        return manifest.entries.find((item) => item.id === id) || null;
    }

    function dropMeta(id) {
        const index = manifest.entries.findIndex((item) => item.id === id);
        if (index < 0) {
            return false;
        }
        manifest.chars -= manifest.entries[index].chars;
        if (manifest.chars < 0) {
            manifest.chars = 0;
        }
        manifest.bytes -= manifest.entries[index].bytes || 0;
        if (manifest.bytes < 0) {
            manifest.bytes = 0;
        }
        manifest.entries.splice(index, 1);
        return true;
    }

    /** 预算超了就按 lastUsed 淘汰最旧的条目文件。 */
    async function trim() {
        if (!budgetEntries && !budgetChars) {
            return;
        }
        const sorted = manifest.entries.slice().sort((left, right) => left.lastUsed - right.lastUsed);
        while (sorted.length > 0) {
            const overEntries = budgetEntries > 0 && manifest.entries.length > budgetEntries;
            const overChars = budgetChars > 0 && manifest.chars > budgetChars;
            if (!overEntries && !overChars) {
                return;
            }
            const victim = sorted.shift();
            await removeEntry(victim.id);
        }
    }

    async function writeManifest() {
        const previousWriteAt = manifest.lastWriteAt || 0;
        manifest.lastWriteAt = Date.now();
        try {
            await plugin.saveData(CONTENT_MANIFEST_NAME, {
                schemaVersion: 1,
                parserVersion: CONTENT_PARSER_VERSION,
                chars: manifest.chars,
                bytes: manifest.bytes,
                entries: manifest.entries,
                lastWriteAt: manifest.lastWriteAt,
            });
            return true;
        } catch (error) {
            manifest.lastWriteAt = previousWriteAt;
            warn("content-index-write", "写入正文索引清单失败：" +
                String((error && error.message) || error).slice(0, 120));
            return false;
        }
    }

    /**
     * 从清单里摘掉一条并发起写回。
     *
     * 只改内存不写盘的话，磁盘上会一直留着这条元数据：下次启动又读回来，
     * 又读条目文件、又失败、又摘掉——每次都要走一遍。这里顺手写回，
     * 让坏数据不会反复冒头。
     */
    function discard(id) {
        if (dropMeta(id)) {
            void writeManifest();
        }
    }

    /** 读一个会话的正文片段。没存过、版本不对、范围不同、文件坏了都返回 null。 */
    async function getEntry(id, scope = "text") {
        if (disposed || !isAlive() || !id) {
            return null;
        }
        const normalizedScope = scope === "extended" ? "extended" : "text";
        const loaded = await readManifest();
        const meta = loaded.entries.find((item) => item.id === id);
        if (!meta || (meta.scope || "text") !== normalizedScope) {
            return null;
        }
        let raw = null;
        try {
            raw = await plugin.loadData(entryPath(id));
        } catch (error) {
            // 清单里有、文件读不到：说明被外部删了或写失败过，把元数据清掉。
            discard(id);
            return null;
        }
        if (!isPlainObject(raw) || raw.parserVersion !== CONTENT_PARSER_VERSION) {
            discard(id);
            return null;
        }
        if ((raw.scope === "extended" ? "extended" : "text") !== normalizedScope) {
            return null;
        }
        const segments = sanitizeSegments(raw.segments);
        if (segments.length === 0) {
            discard(id);
            return null;
        }
        return {
            id,
            updatedAt: Number(raw.updatedAt) || 0,
            revision: Number(raw.revision) || 0,
            segments,
            chars: textChars(segments),
        };
    }

    /** 内存里已有的正文落盘。同一个 id 的写串行，避免两次写交错。 */
    function upsert(entry) {
        if (disposed || !isAlive() || !entry || !entry.id) {
            return Promise.resolve(false);
        }
        const id = entry.id;
        const previous = writeChain.get(id) || Promise.resolve(true);
        const task = previous.then(async () => {
            if (disposed || !isAlive()) {
                return false;
            }
            const loaded = await readManifest();
            const segments = sanitizeSegments(entry.segments);
            if (segments.length === 0) {
                return false;
            }
            const chars = textChars(segments);
            const scope = entry.scope === "extended" ? "extended" : "text";
            const record = {
                schemaVersion: 1,
                parserVersion: CONTENT_PARSER_VERSION,
                id,
                scope,
                updatedAt: Number(entry.updatedAt) || 0,
                revision: Number(entry.revision) || 0,
                chars,
                segments,
            };
            // 记录写入文件后的 UTF-8 字节数：设置页的占用空间直接累加它。
            const bytes = utf8Bytes(JSON.stringify(record));
            const ok = await (async () => {
                try {
                    await plugin.saveData(entryPath(id), record);
                    return true;
                } catch (error) {
                    warn("content-index-write", "写入正文索引条目失败：" +
                        String((error && error.message) || error).slice(0, 120));
                    return false;
                }
            })();
            if (!ok) {
                return false;
            }
            dropMeta(id);
            loaded.entries.push({
                id,
                updatedAt: Number(entry.updatedAt) || 0,
                revision: Number(entry.revision) || 0,
                chars,
                segments: segments.length,
                lastUsed: Date.now(),
                scope,
                bytes,
            });
            loaded.chars += chars;
            loaded.bytes += bytes;
            await writeManifest();
            await trim();
            return true;
        });
        writeChain.set(id, task.catch(() => false));
        task.catch(() => false).then(() => {
            if (writeChain.get(id) === task) {
                writeChain.delete(id);
            }
        });
        return task;
    }

    /** 删掉一个条目（文件 + 清单）。 */
    async function removeEntry(id) {
        if (!id) {
            return false;
        }
        const loaded = await readManifest();
        const existed = dropMeta(id);
        try {
            await plugin.removeData(entryPath(id));
        } catch (error) {
            // 文件本来就不存在时 removeData 也会 reject，不算错误。
        }
        if (existed) {
            await writeManifest();
        }
        return existed;
    }

    /** 全部清掉。先删条目再删清单，中途失败时清单还在，还能再清一次。 */
    async function clear() {
        if (disposed) {
            return true;
        }
        // 范围切换或清除时可能正好有写盘任务在途：先等它们落完，
        // 否则旧范围的条目可能在清空之后又写回来。
        try {
            await Promise.all(Array.from(writeChain.values()));
        } catch (error) {
            // 写失败的任务不阻塞清除。
        }
        const loaded = await readManifest();
        const ids = loaded.entries.map((item) => item.id);
        for (const id of ids) {
            try {
                await plugin.removeData(entryPath(id));
            } catch (error) {
                // 单个条目删不掉不阻塞其余条目。
            }
        }
        manifest = {schemaVersion: 1, parserVersion: CONTENT_PARSER_VERSION, entries: [], chars: 0, bytes: 0, lastWriteAt: 0};
        try {
            await plugin.removeData(CONTENT_MANIFEST_NAME);
        } catch (error) {
            // 清单不存在时也会 reject。
        }
        manifestLoaded = true;
        return true;
    }

    /** 只读清单：打开查找器时查"哪些会话本地已有正文"，不读正文本体。 */
    async function listMeta() {
        const loaded = await readManifest();
        return loaded.entries.slice();
    }

    /**
     * 磁盘上正文索引的占用情况（条数、字符数、字节数），设置面板用。
     *
     * 0.4.0 的清单没有 bytes：第一次读占用时逐条读文件补算并写回，
     * 以后打开设置就只读清单。读不到的条目（被外部删了）不计字节，条数照算。
     * 返回的 totalBytes 含清单文件本身的估算大小，用来显示「约多少」。
     */
    async function diskStats() {
        const loaded = await readManifest();
        let repaired = false;
        for (const entry of loaded.entries) {
            if (entry.bytes > 0 || entry.chars <= 0) {
                continue;
            }
            try {
                const raw = await plugin.loadData(entryPath(entry.id));
                if (!isPlainObject(raw)) {
                    continue;
                }
                entry.bytes = utf8Bytes(JSON.stringify(raw));
                loaded.bytes += entry.bytes;
                repaired = true;
            } catch (error) {
                // 文件不存在：占用里不计它，元数据留给正常的读路径去清理。
            }
        }
        if (repaired) {
            await writeManifest();
        }
        const manifestBytes = utf8Bytes(JSON.stringify({
            schemaVersion: 1,
            parserVersion: CONTENT_PARSER_VERSION,
            chars: loaded.chars,
            bytes: loaded.bytes,
            entries: loaded.entries,
            lastWriteAt: loaded.lastWriteAt || 0,
        }));
        return {
            entries: loaded.entries.length,
            chars: loaded.chars,
            bytes: loaded.bytes,
            totalBytes: loaded.bytes + manifestBytes,
            loaded: manifestLoaded,
            lastWriteAt: loaded.lastWriteAt || 0,
        };
    }

    function dispose() {
        disposed = true;
        writeChain.clear();
    }

    return {
        getEntry,
        upsert,
        remove: removeEntry,
        clear,
        listMeta,
        diskStats,
        dispose,
        /** 测试与诊断用。 */
        stats: () => ({entries: manifest.entries.length, chars: manifest.chars, bytes: manifest.bytes, loaded: manifestLoaded, lastWriteAt: manifest.lastWriteAt || 0}),
    };
}
