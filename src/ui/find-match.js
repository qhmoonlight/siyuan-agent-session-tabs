/**
 * 会话正文里的关键字查找。
 *
 * 这一层只负责「在已渲染的会话 DOM 里找到关键字出现在哪」，
 * 不关心界面：定位、计数、上一处/下一处都是纯函数或纯查询，
 * 由 find-bar.js 去驱动。
 *
 * 为什么按 DOM 找而不是按我们自己的正文索引找：索引里的片段是
 * 从 getSession 拿的原始文本，DOM 里是思源渲染过的富文本（带链接、
 * 列表、代码块）。两边字符位置对不上，只能按渲染结果重新找一遍。
 * 索引负责「这个会话里有没有」，DOM 负责「在哪一行」。
 */

/** 会被当作正文扫描的节点。 */
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "BUTTON", "SELECT"]);

/**
 * 助手回复里的「思考过程」区块。
 *
 * 思源把思考过程渲染成一条独立消息：
 *   .agent-chat__msg.agent-chat__msg--thinking[data-message-id]
 *     .agent-chat__thinking-card
 *       .agent-chat__thinking-header（箭头 / 「已思考 153s」/ 一行摘要）
 *       .agent-chat__thinking-body
 *         .agent-chat__thinking-reasoning-text（真正的推理正文）
 *
 * 这里按消息节点整块排除，而不是只跳过 reasoning-text：header 里的
 * 「已思考 153s」和那行摘要同样是思考过程的产物，搜出来只会干扰。
 * 排除在 collectTextNodes 这一层做，扫描、计数、<mark> 包裹、上一处/
 * 下一处跳转全都从同一份 matches 出发，不存在「计数里有、跳转定位不到」。
 */
const THINKING_CLASS = "agent-chat__msg--thinking";

/** 元素是否属于思考过程区块（自身或任意祖先带那个类）。 */
function inThinkingBlock(element) {
    let node = element;
    while (node) {
        const classList = node.classList;
        if (classList && typeof classList.contains === "function"
            && classList.contains(THINKING_CLASS)) {
            return true;
        }
        node = node.parentElement;
    }
    return false;
}

/**
 * 收集一个根节点下的文本节点。
 *
 * 跳过隐藏元素和按钮/输入框：会话管理浮层里的按钮文字不该被当成正文，
 * 否则「删除」这种词会命中一堆操作按钮。
 */
export function collectTextNodes(root) {
    const nodes = [];
    if (!root || typeof root.querySelectorAll !== "function") {
        return nodes;
    }
    const walker = (node) => {
        const children = node.childNodes || [];
        for (const child of children) {
            if (child.nodeType === 3) {
                const text = child.textContent || "";
                if (text.trim()) {
                    nodes.push(child);
                }
                continue;
            }
            if (child.nodeType !== 1) {
                continue;
            }
            const tag = String(child.tagName || "").toUpperCase();
            if (SKIP_TAGS.has(tag)) {
                continue;
            }
            if (child.getAttribute && child.getAttribute("aria-hidden") === "true") {
                continue;
            }
            walk(child);
        }
    };
    const walk = (element) => {
        if (!element) {
            return;
        }
        // 思考过程整块跳过：这里是自上而下递归，一旦在消息根上拦住，
        // 它下面的 header、reasoning-text 都不会被访问到。
        if (inThinkingBlock(element)) {
            return;
        }
        // 隐藏元素整个跳过。这里读 inline style 而不是 getComputedStyle：
        // 会话正文里被折叠的部分本来就是 display:none，而 getComputedStyle
        // 在长会话上逐节点调用非常贵，一次查找要跑几千个节点。
        const style = element.style || {};
        if (style.display === "none" || style.visibility === "hidden") {
            return;
        }
        walker(element);
    };
    walk(root);
    return nodes;
}

