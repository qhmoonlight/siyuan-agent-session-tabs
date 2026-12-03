/**
 * DOM 与通用工具。
 *
 * 这里只放纯函数，不持有状态，方便直接单测。
 */

function sleep(ms) {
    // 用全局 setTimeout 而不是 window.setTimeout：浏览器里两者是同一个函数，
    // 但这个模块没有别的 DOM 依赖，直接跑在 node 里也不需要额外打桩。
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function escapeHtml(value) {
    if (value === undefined || value === null) {
        return "";
    }
    return String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
    })[char]);
}

/**
 * 把任意字符串转成能安全塞进属性选择器的形式。
 * 有 CSS.escape 就用；没有时用一个足够保守的兜底，
 * 但调用方在找原生会话条目时还会再按 data-id 逐个核对，
 * 不依赖这个转义成为唯一防线。
 */
function escapeSelector(value) {
    const text = String(value);
    if (window.CSS && typeof window.CSS.escape === "function") {
        return window.CSS.escape(text);
    }
    return text.replace(/["\\]/g, "\\$&");
}

/**
 * 按 data-id 在给定根节点里精确找元素。
 * 先走选择器（快），选择器因为转义问题失效时退化为遍历比较，
 * 避免一个奇怪的 id 就让整个切换流程失败。
 */
function findById(root, selector, id) {
    if (!root || !id) {
        return null;
    }
    try {
        const direct = root.querySelector(selector + '[data-id="' + escapeSelector(id) + '"]');
        if (direct) {
            return direct;
        }
    } catch (error) {
        // 选择器语法在这个 id 上不成立，继续走遍历兜底。
    }
    const items = root.querySelectorAll(selector);
    for (const item of items) {
        if (item.getAttribute && item.getAttribute("data-id") === id) {
            return item;
        }
    }
    return null;
}

/**
 * 记录当前焦点落在哪个会话页签/按钮上，重绘后据此恢复。
 * 只关心标签栏内部的焦点，别处的焦点不动。
 */
function captureFocus(root) {
    if (!root || !document.activeElement) {
        return null;
    }
    const active = document.activeElement;
    if (active === document.body || !root.contains(active)) {
        return null;
    }
    const holder = active.closest ? active.closest("[data-id]") : null;
    const action = active.getAttribute && (active.getAttribute("data-action") ||
        (active.classList && active.classList.contains("agent-tabs__close") ? "close" : ""));
    return {
        id: holder ? holder.getAttribute("data-id") : "",
        action: action || "",
        isItem: !!(active.classList && active.classList.contains("agent-tabs__item")),
    };
}

function restoreFocus(root, snapshot) {
    if (!root || !snapshot) {
        return false;
    }
    let target = null;
    if (snapshot.id && snapshot.action === "close") {
        const holder = findById(root, ".agent-tabs__item", snapshot.id);
        target = holder ? holder.querySelector(".agent-tabs__close") : null;
    } else if (snapshot.id) {
        target = findById(root, ".agent-tabs__item", snapshot.id);
    } else if (snapshot.action) {
        target = root.querySelector('[data-action="' + snapshot.action + '"]');
    }
    if (!target || typeof target.focus !== "function") {
        return false;
    }
    target.focus();
    return true;
}

export {sleep, clamp, escapeHtml, escapeSelector, findById, captureFocus, restoreFocus};