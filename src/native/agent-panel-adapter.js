/**
 * 原生智能体面板适配层。
 *
 * 所有「猜原生 UI 结构」的代码都收在这里，上层只调用语义化方法：
 * 找实例、读浮层当前项、点某个会话、执行原生重命名/删除。
 *
 * 两条原则：
 * 1. 找不到可靠目标时**明确失败**，绝不「猜一个按钮点下去」——误点删除的代价太大。
 * 2. 插件自己打开的浮层要负责收回去；用户原本开着的浮层只还原被改过的属性。
 */
import {
    MENU_BTN_SELECTOR,
    NEW_BTN_SELECTOR,
    POPUP_SELECTOR,
    SEARCH_SELECTOR,
    TITLE_SELECTOR,
    ITEM_SELECTOR,
    ITEM_ACTION_SELECTOR,
    ITEM_MORE_SELECTOR,
    CHECKED_SELECTOR,
    POPUP_LAYOUT_MAX_FRAMES,
    POPUP_LAYOUT_MAX_MS,
    POPUP_VIEWPORT_MARGIN,
    POPUP_WAIT_MS,
    MANAGER_OPEN_TIMEOUT,
    SWITCH_TIMEOUT,
} from "../constants.js";
import {findById, sleep} from "../utils/dom.js";

/** 移动端全屏浮层的标记类。这类浮层保持原生布局，不套用桌面坐标规则。 */
const POPUP_MOBILE_CLASS = "agent-session-popup--mobile";

/** 原生操作可能失败的原因，上层据此决定提示文案。 */
export const ADAPTER_FAIL = {
    NO_PANEL: "no-panel",
    NO_MENU_BTN: "no-menu-btn",
    NO_POPUP: "no-popup",
    NO_ITEM: "no-item",
    NO_RENAME: "no-rename",
    NO_DELETE: "no-delete",
    NO_LAYOUT: "no-layout",
    INVISIBLE: "invisible",
    ABORTED: "aborted",
};

/** 视口尺寸：优先用 visualViewport，缩放和软键盘下它才是真实可见区域。 */
export function readViewport() {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (vv && vv.width > 0 && vv.height > 0) {
        return {left: vv.offsetLeft || 0, top: vv.offsetTop || 0, width: vv.width, height: vv.height};
    }
    const width = (typeof window !== "undefined" && window.innerWidth) || 0;
    const height = (typeof window !== "undefined" && window.innerHeight) || 0;
    return {left: 0, top: 0, width, height};
}

/** 把坐标钳进视口。宽高本身比视口还大时，至少保证左上角在视口内。 */
export function clampToViewport(left, top, width, height, viewport, margin) {
    const gap = Number.isFinite(margin) ? margin : POPUP_VIEWPORT_MARGIN;
    const minLeft = viewport.left + gap;
    const minTop = viewport.top + gap;
    const maxLeft = viewport.left + viewport.width - gap - width;
    const maxTop = viewport.top + viewport.height - gap - height;
    return {
        left: Math.round(Math.min(Math.max(left, minLeft), Math.max(minLeft, maxLeft))),
        top: Math.round(Math.min(Math.max(top, minTop), Math.max(minTop, maxTop))),
    };
}

/**
 * 计算浮层最终坐标。纯函数，方便直接测边界情况。
 *
 * strategy 为 "center" 时在当前可见视口居中；
 * 为 "anchor" 时优先贴菜单按钮，锚点无效或结果落到视口外才退回居中。
 */
export function computePopupPosition(options) {
    const viewport = options.viewport;
    const size = options.size;
    const margin = options.margin;
    const anchor = options.anchor;
    const strategy = options.strategy;

    const centered = {
        left: viewport.left + (viewport.width - size.width) / 2,
        top: viewport.top + (viewport.height - size.height) / 2,
    };

    if (strategy !== "anchor" || !anchor || anchor.width <= 0 || anchor.height <= 0) {
        return {
            position: clampToViewport(centered.left, centered.top, size.width, size.height, viewport, margin),
            fallback: strategy === "anchor" ? "anchor-invalid" : "",
        };
    }

    // 原生锚点：贴在按钮下方，左边与按钮对齐；水平方向不留出视口的就贴左边。
    const anchoredLeft = anchor.left;
    const anchoredTop = anchor.bottom + 4;
    const clamped = clampToViewport(
        anchoredLeft, anchoredTop, size.width, size.height, viewport, margin);

    // 锚点本身在视口外（面板还没展开、停靠在屏外）时，钳制结果会贴边，
    // 那种「贴角落」正是 0.3.0 报告的失效表现，改用居中兜底。
    const anchorVisible = anchor.bottom > viewport.top && anchor.top < viewport.top + viewport.height &&
        anchor.right > viewport.left && anchor.left < viewport.left + viewport.width;
    if (!anchorVisible) {
        return {
            position: clampToViewport(centered.left, centered.top, size.width, size.height, viewport, margin),
            fallback: "anchor-offscreen",
        };
    }

    return {position: clamped, fallback: ""};
}