/**
 * 把根节点里所有命中位置找出来。
 *
 * 返回按文档顺序排好的命中列表，每项带文本节点与偏移，
 * 供定位与高亮使用。同一个节点里的多次命中会分别列出，
 * 因为「上一处/下一处」要逐个跳。
 */
export function findAllMatches(root, query, options) {
    const keyword = String(query || "");
    if (!keyword) {
        return [];
    }
    const caseSensitive = !!(options && options.caseSensitive);
    const wholeWord = !!(options && options.wholeWord);
    const needle = caseSensitive ? keyword : keyword.toLowerCase();
    const matches = [];
    const nodes = collectTextNodes(root);
    for (const node of nodes) {
        const text = node.textContent || "";
        const haystack = caseSensitive ? text : text.toLowerCase();
        let from = 0;
        while (from <= haystack.length) {
            const at = haystack.indexOf(needle, from);
            if (at < 0) {
                break;
            }
            const end = at + needle.length;
            if (wholeWord && !isWordBoundary(haystack, at, end)) {
                from = at + 1;
                continue;
            }
            matches.push({
                node,
                offset: at,
                length: needle.length,
                text: text.slice(at, end),
                // 整段原文，做摘录用：命中包进 <mark> 之后节点会被切碎，
                // 再去读 textContent 只能读到前半截。
                nodeText: text,
                // 序号在最后统一补，这里先占位。
                index: matches.length,
            });
            from = end;
        }
    }
    return matches;
}

/**
 * 全词匹配的边界判断。
 *
 * 只把 ASCII 字母数字和下划线算作「词字符」：中文字符之间没有空格，
 * 把汉字也算进词边界会让全词匹配在中文里几乎永远不成立。
 * 思源的中文用户开「全词」时想要的是「前后不是英文/数字」。
 */
export function isWordBoundary(text, start, end) {
    const isWord = (char) => /[A-Za-z0-9_]/.test(char);
    const before = start > 0 ? text[start - 1] : "";
    const after = end < text.length ? text[end] : "";
    return !isWord(before) && !isWord(after);
}

/**
 * 为命中生成一个 DOM Range，供滚动定位使用。
 */
export function rangeOfMatch(match, ownerDocument) {
    if (!match || !match.node) {
        return null;
    }
    const doc = ownerDocument || (match.node.ownerDocument) || globalThis.document;
    if (!doc || typeof doc.createRange !== "function") {
        return null;
    }
    const range = doc.createRange();
    range.setStart(match.node, match.offset);
    range.setEnd(match.node, match.offset + match.length);
    return range;
}

/**
 * 从命中位置往上找承载它的消息块。
 *
 * 原生每条消息是 `.agent-chat__msg[data-message-id]`，
 * 滚动也以整条消息为单位——只有一行文本滚到屏幕中央反而看不清上下文。
 */
export function messageElementOf(match) {
    let node = match && match.node ? match.node.parentElement : null;
    while (node) {
        if (node.classList && node.classList.contains("agent-chat__msg")) {
            return node;
        }
        node = node.parentElement;
    }
    return null;
}

/**
 * 当前第几个命中（1 起算）的展示文本，如 "2/7"。
 * 没有命中时返回 "0/0"，和浏览器查找条一致。
 */
export function matchCounterText(current, total) {
    if (!total || total < 1) {
        return "0/0";
    }
    const index = Math.min(Math.max(current, 1), total);
    return index + "/" + total;
}

/**
 * 下一处的序号。到末尾回到第一处，和浏览器一致。
 */
export function nextMatchIndex(current, total, delta) {
    if (!total || total < 1) {
        return 0;
    }
    const step = delta >= 0 ? 1 : -1;
    // 还没选中任何一处时，往下走就是第一处、往上走就是最后一处。
    if (!current || current < 1) {
        return step > 0 ? 1 : total;
    }
    const base = Math.min(current, total);
    return ((base - 1 + step) % total + total) % total + 1;
}
