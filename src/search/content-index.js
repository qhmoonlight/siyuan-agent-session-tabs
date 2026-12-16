/**
 * 插件级正文索引。
 *
 * 职责只有一件：把"某个会话的正文"变成可搜索的片段，并保证不重复读、不无限读。
 * 它不认识 DOM，也不认识查找器：进度通过回调交出去，UI 怎么画由查找器决定。
 *
 * 四层防护，缺一层都会在真实数据上翻车：
 * 1. 磁盘索引（可选，默认开）——重开查找器、重启思源后还能直接读，
 *    不必再为同样的正文走一遍思源接口；
 * 2. 内存热缓存（会话数 + 字符数双上限，LRU 淘汰）——防重复读盘/读接口；
 * 3. 扫描上限 scanLimit——真实 getSession 一条就是几 MB，
 *    正文占不到 10%，几百个会话全扫一遍是几百 MB 的 JSON 解析；
 * 4. 并发上限 + 批次边界——一次只允许 2 个在途，每完成 8 个让出一次渲染。
 */
import {
    CONTENT_BATCH,
    CONTENT_CACHE_CHARS,
    CONTENT_CACHE_SESSIONS,
    CONTENT_CONCURRENCY,
    CONTENT_SAVE_DELAY,
    CONTENT_SCAN_LIMIT,
    normalizeContentScanLimit,
} from "../constants.js";
import {scoreCandidate, sortResults} from "./query.js";

/** 字符数估算：只算正文，不算对象开销，所以这是个下界，够用来防失控。 */
function charCount(segments) {
    let total = 0;
    for (const segment of segments) {
        total += segment.text.length;
    }
    return total;
}

/**
 * 创建一个正文索引。
 *
 * options:
 * - repository: createContentRepository() 的返回值
 * - storage: createContentIndexStorage() 的返回值，可选。
 *   不传就是纯内存模式（持久化关掉时的形态）。
 * - persist: () => boolean，可选。每次都问一遍而不是创建时取一次值：
 *   用户在设置里关掉持久化，应当立刻停止写盘。
 * - isAlive: () => boolean，插件是否还活着
 * - warn: (key, ...args) => void，诊断用
 * - scanLimit: 候选上限，可传数字或 () => 数字。
 *   传函数是因为设置面板改完要立刻生效：索引是插件级长生命周期的，
 *   创建时取一次值会让用户改完设置还得重载插件才管用。
 */
