/**
 * 会话内查找的命中高亮。
 *
 * 用 DOM 包裹（<mark data-find-mark>），不用 CSS Custom Highlight API。
 *
 * 试过 Highlight API 那条路：运行时把 ::highlight() 规则注入 document.head，
 * 再用 CSS.highlights 挂 Range，全程不碰正文 DOM。它的好处很明确——面板
 * 轮询重绘冲不掉高亮，也就不存在「先还原成纯文本、再重新包裹一遍」的循环。
 * 但在本插件的目标节点上，实机结果是命中计数、跳转、当前项切换全部正常，
 * 正文却一个像素都不高亮。参考的 highlight-search 插件用同样的无宿主
 * ::highlight() 规则在文档正文里是有效的，差别只可能在渲染边界：它高亮的是
 * protyle 的文档正文，这里是智能体面板的消息容器。思源自己的搜索也从不裸用
 * 无宿主规则，一律带 .protyle-content 前缀。
 *
 * 包 <mark> 是任何内核、任何渲染层都画得出来的，代价是要改 DOM。改 DOM 会
 * 触发查找条自己的 MutationObserver，所以调用方必须在包裹期间置 mutating
 * 标志，把「观察到自己改的 DOM」这条回流掐掉，否则 120ms 一轮就是闪烁。
 */

/* ---------- 命中标记 ---------- */

/** 包出来元素上的标记属性，还原时按它找。 */
export const MARK_ATTR = "data-find-mark";

/** 当前那一条的类名，颜色更深，和其它命中区分开。 */
export const MARK_CURRENT_CLASS = "is-current";

/**
 * 找到节点所属的 document。
 *
 * 元素自己身上不一定挂着 ownerDocument（子树被移动、桩环境里都可能为
 * undefined），所以沿 parentElement 往上找，最后退回全局 document。
 */
function ownerDocumentOf(node) {
    let cursor = node;
    while (cursor) {
        if (cursor.ownerDocument && typeof cursor.ownerDocument.createElement === "function") {
            return cursor.ownerDocument;
        }
        if (cursor.nodeType === 9 && typeof cursor.createElement === "function") {
            return cursor;
        }
        cursor = cursor.parentElement;
    }
    return typeof document === "undefined" ? null : document;
}

/**
 * 把一处命中包进 `<mark>`。
 *
 * 返回包好的元素，失败（节点已脱离文档、偏移越界）返回 null。
 */
function wrapOne(match, current, index) {
    const node = match.node;
    if (!node || !node.parentElement) {
        return null;
    }
    const parent = node.parentElement;
    const text = String(node.textContent || "");
    const start = match.offset;
    const end = start + match.length;
    if (start < 0 || end > text.length || end <= start) {
        return null;
    }
    // 先把命中那段切出来：起点切一刀，长度处再切一刀。
    let target = node;
    if (start > 0) {
        target = node.splitText(start);
    }
    const tailLength = String(target.textContent || "").length - match.length;
    if (tailLength > 0) {
        target.splitText(match.length);
    }
    const doc = ownerDocumentOf(parent) || ownerDocumentOf(node);
    if (!doc || typeof doc.createElement !== "function") {
        return null;
    }
    const mark = doc.createElement("mark");
    mark.className = "agent-tabs-find__mark" + (index === current ? " " + MARK_CURRENT_CLASS : "");
    mark.setAttribute(MARK_ATTR, String(index));
    parent.replaceChild(mark, target);
    mark.appendChild(target);
    return mark;
}

/**
 * 把全部命中包进 `<mark>`，当前那一条加 is-current。
 *
 * **必须倒序处理**：同一个文本节点里有多处命中时，从前往后切会让
 * 后面命中的 offset 全部错位；从后往前切则前面的一直有效。
 */
export function markMatches(matches, current) {
    const wrapped = [];
    for (let index = matches.length - 1; index >= 0; index--) {
        const mark = wrapOne(matches[index], current, index);
        if (!mark) {
            continue;
        }
        matches[index].mark = mark;
        wrapped[index] = mark;
    }
    return wrapped;
}

/** 只切换「哪一处是当前」的样式，不动 DOM 结构。 */
export function setCurrentMark(marks, current) {
    if (!marks || marks.length === 0) {
        return;
    }
    for (let index = 0; index < marks.length; index++) {
        const mark = marks[index];
        if (!mark || !mark.classList) {
            continue;
        }
        mark.classList.toggle(MARK_CURRENT_CLASS, index === current);
    }
}

/**
 * 把相邻的文本节点并回一个。
 *
 * 切分过的节点不合并的话，同一段话会碎成好几截，
 * 反复扫描会越来越碎，最后连「两个字以上」这种跨节点的命中都找不全。
 */
function mergeTextNodes(parent) {
    if (!parent) {
        return;
    }
    // 必须用 childNodes 而不是 children：children 只含元素节点，文本节点
    // 根本不在里面，用它永远合并不了被切碎的文本；而且 HTMLCollection
    // 没有 slice/forEach 这些数组方法，实机会直接抛错。
    const children = Array.from(parent.childNodes || []);
    let previous = null;
    for (const child of children) {
        if (child.nodeType === 3 && previous && previous.nodeType === 3) {
            previous.textContent = String(previous.textContent || "") + String(child.textContent || "");
            parent.removeChild(child);
            continue;
        }
        previous = child;
    }
}

/**
 * 把所有 mark 还原成纯文本，并合并相邻文本节点。
 *
 * 降级路径专用。传入的 mark 已经不在文档里（被面板重绘冲掉）时静默跳过。
 */
export function clearMarks(marks) {
    if (!marks || marks.length === 0) {
        return;
    }
    const parents = new Set();
    for (const mark of marks) {
        const parent = mark.parentElement;
        if (!parent) {
            continue;
        }
        const doc = ownerDocumentOf(parent);
        if (!doc || typeof doc.createTextNode !== "function") {
            continue;
        }
        const text = String(mark.textContent || "");
        const node = doc.createTextNode(text);
        parent.replaceChild(node, mark);
        parents.add(parent);
    }
    for (const parent of parents) {
        mergeTextNodes(parent);
    }
}

/**
 * 页面上还残留的所有 mark。
 *
 * 两个用途：降级路径重新包裹前兜底清一遍（避免 mark 套 mark 让文字重复），
 * 以及清掉旧版本留在正文里的标记。
 */
export function strayMarks(root) {
    if (!root || typeof root.querySelectorAll !== "function") {
        return [];
    }
    const found = root.querySelectorAll("mark[" + MARK_ATTR + "]");
    return found ? Array.from(found) : [];
}