export function createAgentPanelAdapter(options) {
    const getPanel = options.getPanel;
    const warn = options.warn || (() => {});
    const clearWarn = options.clearWarn || (() => {});
    const alive = typeof options.alive === "function" ? options.alive : () => true;
    const getSessions = options.getSessions || (() => []);
    const getTitle = options.getTitle || (() => "");
    const onRenameDone = typeof options.onRenameDone === "function" ? options.onRenameDone : (() => {});

    let cachedInstance = null;

    function panel() {
        const current = getPanel();
        if (!current || !current.isConnected) {
            return null;
        }
        return current;
    }

    /**
     * 面板实例：原生把会话 id 挂在 panelElement 对应对象的 sessionId 上。
     * 四个停靠位都找一遍，命中就缓存；缓存对象所属面板变了要重新找。
     */
    function findInstance() {
        const current = panel();
        if (!current) {
            return null;
        }
        if (cachedInstance && cachedInstance.panelElement === current) {
            return cachedInstance;
        }
        cachedInstance = null;
        const layout = window.siyuan && window.siyuan.layout;
        if (!layout || typeof layout !== "object") {
            warn("instance-layout", "window.siyuan.layout 不可用，无法读取当前会话 id");
            return null;
        }
        const docks = [layout.leftDock, layout.rightDock, layout.bottomDock];
        for (const dock of docks) {
            const data = dock && dock.data;
            if (!data || typeof data !== "object") {
                continue;
            }
            for (const key of Object.keys(data)) {
                const candidate = data[key];
                if (candidate && candidate.panelElement === current) {
                    cachedInstance = candidate;
                    clearWarn("instance-miss");
                    clearWarn("instance-layout");
                    return candidate;
                }
            }
        }
        warn("instance-miss", "在左侧/右侧/底部停靠栏里都没有找到当前智能体面板实例，" +
            "当前会话只能靠兜底逻辑判断");
        return null;
    }

    function instanceSessionId() {
        const instance = findInstance();
        if (!instance) {
            return "";
        }
        return typeof instance.sessionId === "string" ? instance.sessionId : "";
    }

    /**
     * 从已打开的原生会话浮层里读会话 id。
     * 只读已经存在的浮层，绝不主动打开——轮询每 15 秒一次，主动打开会闪菜单、抢焦点。
     *
     * 认 .b3-menu__checked（原生按 data-id 精确插入的勾选图标），
     * 不认 b3-list-item--focus：浮层首屏为空或当前会话不在前 30 条时，
     * 原生会把第一项强制标成 focus，那不是「当前会话」。
     */
    function readPopupActiveId() {
        const popup = document.querySelector(POPUP_SELECTOR);
        if (!popup) {
            return "";
        }
        const checked = popup.querySelector(CHECKED_SELECTOR);
        if (!checked) {
            return "";
        }
        const item = checked.closest(ITEM_SELECTOR + "[data-id]");
        const id = item && item.getAttribute("data-id");
        return id || "";
    }

    async function waitForPopup(timeout, hide) {
        const start = Date.now();
        while (Date.now() - start < timeout) {
            if (!alive()) {
                return null;
            }
            const popup = document.querySelector(POPUP_SELECTOR);
            if (popup) {
                if (hide) {
                    popup.style.visibility = "hidden";
                }
                return popup;
            }
            await sleep(40);
        }
        warn("popup-timeout", "点了会话菜单按钮后 " + timeout + "ms 内没有出现会话浮层 " +
            POPUP_SELECTOR + "，切换功能会退回会话管理列表");
        return null;
    }

    /**
     * 在浮层里按 data-id 精确定位会话项。
     * 找不到时用标题收窄列表再找一次；标题搜索会改浮层里的输入框，
     * 所以调用方必须知道「浮层被改过」并在结束时还原。
     */
    async function waitForItem(popup, id, timeout, sessionTitle) {
        const start = Date.now();
        while (Date.now() - start < timeout) {
            if (!alive()) {
                return null;
            }
            const item = findById(popup, ITEM_SELECTOR, id);
            if (item) {
                return item;
            }
            await sleep(60);
        }
        const sessions = getSessions();
        const session = sessions.find((entry) => entry.id === id);
        const title = (session && session.title) || sessionTitle || "";
        const input = popup.querySelector(SEARCH_SELECTOR);
        if (!input || !title) {
            warn("item-miss-" + id, "会话浮层里找不到 " + id +
                "（" + (title ? "搜索框不存在" : "会话列表里没有这条记录") + "）");
            return null;
        }
        input.value = title;
        input.dispatchEvent(new Event("input", {bubbles: true}));
        await sleep(500);
        if (!alive()) {
            return null;
        }
        const found = findById(popup, ITEM_SELECTOR, id);
        if (!found) {
            warn("item-still-miss-" + id, "按标题「" + title + "」搜索后仍然找不到该会话，可能已被删除");
        }
        return found;
    }

    /**
     * 打开会话浮层（若未打开），返回 {popup, created, searchValue, button, fallback, source}。
     * searchValue 用于结束后还原用户原本的搜索词。
     *
     * options.source 说明是谁要开这个浮层（"picker" 表示从查找器发起），
     * 定位策略据此区分，不把「从查找器打开」与「从标签菜单打开」混为一谈。
     * options.hideUntilSettled === false 时浮层自创建起就可见（管理入口用）。
     * options.timeout 覆盖等浮层出现的上限（管理入口用 MANAGER_OPEN_TIMEOUT）。
     *
     * 失败时返回 {fail, stage, waited, source}：stage 说明卡在哪一步
     * （panel/button/layout/recheck/click/popup/place），便于区分
     * 「没点到」「没创建」「创建了但不可见」。
     */
    async function openPopup(options) {
        const source = (options && options.source) || "";
        // 管理入口自己保持可见，避免「先隐藏再展示」中间那一段空窗；
        // 切换、重命名这些内部操作仍然先隐藏、定位完再展示，免得用户看到跳位。
        const hideUntilSettled = !(options && options.hideUntilSettled === false);
        const timeout = (options && options.timeout > 0) ? options.timeout : POPUP_WAIT_MS;
        const started = Date.now();
        // layout 是「布局判定逐项摘要」，只在布局相关阶段才有值。
        // 它和 rect 并存：rect 只有一个按钮矩形，分不出
        // 「面板矩形为 0」「按钮矩形为 0」「按钮不属于这个面板」这三件事，
        // 而这三件事的修法完全不同。
        const fail = (code, stage, layoutText) => ({
            fail: code,
            stage,
            waited: Date.now() - started,
            rect: describeRect(button),
            layout: layoutText || "",
            source,
        });

        const current = panel();
        if (!current) {
            return fail(ADAPTER_FAIL.NO_PANEL, "panel");
        }
        const existing = document.querySelector(POPUP_SELECTOR);
        if (existing) {
            // 用户自己开着的浮层不该被我们挪位置，只还原可见性。
            const input = existing.querySelector(SEARCH_SELECTOR);
            if (hideUntilSettled === false) {
                existing.style.visibility = "";
            }
            return {
                popup: existing, created: false, searchValue: input ? input.value : "",
                button: null, fallback: "", source,
            };
        }
        const button = current.querySelector(MENU_BTN_SELECTOR);
        if (!button) {
            warn("menu-btn-miss", "面板里找不到会话管理按钮 " + MENU_BTN_SELECTOR +
                "，无法用点击的方式操作会话");
            return fail(ADAPTER_FAIL.NO_MENU_BTN, "button");
        }
        // 面板正在展开/动画中时按钮矩形可能是 0 或离屏，
        // 这时候 click() 会让原生按坏掉的 rect 定位浮层，直接甩到左上角。
        const ready = await waitForLayout(current, button);
        if (ready === false) {
            return fail(ADAPTER_FAIL.NO_LAYOUT, "layout", describeLayout(current, button));
        }
        // 点击前再校验一次：等待期间面板可能被替换、按钮可能被移除。
        // ready === "forced" 时按钮矩形还在动，这一帧可能刚好量到 0，
        // 但「还在动」不等于「不能用」——只校验身份，尺寸交给后面的定位兜底。
        const stillOurs = alive() && panel() === current && button.isConnected &&
            (typeof current.contains !== "function" || current.contains(button));
        const measuredNow = stillOurs && isLayoutReady(current, button);
        if (!stillOurs || (!measuredNow && ready !== "forced")) {
            return fail(alive() ? ADAPTER_FAIL.NO_LAYOUT : ADAPTER_FAIL.ABORTED, "recheck",
                describeLayout(current, button));
        }
        if (ready === "forced" && !measuredNow) {
            warn("popup-layout-unsettled", "点击前这一帧按钮尺寸为 0（" +
                describeLayout(current, button) + "），仍继续，由定位兜底");
        }
        try {
            button.click();
        } catch (error) {
            warn("popup-click", "调用原生会话菜单按钮时抛错：" + describeError(error));
            return fail(ADAPTER_FAIL.NO_POPUP, "click");
        }
        // 点完只等，超时也不再点一次：原生 toggle() 在渲染中会忽略重复点击，
        // 而浮层状态不明时再点一下可能正好把它关掉。
        const popup = await waitForPopup(timeout, hideUntilSettled);
        if (!popup) {
            return fail(alive() ? ADAPTER_FAIL.NO_POPUP : ADAPTER_FAIL.ABORTED, "popup");
        }
        // 自己拉起的浮层才由我们定位；原生异步算坐标可能已经把它甩到角落。
        try {
            const fallback = await settlePopup(popup, button, source);
            const input = popup.querySelector(SEARCH_SELECTOR);
            return {popup, created: true, searchValue: input ? input.value : "", button, fallback, source};
        } catch (error) {
            warn("popup-place", "浮层出现后定位失败：" + describeError(error));
            return fail(ADAPTER_FAIL.NO_POPUP, "place");
        }
    }

    /** 异常转成一行可读摘要，不把会话正文写进诊断。 */
    function describeError(error) {
        if (!error) {
            return "unknown";
        }
        return String(error.message || error.name || error).slice(0, 160);
    }

    /** 把按钮矩形压成一行摘要，用于区分「零尺寸」「离屏」「正常但没出现浮层」。 */
    function describeRect(element) {
        if (!element) {
            return "no-element";
        }
        if (typeof element.getBoundingClientRect !== "function") {
            return "no-rect";
        }
        let rect = null;
        try {
            rect = element.getBoundingClientRect();
        } catch (error) {
            return "rect-error";
        }
        if (!rect) {
            return "no-rect";
        }
        const round = (value) => Math.round(Number(value) || 0);
        return round(rect.left) + "," + round(rect.top) + " " +
            round(rect.width) + "x" + round(rect.height);
    }

    /**
     * 等面板与菜单按钮形成有效布局。
     *
     * 用有限帧而不是固定延时的原因：0.2x/0.3.0 里 200ms、500ms 这类定时值
     * 在不同机器、不同负载下都不稳。这里最多等 POPUP_LAYOUT_MAX_FRAMES 帧，
     * 每帧最多 POPUP_LAYOUT_MAX_MS 毫秒（后台标签页里 rAF 可能一直不回调，
     * 光有帧数上限等于没有上限），超时就明确失败，绝不点击零尺寸的按钮。
     *
     * 判定条件不只看「有没有正尺寸」：面板正在展开动画中时按钮是有尺寸的，
     * 但矩形每帧都在变，这时候点下去原生会按中间态的 rect 定位。
     * 所以要求连续两帧矩形基本一致，越过动画中间态。
     */
    async function waitForLayout(panelNode, button) {
        // 返回值三态：
        //   true     —— 矩形已静止，理想状态；
        //   "forced" —— 等满预算仍未静止，但按钮仍属于这个面板，可以带着
        //               settlePopup 的位置兜底继续；
        //   false    —— 按钮/面板已经没了，真没救。
        //
        // 为什么必须有 "forced" 这一档：0.3.2 首版要求「连续两帧矩形基本一致」
        // 才放行，否则直接失败。可按钮矩形是否静止跟「能不能打开浮层」本来
        // 就不是一回事——原生按按钮矩形摆的位置，我们在 settlePopup() 里
        // 一定会重算并写回 left/top。把「尚未静止」当成致命错误，等于让本来
        // 能成功的场景 100% 失败（实测症状：查找器里点「打开会话管理」永远
        // 报「面板还在展开，布局未稳定」，浮层一次都没打开过）。
        let previous = null;
        // 至少要量到过一次正尺寸，才谈得上「还没静止」。
        // 一直零尺寸的按钮不点——那是面板真的收起/没渲染好，
        // 点下去原生会拿着零矩形去定位，浮层必然落到左上角。
        let measurable = false;
        for (let frame = 0; frame < POPUP_LAYOUT_MAX_FRAMES; frame++) {
            if (!alive()) {
                return false;
            }
            // 面板被换掉了：手里这个按钮属于旧面板，不能拿陈旧引用继续点。
            if (panelNode !== panel()) {
                return false;
            }
            if (!isLayoutReady(panelNode, button)) {
                previous = null;
                await nextFrame(POPUP_LAYOUT_MAX_MS);
                continue;
            }
            measurable = true;
            const rect = readButtonRect(button);
            if (rect && previous && sameRect(rect, previous)) {
                return true;
            }
            previous = rect;
            await nextFrame(POPUP_LAYOUT_MAX_MS);
        }
        // 等满了：只要量到过正尺寸、按钮还在、还属于这个面板，就继续，
        // 位置交给 settlePopup。矩形一直动的常见原因是插件自己的
        // ResizeObserver/轮询在重绘标签栏，它跟「能不能打开浮层」无关。
        if (measurable && alive() && panelNode === panel() && button && button.isConnected &&
            typeof panelNode.contains === "function" && panelNode.contains(button)) {
            warn("popup-layout-unsettled", "会话菜单按钮在 " + POPUP_LAYOUT_MAX_FRAMES +
                " 帧内没静止（" + describeLayout(panelNode, button) +
                "），继续打开，浮层出现后由定位兜底修正");
            return "forced";
        }
        warn("popup-layout", "面板或会话菜单按钮在 " + POPUP_LAYOUT_MAX_FRAMES +
            " 帧（每帧上限 " + POPUP_LAYOUT_MAX_MS + "ms）内不可用（" +
            describeLayout(panelNode, button) + "），已放弃打开原生浮层以免它落到屏幕角落");
        return false;
    }

    /**
     * 把「到底哪一项不满足」写成一行摘要。
     *
     * 0.3.2 首版只有一个 rect 字段，零尺寸和不属于同一面板都长一个样，
     * 光看诊断行分不出原因。这里把每项判定逐条标出来。
     */
    function describeLayout(panelNode, button) {
        const parts = [];
        parts.push("panel:" + (panelNode && panelNode.isConnected ? "ok" : "gone"));
        parts.push("btn:" + (button && button.isConnected ? "ok" : "gone"));
        if (panelNode && button && typeof panelNode.contains === "function") {
            parts.push("own:" + (panelNode.contains(button) ? "ok" : "nested-elsewhere"));
        }
        parts.push("prect:" + describeRect(panelNode));
        parts.push("brect:" + describeRect(button));
        // 矩形为 0 时，光知道「它是 0」不够——得知道是哪一层把它压没的。
        // 沿按钮往上最多走 6 层，把每层的 display/visibility/矩形带出来。
        parts.push("chain:" + describeChain(button, panelNode));
        return parts.join(" ");
    }

    /**
     * 从按钮沿 parentElement 往上走，把每层的 display / visibility / 尺寸写出来。
     *
     * 只看按钮自己的 rect 分不出「按钮被 display:none」「顶栏被收起」
     * 「整条路径都在但宽度被压成 0」这三种情况，而这三种修法完全不同。
     * 最多走 6 层，超出就截断，避免诊断行过长。
     */
    function describeChain(element, stopAt) {
        if (!element) {
            return "no-element";
        }
        const parts = [];
        let node = element;
        let depth = 0;
        while (node && depth < 6) {
            // 之前只取 class 列表的第一个，结果把 fn__none 这种真正的元凶
            // 截没了——诊断行显示 d:none 却看不出为什么。现在全带上。
            const raw = node.className ? String(node.className).trim() : "";
            const tag = (raw ? raw.replace(/\s+/g, ".") : node.nodeName) || "?";
            let display = "?";
            let visibility = "?";
            try {
                if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
                    const style = window.getComputedStyle(node);
                    if (style) {
                        display = style.display || "?";
                        visibility = style.visibility || "?";
                    }
                }
            } catch (error) {
                display = "err";
            }
            // 类名里没有 fn__none、原生也没搜到操作它的代码，却算出来 d:none，
            // 那就只剩内联 style 一种可能。把 style 属性原文也带出来。
            let inline = "";
            if (node.style) {
                const attr = (typeof node.style.cssText === "string" && node.style.cssText) ||
                    (typeof node.getAttribute === "function" ? node.getAttribute("style") : "") || "";
                if (attr.trim()) {
                    inline = ",s:[" + attr.trim().replace(/\s+/g, " ").slice(0, 80) + "]";
                }
            }
            parts.push(tag + "{d:" + display + ",v:" + visibility + inline + "," +
                describeRect(node) + "}");
            if (node === stopAt || !node.parentElement) {
                break;
            }
            node = node.parentElement;
            depth += 1;
        }
        return parts.join(" < ");
    }

    /** 一帧。带超时是因为后台标签页里 requestAnimationFrame 可能不回调。 */
    function nextFrame(timeoutMs) {
        const tick = (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function")
            ? new Promise((resolve) => window.requestAnimationFrame(() => resolve()))
            : sleep(16);
        if (!(timeoutMs > 0)) {
            return tick;
        }
        return Promise.race([tick, sleep(timeoutMs)]);
    }

    function isLayoutReady(panelNode, button) {
        if (!panelNode || !panelNode.isConnected || !button || !button.isConnected) {
            return false;
        }
        // 按钮必须仍属于当前面板，否则说明面板被替换过，手里是陈旧引用。
        if (typeof panelNode.contains === "function" && !panelNode.contains(button)) {
            return false;
        }
        const panelRect = panelNode.getBoundingClientRect();
        if (!panelRect || panelRect.width <= 0 || panelRect.height <= 0) {
            return false;
        }
        // 思源基础样式把 .file-tree .block__icons 里的图标默认设为 display:none，
        // 只有 .file-tree:hover 时才 display:flex。从查找器点「打开会话管理」时，
        // 鼠标在查找器上，面板没有 :hover，按钮必然 0×0 —— 这不是「布局没就绪」，
        // 是面板图标本来就要悬停才显示。此时按钮仍可点击（click() 不看可见性），
        // 原生按 0 矩形定位出的左上角位置，由 settlePopup() 重新居中兜住。
        if (isHiddenByStyle(button)) {
            return true;
        }
        const rect = button.getBoundingClientRect();
        return !!rect && rect.width > 0 && rect.height > 0;
    }

    /** 计算样式里 display 为 none（或 visibility 为 hidden）时返回 true。 */
    function isHiddenByStyle(element) {
        if (!element) {
            return false;
        }
        try {
            if (typeof window === "undefined" || typeof window.getComputedStyle !== "function") {
                return false;
            }
            const style = window.getComputedStyle(element);
            if (!style) {
                return false;
            }
            return style.display === "none" || style.visibility === "hidden";
        } catch (error) {
            return false;
        }
    }

    function readButtonRect(button) {
        const rect = button.getBoundingClientRect();
        if (!rect) {
            return null;
        }
        return {left: rect.left, top: rect.top, width: rect.width, height: rect.height};
    }

    /** 「基本一致」= 四边差值都在 1px 内，容得下亚像素取整。 */
    function sameRect(a, b) {
        return Math.abs(a.left - b.left) <= 1 && Math.abs(a.top - b.top) <= 1 &&
            Math.abs(a.width - b.width) <= 1 && Math.abs(a.height - b.height) <= 1;
    }

    /**
     * 浮层是否真的对用户可见。
     *
     * 「创建出来了」不等于「看得到」：原生先请求第一页会话再插入浮层，
     * 中间那段是 display:none 的空壳；也可能被我们自己设成 visibility:hidden 后没还原。
     * 桌面端还要求与视口相交，免得报「已打开」而实际甩在屏幕外。
     */
    function isPopupVisible(popup, options) {
        if (!popup || !popup.isConnected) {
            return false;
        }
        const style = (typeof window !== "undefined" && typeof window.getComputedStyle === "function")
            ? window.getComputedStyle(popup)
            : null;
        const display = (style && style.display) || popup.style.display || "";
        const visibility = (style && style.visibility) || popup.style.visibility || "";
        if (display === "none" || visibility === "hidden") {
            return false;
        }
        const rect = typeof popup.getBoundingClientRect === "function" ? popup.getBoundingClientRect() : null;
        const width = (rect && rect.width > 0 ? rect.width : 0) || popup.offsetWidth || 0;
        const height = (rect && rect.height > 0 ? rect.height : 0) || popup.offsetHeight || 0;
        if (width <= 0 || height <= 0) {
            return false;
        }
        // 移动端是全屏原生布局，带位移动画，不套用桌面坐标规则。
        if (popup.classList && popup.classList.contains(POPUP_MOBILE_CLASS)) {
            return true;
        }
        const viewport = readViewport();
        if (viewport.width <= 0 || viewport.height <= 0) {
            return true;
        }
        const left = rect ? rect.left : 0;
        const top = rect ? rect.top : 0;
        return left < viewport.left + viewport.width && left + width > viewport.left &&
            top < viewport.top + viewport.height && top + height > viewport.top;
    }

    /** 等浮层真正可见。返回浮层或 null。 */
    async function waitForPopupVisible(popup, timeout) {
        const start = Date.now();
        while (Date.now() - start < timeout) {
            if (!alive()) {
                return null;
            }
            if (isPopupVisible(popup)) {
                return popup;
            }
            await sleep(40);
        }
        return null;
    }

    /**
     * 修正浮层位置。
     *
     * 原生浮层是按菜单按钮的 rect 异步定位的，查找器这类模态入口关闭后
     * 面板可能还没展开，rect 无效 → 浮层贴到左上角。这里在浮层出现后读一次
     * 它的真实尺寸，重新算坐标并落到视口内。
     */
    function placePopup(popup, button, source) {
        if (!popup || !popup.isConnected || typeof popup.getBoundingClientRect !== "function") {
            return "";
        }
        // 移动端的浮层是原生全屏布局，不该被桌面居中规则改写。
        if (popup.classList && popup.classList.contains(POPUP_MOBILE_CLASS)) {
            return "";
        }
        const rect = popup.getBoundingClientRect();
        const width = rect.width > 0 ? rect.width : popup.offsetWidth || 0;
        const height = rect.height > 0 ? rect.height : popup.offsetHeight || 0;
        if (width <= 0 || height <= 0) {
            return "";
        }
        const anchorRect = button && button.isConnected ? button.getBoundingClientRect() : null;
        const result = computePopupPosition({
            strategy: source === "picker" ? "center" : "anchor",
            viewport: readViewport(),
            size: {width, height},
            anchor: anchorRect,
            margin: POPUP_VIEWPORT_MARGIN,
        });
        popup.style.left = result.position.left + "px";
        popup.style.top = result.position.top + "px";
        return result.fallback;
    }

    /** 浮层出现后等一帧再定位：刚插入时原生自己的定位还没写完，立刻改会被覆盖。 */
    async function settlePopup(popup, button, source) {
        await nextFrame();
        if (!alive()) {
            return "";
        }
        return placePopup(popup, button, source);
    }

    /**
     * 收尾：自己拉起的浮层要关掉（再点一次同一个按钮），
     * 用户本来开着的只还原被我们改过的可见性与搜索词。
     */
    function closePopup(handle, popup) {
        if (!popup || !popup.isConnected) {
            return;
        }
        const input = popup.querySelector(SEARCH_SELECTOR);
        if (input && typeof handle.searchValue === "string" && input.value !== handle.searchValue) {
            input.value = handle.searchValue;
            input.dispatchEvent(new Event("input", {bubbles: true}));
        }
        if (handle.created) {
            if (handle.button && handle.button.isConnected) {
                handle.button.click();
            }
            if (popup.isConnected && popup.style.visibility === "hidden") {
                popup.style.visibility = "";
            }
            return;
        }
        if (popup.style.visibility === "hidden") {
            popup.style.visibility = "";
        }
    }

    /**
     * 通过原生浮层点选某个会话。
     * 返回 {ok, item, fail}；成功只代表「点到了节点」，是否真的切换由调用方用原生状态确认。
     */
    async function clickSession(id) {
        const handle = await openPopup();
        if (handle.fail) {
            return {ok: false, fail: handle.fail};
        }
        const popup = handle.popup;
        let item = null;
        try {
            item = await waitForItem(popup, id, 2500);
            if (!item) {
                return {ok: false, fail: ADAPTER_FAIL.NO_ITEM};
            }
            item.click();
            return {ok: true, item};
        } finally {
            closePopup(handle, popup);
        }
    }

    /**
     * 原生「打开会话管理并定位」，只做高亮，不切换。
     *
     * 返回 {ok, fail, located}：
     *  - ok 表示管理浮层确实打开、可见（桌面端还要求与视口相交）；
     *  - located 表示可选目标是否定位成功，没有 id 时算成功；
     *  - 有 id 但列表里找不到时 **不** 回报打开失败，浮层照常留着让用户自己找。
     *
     * 调用方（查找器）必须先看到 ok === true 才能关掉自己，
     * 这是 0.3.1 那个「查找器先消失、原生浮层没出现」的根因。
     *
     * options.source 由调用方声明入口（查找器传 "picker"），
     * 适配层据此决定浮层定位策略。
     */
    async function revealInManager(id, options) {
        const source = (options && options.source) || "";
        const targetId = typeof id === "string" ? id : "";
        const current = panel();
        if (!current) {
            return {ok: false, fail: ADAPTER_FAIL.NO_PANEL, located: false, source};
        }
        const handle = await openPopup({
            source,
            hideUntilSettled: false,
            timeout: MANAGER_OPEN_TIMEOUT,
        });
        if (handle.fail) {
            return {
                ok: false,
                fail: handle.fail,
                located: false,
                source,
                stage: handle.stage,
                waited: handle.waited,
                rect: handle.rect || "",
                layout: handle.layout || "",
            };
        }
        const popup = handle.popup;
        // 定位已完成（settlePopup），再恢复可见性。
        popup.style.visibility = "";
        // 「创建出来了」不等于「用户看得到」：原生是先请求第一页会话再插入浮层，
        // 中间那段是空壳；也可能被我们自己隐藏后没还原。
        const visible = await waitForPopupVisible(popup, POPUP_WAIT_MS);
        if (!alive()) {
            return {ok: false, fail: ADAPTER_FAIL.ABORTED, located: false, source};
        }
        if (!visible) {
            warn("popup-invisible", "会话管理浮层已经创建但对用户不可见" +
                "（display:none 或 visibility:hidden，或不在可见视口内），来源：" + (source || "unknown"));
            return {ok: false, fail: ADAPTER_FAIL.INVISIBLE, located: false, source, stage: "visible"};
        }
        // 没有活动会话：打开即成功，不需要定位。
        if (!targetId) {
            return {ok: true, fail: "", located: true, source};
        }
        const item = await waitForItem(popup, targetId, POPUP_WAIT_MS);
        if (!alive()) {
            return {ok: false, fail: ADAPTER_FAIL.ABORTED, located: false, source};
        }
        if (!item) {
            // 浮层已经打开了，只是没找到这条会话（可能已被删除）。
            // 这时保留浮层让用户自己翻，不要误报成「打开失败」。
            return {ok: true, fail: "", located: false, source, stage: "item"};
        }
        try {
            item.scrollIntoView({block: "nearest"});
            item.classList.add("agent-tabs__flash");
            window.setTimeout(() => {
                if (item.isConnected) {
                    item.classList.remove("agent-tabs__flash");
                }
            }, 1600);
        } catch (error) {
            warn("popup-flash", "定位到目标会话后高亮失败：" + describeError(error));
        }
        return {ok: true, fail: "", located: true, source};
    }

    /**
     * 找「重命名」按钮。
     *
     * 0.2.x 用「第一个不是更多按钮的 .b3-list-item__action」，
     * 原生 DOM 一改顺序就会点到别的操作上。这里按语义依次尝试：
     * 明确的 data-action / data-type、可访问名称、图标引用，全都不中才返回 null 让上层报错。
     */
    function findRenameButton(item) {
        const actions = Array.from(item.querySelectorAll(ITEM_ACTION_SELECTOR))
            .filter((el) => !el.classList.contains(ITEM_MORE_SELECTOR.replace(".", "")));
        if (actions.length === 0) {
            return null;
        }
        const semantic = actions.find((el) => {
            const action = (el.getAttribute("data-action") || "").toLowerCase();
            const type = (el.getAttribute("data-type") || "").toLowerCase();
            return action === "rename" || type === "rename" || action === "edit" || type === "edit";
        });
        if (semantic) {
            return semantic;
        }
        const named = actions.find((el) => {
            const text = (el.getAttribute("aria-label") || el.getAttribute("title") || "").toLowerCase();
            return text.includes("rename") || text.includes("重命名");
        });
        if (named) {
            return named;
        }
        const iconed = actions.find((el) => {
            const use = el.querySelector("use");
            const href = use && (use.getAttribute("xlink:href") || use.getAttribute("href") || "");
            return href === "#iconEdit";
        });
        if (iconed) {
            return iconed;
        }
        // 认不出语义就明确失败：宁可让用户自己去原生菜单点，也不能误点成删除。
        return null;
    }

    /**
     * 执行原生动作。只复用原生 UI，不调删除/重命名接口，避免绕过原生校验。
     */
    async function nativeAction(id, action) {
        const handle = await openPopup();
        if (handle.fail) {
            return {ok: false, fail: handle.fail};
        }
        const popup = handle.popup;
        popup.style.visibility = "";
        try {
            const item = await waitForItem(popup, id, 2500);
            if (!item) {
                return {ok: false, fail: ADAPTER_FAIL.NO_ITEM};
            }
            item.scrollIntoView({block: "nearest"});
            if (action === "rename") {
                const renameBtn = findRenameButton(item);
                if (!renameBtn) {
                    warn("rename-btn-miss", "会话项里找不到可确认语义的重命名按钮，" +
                        "已放弃点击以免误触其他操作");
                    return {ok: false, fail: ADAPTER_FAIL.NO_RENAME};
                }
                renameBtn.dispatchEvent(new MouseEvent("click", {bubbles: true, cancelable: true}));
                window.setTimeout(() => {
                    if (!item.isConnected) {
                        return;
                    }
                    const input = item.querySelector("input");
                    if (!input) {
                        return;
                    }
                    // 重命名由原生输入框接管：用户回车或失焦即结束编辑。
                    // 原生保存请求是异步的，稍等一拍再让上层刷新，别等下一轮轮询。
                    let settled = false;
                    const finish = () => {
                        if (settled) {
                            return;
                        }
                        settled = true;
                        window.setTimeout(() => {
                            if (alive()) {
                                onRenameDone(id);
                            }
                        }, 150);
                    };
                    input.addEventListener("keydown", (event) => {
                        if (event && event.key === "Enter") {
                            finish();
                        }
                    });
                    input.addEventListener("blur", finish);
                    input.addEventListener("change", finish);
                    input.focus();
                    input.select();
                }, 40);
                return {ok: true};
            }
            const moreBtn = item.querySelector(ITEM_MORE_SELECTOR);
            if (!moreBtn) {
                return {ok: false, fail: ADAPTER_FAIL.NO_DELETE};
            }
            moreBtn.dispatchEvent(new MouseEvent("click", {bubbles: true, cancelable: true}));
            await sleep(80);
            const deleteBtn = moreBtn.querySelector('[data-action="delete"]');
            if (!deleteBtn) {
                return {ok: false, fail: ADAPTER_FAIL.NO_DELETE};
            }
            deleteBtn.dispatchEvent(new MouseEvent("click", {bubbles: true, cancelable: true}));
            return {ok: true};
        } finally {
            // 删除/重命名是原生自己接管，这里不主动关浮层，只还原可见性。
            if (popup.isConnected && popup.style.visibility === "hidden") {
                popup.style.visibility = "";
            }
        }
    }

    /**
     * 面板标题，作为当前会话的最后兜底。
     */
    function panelTitle() {
        const current = panel();
        if (!current) {
            return "";
        }
        const el = current.querySelector(TITLE_SELECTOR);
        return el && el.textContent ? el.textContent.trim() : "";
    }

    /**
     * 新建会话：原生按钮点击，不发接口。
     */
    function clickNewSession() {
        const current = panel();
        if (!current) {
            return false;
        }
        const button = current.querySelector(NEW_BTN_SELECTOR);
        if (!button) {
            return false;
        }
        button.click();
        return true;
    }

    /**
     * 等待原生会话 id 变化，确认新会话视图已经真正建起来。
     * 点击「新建会话」是同步返回，原生创建是异步的；不等它变完就清插件活动状态，
     * 下一轮同步会从旧 sessionId 把已关闭的会话又认回来。
     */
    async function waitForSessionChange(instance, before) {
        const deadline = Date.now() + SWITCH_TIMEOUT;
        while (Date.now() < deadline) {
            await sleep(50);
            if (!alive()) {
                return false;
            }
            const now = typeof instance.sessionId === "string" ? instance.sessionId : "";
            if (now !== before) {
                return true;
            }
        }
        return false;
    }

    /**
     * 最后兜底：直接让原生清空当前会话视图。
     * 只在 createSession 和「新建会话」按钮都失败/没生效时调用，确保已关闭会话的
     * 正文、滚动区和输入区不会继续留在面板里。
     */
    function forceEmptyView(instance) {
        if (!instance || typeof instance.handleCurrentSessionDeleted !== "function") {
            return false;
        }
        try {
            instance.handleCurrentSessionDeleted();
            return true;
        } catch (error) {
            warn("empty-state", "清空当前会话视图失败：" +
                String(error && error.message || error));
            return false;
        }
    }

    /**
     * 让原生面板回到新会话空状态：旧会话内容、滚动区、输入区都由原生自己清掉。
     *
     * 优先调用原生实例的 createSession() 并等待它完成；拿不到实例时退回点击
     * 「新建会话」按钮，再等 sessionId 变化确认新会话已经建立。
     * 面板没开时没有可残留的内容，直接算成功。
     */
    async function openEmptyState() {
        const current = panel();
        if (!current) {
            return true;
        }
        const instance = findInstance();
        const before = instance && typeof instance.sessionId === "string" ? instance.sessionId : "";
        if (instance && typeof instance.createSession === "function") {
            let created = false;
            try {
                await instance.createSession();
                created = true;
            } catch (error) {
                warn("empty-state", "创建新会话空状态失败，改用按钮兜底：" +
                    String(error && error.message || error));
            }
            if (created) {
                if (!alive()) {
                    return false;
                }
                if (instance.sessionId !== before) {
                    return true;
                }
                if (await waitForSessionChange(instance, before)) {
                    return true;
                }
                return forceEmptyView(instance);
            }
        }
        if (clickNewSession()) {
            if (!instance) {
                return true;
            }
            if (await waitForSessionChange(instance, before)) {
                return true;
            }
        }
        return forceEmptyView(instance);
    }

    function resetCache() {
        cachedInstance = null;
    }

    return {
        panel,
        findInstance,
        instanceSessionId,
        readPopupActiveId,
        clickSession,
        revealInManager,
        nativeAction,
        panelTitle,
        clickNewSession,
        openEmptyState,
        findRenameButton,
        resetCache,
        getKernelVersion: getTitle,
    };
}
