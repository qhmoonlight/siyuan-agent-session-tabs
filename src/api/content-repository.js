/**
 * 会话正文读取。
 *
 * 单独一个仓库，不掺进 session-repository 的分页逻辑：列表用 lsSessions，
 * 每页 100 条、只取元数据；正文用 getSession，一次一个会话、返回几 MB。
 * 两者生命周期和成本完全不同，混在一起会让每次标题搜索都顺带下载正文。
 *
 * 默认只提取用户与助手说的话。thinking、toolCalls、snapshot、confirm、question
 * 都不进索引：它们不是「聊过什么」，而且占了响应体积的 90% 以上。
 * 0.6.0 的扩展范围会额外提取工具输出（toolCalls[].result）与附件名，
 * 由调用方明确选择范围后才启用。
 */
import {API} from "../constants.js";

/**
 * getSession 的响应里，正文可能出现在两个地方：
 * - entries：较新格式，数组，每项有 type 和 content；
 * - messages：方案里描述的旧格式，按消息对象处理。
 *
 * 实测思源 3.8.12 的 7 个会话，**都没有 messages 字段**，旧格式实际叫
 * messageHistory，而且它是纯字符串数组（每个元素一段消息文本，不带角色）。
 * 所以三条路都要认，优先级 entries → messages → messageHistory。
 */

/** entries 里算作"对话正文"的类型。其余一律跳过。 */
const TEXT_ENTRY_TYPES = new Set(["user", "assistant"]);

/**
 * 已知但明确不索引的类型。
 *
 * 把它们和"从没见过的类型"分开计数：thinking 有几百条是常态，
 * 混进 unknowns 会让诊断里的数字失去意义，看不出到底有没有新格式。
 */
const IGNORED_ENTRY_TYPES = new Set(["thinking", "snapshot", "confirm", "question", "error", "system"]);

/** 连续空白折叠成一个空格：中文里换行很多，不折叠会让摘要全是空行。 */
function normalizeText(value) {
    return String(value).replace(/\s+/g, " ").trim();
}

/**
 * 从 entries 里取正文。
 * content 只接受字符串；对象/数组形态（多模态消息）跳过，不 JSON.stringify，
 * 否则会把图片 base64 之类的东西整段塞进索引。
 */
function segmentsFromEntries(entries) {
    const segments = [];
    let unknown = 0;
    for (const entry of entries) {
        if (!entry || typeof entry !== "object") {
            continue;
        }
        const type = typeof entry.type === "string" ? entry.type : "";
        if (!TEXT_ENTRY_TYPES.has(type)) {
            if (type && !IGNORED_ENTRY_TYPES.has(type)) {
                unknown++;
            }
            continue;
        }
        if (typeof entry.content !== "string") {
            continue;
        }
        const text = normalizeText(entry.content);
        if (!text) {
            continue;
        }
        segments.push({role: type, text});
    }
    return {segments, unknown};
}

/**
 * 从 messages 取正文。
 *
 * 消息对象的字段名在不同版本里是 content / text 两种，role 可能是
 * user/assistant，也可能是 user/host。认不出来就跳过，不猜。
 */
function segmentsFromMessages(messages) {
    const segments = [];
    for (const message of messages) {
        if (!message || typeof message !== "object") {
            continue;
        }
        const role = message.role === "assistant" ? "assistant" : (message.role === "user" ? "user" : "");
        if (!role) {
            continue;
        }
        const raw = typeof message.content === "string" ? message.content
            : (typeof message.text === "string" ? message.text : "");
        const text = normalizeText(raw);
        if (text) {
            segments.push({role, text});
        }
    }
    return segments;
}

/**
 * 从 messageHistory 取正文。
 *
 * 这里是纯字符串，没有角色信息。思源的 messageHistory 只记用户说过的话
 * （实测 12 项全部是用户提问），所以统一记为 user。宁可少标一个角色，
 * 也不要把助手的话错标成用户。
 */
function segmentsFromHistory(history) {
    const segments = [];
    for (const item of history) {
        if (typeof item !== "string") {
            continue;
        }
        const text = normalizeText(item);
        if (text) {
            segments.push({role: "user", text});
        }
    }
    return segments;
}

/**
 * 从一段 HTML 里取附件文件名。
 *
 * 扩展搜索范围只认真正的附件引用（assets/ 路径），不索引整段 blockHTML：
 * 渲染后的 HTML 会把正文重复一遍，而且夹着大量标签与样式。
 * 只从 src / href / data-href 属性里取，避免把普通正文里提到的路径误当附件。
 */
