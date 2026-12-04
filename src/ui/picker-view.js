/**
 * 查找器的纯展示逻辑。
 *
 * 单独成文件是为了把「怎么画一条结果」和「怎么用思源 Dialog 承载」
 * 分开：前者是纯函数，不依赖 siyuan 模块，可以直接在 Node 里测；
 * 后者在 ui/session-picker.js 里，只有它需要 import 思源的 Dialog。
 */
import {escapeHtml} from "../utils/dom.js";

/**
 * 查找器弹窗宽度。
 *
 * 0.3.0 写死 560px：长标题在标题、状态、时间三列挤成一行时会被压成省略号。
 * 这里给一个桌面端更宽的基准（720px），同时不超过视口可用宽度（左右各留 16px），
 * 窄屏和缩放场景下不会把弹窗撑出屏幕。
 */
export function pickerDialogWidth() {
    return "min(720px, calc(100vw - 32px))";
}

/** 更新时间转成「YYYY-MM-DD HH:mm」，空值返回空串由调用方决定是否显示。 */
export function formatTime(value) {
    const at = Number(value);
    if (!Number.isFinite(at) || at <= 0) {
        return "";
    }
    const date = new Date(at);
    const pad = (num) => (num < 10 ? "0" + num : String(num));
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
        " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
}

/**
 * 正文命中的摘要行。
 *
 * 三段分别转义后再拼 <mark>：正文来自会话内容，可能有任何字符，
 * 把整段拼成 HTML 再交给浏览器就等于放弃转义。
 * 首尾的省略号只在真的截断时出现，避免短消息也顶个「…」。
 */
export function matchSnippetHtml(match, L) {
    if (!match || !match.snippet) {
        return "";
    }
    const snippet = match.snippet;
    const roleLabel = snippet.role === "assistant" ? L.contentRoleAssistant : L.contentRoleUser;
    const head = snippet.ellipsisStart ? "…" : "";
    const tail = snippet.ellipsisEnd ? "…" : "";
    return '<span class="agent-tabs-picker__snippet">' +
        "<b>" + escapeHtml(roleLabel) + "</b>" +
        "<span>" + head + escapeHtml(snippet.prefix) +
        "<mark>" + escapeHtml(snippet.hit) + "</mark>" +
        escapeHtml(snippet.suffix) + tail + "</span>" +
        "</span>";
}

/**
 * 单条结果的 HTML。
 *
 * 结构固定为「标题行 + 元信息行」：0.3.0 把标题、状态、时间排成同一行的三列，
 * 长标题会被另外两列压成省略号。这里标题独占一行且允许完整换行，
 * 状态与时间退到第二行，不再互相挤压。
 *
 * options.match 为可选：有正文命中时在最下面补一行摘要，没有就完全不变，
 * 所以只靠标题命中时的条目结构与 0.3.2 一致。
 */
export function pickerItemHtml(options) {
    const session = options.session;
    const L = options.L;
    const title = session.title || L.untitled;
    const marks = [];
    if (options.running) {
        marks.push(L.tabRunning);
    }
    if (options.unread && !options.running) {
        marks.push(L.tabDone);
    }
    if (options.pinned) {
        marks.push(L.tabPinned);
    }
    const meta = [];
    if (marks.length > 0) {
        meta.push('<span class="agent-tabs-picker__marks">' +
            escapeHtml(marks.join(" · ")) + "</span>");
    }
    const time = formatTime(session.updatedAt);
    if (time) {
        meta.push('<span class="agent-tabs-picker__time">' + escapeHtml(time) + "</span>");
    }
    if (options.stale && options.match) {
        // 正文缓存比列表元数据旧：命中照常显示，但要说清"可能已经变了"，
        // 否则用户会以为搜到的是最新内容。
        meta.push('<span class="agent-tabs-picker__stale">' + escapeHtml(L.contentStale) + "</span>");
    }
    return '<div class="agent-tabs-picker__item' + (options.index === options.activeIndex ? " is-active" : "") + '"' +
        ' role="option" aria-selected="' + (options.index === options.activeIndex) + '"' +
        ' data-id="' + escapeHtml(session.id) + '" data-index="' + options.index + '">' +
        '<span class="agent-tabs-picker__title">' + escapeHtml(title) + "</span>" +
        (meta.length > 0 ? '<span class="agent-tabs-picker__meta">' + meta.join("") + "</span>" : "") +
        matchSnippetHtml(options.match, L) +
        "</div>";
}