export function createContentIndex(options) {
    const repository = options.repository;
    const storage = options.storage || null;
    const persistSource = typeof options.persist === "function"
        ? options.persist
        : () => options.persist !== false;
    const isAlive = typeof options.isAlive === "function" ? options.isAlive : () => true;
    const warn = typeof options.warn === "function" ? options.warn : () => {};
    const scanLimitSource = typeof options.scanLimit === "function"
        ? options.scanLimit
        : () => (options.scanLimit === undefined ? CONTENT_SCAN_LIMIT : options.scanLimit);
    const concurrency = Number(options.concurrency) > 0 ? Number(options.concurrency) : CONTENT_CONCURRENCY;
    const batch = Number(options.batch) > 0 ? Number(options.batch) : CONTENT_BATCH;
    const saveDelay = Number(options.saveDelay) >= 0 ? Number(options.saveDelay) : CONTENT_SAVE_DELAY;

    /** 持久化是否处于打开状态：关掉时不再往磁盘写新内容。 */
    function persisting() {
        return !!storage && persistSource() && !disposed && isAlive();
    }

    /**
     * 能不能读磁盘。
     *
     * 比 persisting() 宽一档：关掉「保留正文索引」只是停止继续落盘，
     * 已经写过的文件仍然可以拿来用——否则用户一关开关，
     * 磁盘上那份索引就成了既不会再更新、也永远不会被读到的死数据，
     * 只有手动点「清除正文索引」才消失，这说不通。
     */
    function readable() {
        return !!storage && !disposed && isAlive();
    }

    /** 每次搜索开始时读一次当前上限，保证设置改动立即生效。 */
    function currentScanLimit() {
        return normalizeContentScanLimit(scanLimitSource());
    }

    /**
     * 热缓存：sessionId → {updatedAt, loadedRevision, segments, chars, lastUsed}
     * 只放"已经读完的正文"，加载中/失败的不进缓存（失败会在下一轮重试）。
     */
    const cache = new Map();
    /** 在途请求去重：sessionId → Promise，避免快速输入时对同一会话发两遍。 */
    const inflight = new Map();

    let cachedChars = 0;
    let disposed = false;
    /** 待写盘的 id 集合 + 一个延迟定时器：一次搜索里几十条正文只写一次。 */
    const dirty = new Set();
    let saveTimer = 0;

    /** 把脏条目排队落盘。写失败只记诊断，不阻塞搜索。 */
    function scheduleSave() {
        if (!storage || dirty.size === 0) {
            return;
        }
        if (saveTimer) {
            return;
        }
        saveTimer = window.setTimeout(() => {
            saveTimer = 0;
            void flushSaves();
        }, saveDelay);
    }

    async function flushSaves() {
        if (!persisting() || dirty.size === 0) {
            dirty.clear();
            return;
        }
        const ids = Array.from(dirty);
        dirty.clear();
        for (const id of ids) {
            const entry = cache.get(id);
            if (!entry) {
                continue;
            }
            // persisting() 每次重新判：用户可能正写到一半关掉了开关。
            if (!persisting()) {
                return;
            }
            try {
                await storage.upsert({
                    id,
                    updatedAt: entry.updatedAt,
                    revision: entry.loadedRevision,
                    segments: entry.segments,
                });
            } catch (error) {
                warn("content-index-save", "正文索引写盘失败：" +
                    String((error && error.message) || error).slice(0, 120));
            }
        }
    }

    /** LRU 淘汰：先按会话数，再按字符数；正在用的最后淘汰。 */
    function evict() {
        while (cache.size > CONTENT_CACHE_SESSIONS || cachedChars > CONTENT_CACHE_CHARS) {
            let oldestKey = "";
            let oldestAt = Infinity;
            for (const [key, entry] of cache) {
                if (entry.lastUsed < oldestAt) {
                    oldestAt = entry.lastUsed;
                    oldestKey = key;
                }
            }
            if (!oldestKey) {
                return;
            }
            const entry = cache.get(oldestKey);
            cachedChars -= entry.chars;
            cache.delete(oldestKey);
        }
    }

    function put(id, value) {
        const existing = cache.get(id);
        if (existing) {
            cachedChars -= existing.chars;
        }
        const entry = Object.assign({}, value, {lastUsed: Date.now()});
        cache.set(id, entry);
        cachedChars += entry.chars;
        evict();
    }

    /** 从磁盘读一条，读到了就放进热缓存。没存过/版本不对/读坏了返回 null。 */
    async function loadFromDisk(id, updatedAt) {
        if (!readable()) {
            return null;
        }
        let record = null;
        try {
            record = await storage.getEntry(id);
        } catch (error) {
            warn("content-index-load", "正文索引读盘失败：" +
                String((error && error.message) || error).slice(0, 120));
            return null;
        }
        if (!record) {
            return null;
        }
        if (disposed || !isAlive()) {
            return null;
        }
        put(id, {
            updatedAt: record.updatedAt || updatedAt || 0,
            loadedRevision: record.revision || 0,
            segments: record.segments,
            chars: record.chars || 0,
        });
        return record;
    }

    /**
     * 读一个会话的正文。
     *
     * 顺序是「内存热缓存 → 磁盘索引 → 思源接口」，三层各管一件事：
     * - 内存：这次会话里重复搜同一个词，不该再读盘；
     * - 磁盘：重开查找器、重启思源后，不该再走一遍几 MB 的 getSession；
     * - 接口：前两层都没有，才是真的第一次见到这个会话。
     *
     * 返回 {ok: true, segments, stale} 或 {ok: false, code}。
     * stale 表示拿到手的 updatedAt 与列表不一致，命中可以显示但要标记。
     */
    async function load(id, updatedAt) {
        if (disposed || !isAlive()) {
            return {ok: false, code: -1, aborted: true};
        }
        const hit = cache.get(id);
        if (hit) {
            hit.lastUsed = Date.now();
            if (!updatedAt || hit.updatedAt === updatedAt) {
                return {ok: true, segments: hit.segments, stale: false};
            }
            // 版本对不上：仍然交给调用方先显示，但要标陈旧；不在这里静默重读，
            // 否则每次搜索都会退化成全量刷新。
            return {ok: true, segments: hit.segments, stale: true};
        }
        const pending = inflight.get(id);
        if (pending) {
            return pending;
        }
        // 磁盘给了旧版本时要补读一次，但补读不能在这里发起：
        // 此刻 inflight 里还挂着本次 load，refreshFromRepository 的第一句
        // 就会因为「这个 id 正在读」而直接 return，补读永远不会发生。
        // 所以先记下意图，等 inflight 清干净之后（finally）再补。
        let wantRefresh = false;
        const promise = (async () => {
            // 先试磁盘。命中且版本一致就直接用，省掉一次真实请求。
            const fromDisk = await loadFromDisk(id, updatedAt);
            if (disposed || !isAlive()) {
                return {ok: false, code: -1, aborted: true};
            }
            if (fromDisk) {
                const stale = !!updatedAt && fromDisk.updatedAt !== updatedAt;
                if (!stale) {
                    return {ok: true, segments: fromDisk.segments, stale: false};
                }
                // 磁盘上是旧版本：先把它当陈旧结果交出去，同时安排后台重读。
                // 不在这里 await 重读，否则又变成"每次搜索都等一遍接口"。
                wantRefresh = true;
                return {ok: true, segments: fromDisk.segments, stale: true};
            }
            const result = await fetchAndCache(id, updatedAt);
            return result;
        })();
        inflight.set(id, promise);
        try {
            return await promise;
        } finally {
            inflight.delete(id);
            if (wantRefresh && !disposed && isAlive()) {
                void refreshFromRepository(id, updatedAt);
            }
        }
    }

    /** 走思源接口读一次，成功后放进热缓存并标记待落盘。 */
    async function fetchAndCache(id, updatedAt) {
        const result = await repository.fetch(id);
        if (disposed || !isAlive()) {
            return {ok: false, code: -1, aborted: true};
        }
        if (!result || result.ok !== true) {
            return {ok: false, code: (result && result.code) || -1};
        }
        if (result.unknowns > 0) {
            warn("content-unknown-entry", String(result.unknowns) + " 个未知类型的条目已跳过");
        }
        put(id, {
            updatedAt: result.updatedAt || updatedAt || 0,
            loadedRevision: result.revision || 0,
            segments: result.segments,
            chars: charCount(result.segments),
        });
        // 新读到的不进 inflight：它是后台补读，不该挡住后续对同一 id 的查询。
        dirty.add(id);
        scheduleSave();
        return {ok: true, segments: result.segments, stale: false};
    }

    /**
     * 后台补读：磁盘上是旧版本时调用。
     *
     * 不 await、不写 inflight、不抛异常——它只是"顺手把新版本读回来"，
     * 失败了下次搜索还会再试。这正是陈旧命中"先显示后刷新"的落点。
     */
    async function refreshFromRepository(id, updatedAt) {
        if (disposed || !isAlive() || inflight.has(id)) {
            return;
        }
        const promise = fetchAndCache(id, updatedAt).catch(() => null);
        inflight.set(id, promise);
        try {
            await promise;
        } finally {
            inflight.delete(id);
        }
    }

    /**
     * 用当前列表元数据校正缓存。
     *
     * complete 为 true 时才能删掉已经不存在的会话；部分列表只更新已知条目，
     * 否则一次翻页失败就会把整批缓存清空。
     */
    function reconcile(sessions, complete) {
        const alive = new Set();
        for (const session of sessions) {
            if (!session || typeof session.id !== "string") {
                continue;
            }
            alive.add(session.id);
            const entry = cache.get(session.id);
            if (entry && session.updatedAt && entry.updatedAt !== session.updatedAt) {
                // 标记成过期而不是删除：旧命中还能先显示，省得重新等一次请求。
                entry.updatedAt = 0;
            }
        }
        if (!complete) {
            return;
        }
        for (const id of Array.from(cache.keys())) {
            if (!alive.has(id)) {
                cachedChars -= cache.get(id).chars;
                cache.delete(id);
            }
        }
        // 磁盘索引同样只在"列表完整"时清理：部分列表里没出现的会话
        // 只是这一轮没拉到，不代表被删了。清磁盘比清内存贵得多，更该谨慎。
        if (persisting()) {
            void pruneDisk(alive);
        }
    }

    /** 删掉磁盘上已经不存在的会话。失败只记诊断，不影响搜索。 */
    async function pruneDisk(aliveIds) {
        if (!persisting()) {
            return;
        }
        let metas = [];
        try {
            metas = await storage.listMeta();
        } catch (error) {
            return;
        }
        for (const meta of metas) {
            if (aliveIds.has(meta.id)) {
                continue;
            }
            if (!persisting()) {
                return;
            }
            try {
                await storage.remove(meta.id);
            } catch (error) {
                warn("content-index-prune", "清理已删除会话的正文索引失败：" +
                    String((error && error.message) || error).slice(0, 120));
            }
        }
    }

    /**
     * 对一个候选集合做正文搜索，边搜边回调，不阻塞首屏。
     *
     * 参数：
     * - candidates: [{id, title, updatedAt}]
     * - query: 已规整的小写查询词
     * - onBatch(results, progress): 每批完成后回调
     * - isCurrent: () => boolean，查询代号是否还有效
     *
     * 返回最终 progress：{scanned, total, failed, stale, limited}
     */
    async function search(params) {
        const candidates = Array.isArray(params.candidates) ? params.candidates : [];
        const query = params.query || "";
        const onBatch = typeof params.onBatch === "function" ? params.onBatch : () => {};
        const isCurrent = typeof params.isCurrent === "function" ? params.isCurrent : () => true;

        const scanLimit = currentScanLimit();
        const limited = candidates.length > scanLimit;
        const targets = limited ? candidates.slice(0, scanLimit) : candidates;
        // limit 一并带出去：状态区要按「候选超过 N 个」的原话说明，
        // 只给 skipped 的话 UI 只能自己猜上限是多少，容易和设置对不上。
        const progress = {scanned: 0, total: targets.length, failed: 0, stale: 0, limited, limit: scanLimit, skipped: candidates.length - targets.length};
        const results = [];
        let index = 0;

        while (index < targets.length) {
            if (disposed || !isAlive() || !isCurrent()) {
                break;
            }
            // 一批最多 batch 个，批内并发受 concurrency 限制。
            const batchItems = targets.slice(index, index + batch);
            index += batchItems.length;
            for (let start = 0; start < batchItems.length; start += concurrency) {
                if (disposed || !isAlive() || !isCurrent()) {
                    break;
                }
                const slice = batchItems.slice(start, start + concurrency);
                const settled = await Promise.all(slice.map(async (candidate) => {
                    const loaded = await load(candidate.id, candidate.updatedAt);
                    return {candidate, loaded};
                }));
                for (const {candidate, loaded} of settled) {
                    progress.scanned++;
                    if (!loaded.ok) {
                        // 单条失败只记自己，不中止整轮：否则一个坏会话就让搜索全废。
                        progress.failed++;
                        continue;
                    }
                    if (loaded.stale) {
                        progress.stale++;
                    }
                    const scored = scoreCandidate(candidate, loaded.segments, query);
                    if (scored.score <= 0) {
                        continue;
                    }
                    results.push({
                        session: candidate,
                        score: scored.score,
                        match: scored.match,
                        stale: loaded.stale,
                    });
                }
            }
            if (!isCurrent()) {
                break;
            }
            onBatch(sortResults(results), Object.assign({}, progress));
        }

        return {results: sortResults(results), progress};
    }

    /** 取消并释放：卸载时调一次，之后所有回调都静默。 */
    function dispose() {
        if (saveTimer) {
            window.clearTimeout(saveTimer);
            saveTimer = 0;
        }
        // 卸载前把攒着的正文写掉：否则这次搜到的东西下次还得重新拉。
        // 不 await，卸载流程不该被写盘拖住；storage 自己也做了 isAlive 保护。
        void flushSaves();
        disposed = true;
        cache.clear();
        cachedChars = 0;
        inflight.clear();
        dirty.clear();
    }

    return {
        search,
        reconcile,
        dispose,
        /** 立刻把待写的正文落盘。测试与「立即保存」用。 */
        flush: () => flushSaves(),
        /** 设置里清除正文索引时调用：取消待写任务并删掉磁盘上的索引（内存缓存保留）。 */
        clearDisk: async () => {
            if (!storage) {
                return true;
            }
            dirty.clear();
            if (saveTimer) {
                window.clearTimeout(saveTimer);
                saveTimer = 0;
            }
            return storage.clear();
        },
        /**
         * 设置面板用：磁盘上正文索引的占用情况 {entries, chars, bytes, totalBytes}。
         * 没有配置持久化层时返回 available:false，由界面决定怎么显示。
         */
        diskStats: async () => {
            if (!storage) {
                return {available: false, entries: 0, chars: 0, bytes: 0, totalBytes: 0};
            }
            try {
                const stats = await storage.diskStats();
                return Object.assign({available: true}, stats);
            } catch (error) {
                warn("content-index-stats", "读取正文索引占用失败：" +
                    String((error && error.message) || error).slice(0, 120));
                return {available: false, entries: 0, chars: 0, bytes: 0, totalBytes: 0};
            }
        },
        /** 测试与诊断用：当前缓存了哪些会话。 */
        keys: () => Array.from(cache.keys()),
        stats: () => ({sessions: cache.size, chars: cachedChars, inflight: inflight.size, disposed}),
    };
}