function attachmentNamesFromHtml(html) {
    const names = [];
    const pattern = /(?:src|href|data-href)\s*=\s*["']([^"']+)["']/gi;
    let match;
    while ((match = pattern.exec(html)) !== null) {
        const value = String(match[1] || "").replace(/&amp;/g, "&");
        const marker = "assets/";
        const at = value.lastIndexOf(marker);
        if (at < 0) {
            continue;
        }
        let name = value.slice(at + marker.length).split(/[?#]/)[0];
        try {
            name = decodeURIComponent(name);
        } catch (error) {
            // 不是合法的百分号编码时按原文使用。
        }
        name = name.trim();
        if (name) {
            names.push(name);
        }
    }
    return names;
}

/**
 * 扩展范围：工具输出与附件名。
 *
 * 只从 assistant 条目的 toolCalls[].result 取工具输出（不取 arguments，
 * 参数里可能有文件内容或提示词，超出"工具输出"的范围）；附件名从
 * 条目的 blockHTML 属性里取，按文件名去重，同一附件只进索引一次。
 * 默认范围不调用这里，所以既有索引内容与测试结果保持不变。
 */
function extendedSegmentsFromEntries(entries) {
    const segments = [];
    const seenAssets = new Set();
    for (const entry of entries) {
        if (!entry || typeof entry !== "object") {
            continue;
        }
        const type = typeof entry.type === "string" ? entry.type : "";
        const toolCalls = Array.isArray(entry.toolCalls) ? entry.toolCalls : [];
        for (const call of toolCalls) {
            if (!call || typeof call !== "object" || typeof call.result !== "string") {
                continue;
            }
            const text = normalizeText(call.result);
            if (text) {
                segments.push({role: "assistant", text});
            }
        }
        if (typeof entry.blockHTML !== "string") {
            continue;
        }
        const names = [];
        for (const name of attachmentNamesFromHtml(entry.blockHTML)) {
            if (seenAssets.has(name)) {
                continue;
            }
            seenAssets.add(name);
            names.push(name);
        }
        if (names.length > 0) {
            segments.push({role: type === "user" ? "user" : "assistant", text: names.join(" ")});
        }
    }
    return segments;
}

/**
 * 把一次 getSession 的响应转成索引需要的形状。
 *
 * 返回 {segments, revision, updatedAt, unknowns}：
 * - segments 为 [{role, text}]，已折叠空白，可能为空数组；
 * - revision / updatedAt 从响应里取，取不到为 0；
 * - unknowns 是跳过的未知 entry 类型数量，进诊断用，不用来中断任何流程。
 *
 * scope 为 "extended" 时额外读取工具输出与附件名；默认 "text" 只读正文。
 */
export function extractSegments(payload, scope = "text") {
    const data = payload && typeof payload === "object" ? payload : {};
    const entries = Array.isArray(data.entries) ? data.entries : [];
    const messages = Array.isArray(data.messages) ? data.messages : [];
    const history = Array.isArray(data.messageHistory) ? data.messageHistory : [];

    let segments = [];
    let unknowns = 0;
    if (entries.length > 0) {
        const result = segmentsFromEntries(entries);
        segments = result.segments;
        unknowns = result.unknown;
        if (scope === "extended") {
            segments = segments.concat(extendedSegmentsFromEntries(entries));
        }
    } else if (history.length > 0) {
        // 实测 3.8.12 的 getSession 返回里没有 messages，
        // 旧格式实际是 messageHistory（纯字符串数组），它才是 entries 之外的较新来源。
        // 所以这里让它优先于 messages：两者并存时，messages 是更老的一版。
        segments = segmentsFromHistory(history);
    } else if (messages.length > 0) {
        segments = segmentsFromMessages(messages);
    }

    const revision = Number(data.revision);
    const updatedAt = Number(data.updatedAt);
    return {
        segments,
        revision: Number.isFinite(revision) ? revision : 0,
        updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0,
        unknowns,
    };
}

/**
 * 创建正文仓库。
 *
 * request 是 src/api/request.js 的 createRequester() 返回值，
 * isAlive 用来在插件卸载后丢弃迟到的响应。
 * scopeSource 返回当前的搜索范围（"text" / "extended"）；fetch 的显式 scope 优先。
 */
export function createContentRepository(request, isAlive, scopeSource = () => "text") {
    return {
        /**
         * 读一个会话的正文。
         *
         * 返回 {ok: true, segments, revision, updatedAt} 或 {ok: false, code, msg}。
         * 不改任何状态：缓存、去重、失效判断都在 content-index 里。
         */
        async fetch(id, scope) {
            if (typeof id !== "string" || !id) {
                return {ok: false, code: 400, msg: "invalid id"};
            }
            if (typeof isAlive === "function" && !isAlive()) {
                return {ok: false, code: -1, msg: "aborted"};
            }
            const result = await request(API + "/getSession", {id});
            if (!result || result.ok !== true) {
                return {ok: false, code: (result && result.code) || -1, msg: (result && result.msg) || ""};
            }
            const activeScope = scope !== undefined ? scope
                : (typeof scopeSource === "function" ? scopeSource() : "text");
            const extracted = extractSegments(result.data, activeScope === "extended" ? "extended" : "text");
            return Object.assign({ok: true}, extracted);
        },
    };
}
