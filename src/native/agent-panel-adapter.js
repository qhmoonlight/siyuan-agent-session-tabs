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
    POPUP_VIEWPORT_MARGIN,
} from "../constants.js";
import {findById, sleep} from "../utils/dom.js";

/** 原生操作可能失败的原因，上层据此决定提示文案。 */
export const ADAPTER_FAIL = {
    NO_PANEL: "no-panel",
    NO_MENU_BTN: "no-menu-btn",
    NO_POPUP: "no-popup",
    NO_ITEM: "no-item",
    NO_RENAME: "no-rename",
    NO_DELETE: "no-delete",
    NO_LAYOUT: "no-layout",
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
     * 打开会话浮层（若未打开），返回 {popup, created, searchValue, button, fallback}。
     * searchValue 用于结束后还原用户原本的搜索词。
     *
     * options.source 说明是谁要开这个浮层（"picker" 表示从查找器发起），
     * 定位策略据此区分，不把「从查找器打开」与「从标签菜单打开」混为一谈。
     */
    async function openPopup(options) {
        const source = (options && options.source) || "";
        const current = panel();
        if (!current) {
            return {fail: ADAPTER_FAIL.NO_PANEL};
        }
        const existing = document.querySelector(POPUP_SELECTOR);
        if (existing) {
            // 用户自己开着的浮层不该被我们挪位置，只还原可见性。
            const input = existing.querySelector(SEARCH_SELECTOR);
            return {popup: existing, created: false, searchValue: input ? input.value : "", button: null, fallback: ""};
        }
        const button = current.querySelector(MENU_BTN_SELECTOR);
        if (!button) {
            warn("menu-btn-miss", "面板里找不到会话管理按钮 " + MENU_BTN_SELECTOR +
                "，无法用点击的方式操作会话");
            return {fail: ADAPTER_FAIL.NO_MENU_BTN};
        }
        // 面板正在展开/动画中时按钮矩形可能是 0 或离屏，
        // 这时候 click() 会让原生按坏掉的 rect 定位浮层，直接甩到左上角。
        const ready = await waitForLayout(current, button);
        if (!ready) {
            return {fail: ADAPTER_FAIL.NO_LAYOUT};
        }
        button.click();
        const popup = await waitForPopup(2000, true);
        if (!popup) {
            return {fail: ADAPTER_FAIL.NO_POPUP};
        }
        // 自己拉起的浮层才由我们定位；原生异步算坐标可能已经把它甩到角落。
        const fallback = await settlePopup(popup, button, source);
        const input = popup.querySelector(SEARCH_SELECTOR);
        return {popup, created: true, searchValue: input ? input.value : "", button, fallback};
    }

    /**
     * 等面板与菜单按钮形成有效布局。
     *
     * 用有限帧而不是固定延时的原因：0.2x/0.3.0 里 200ms、500ms 这类定时值
     * 在不同机器、不同负载下都不稳。这里最多等 POPUP_LAYOUT_MAX_FRAMES 帧，
     * 超时就明确失败，绝不点击一个零尺寸的按钮。
     */
    async function waitForLayout(panelNode, button) {
        for (let frame = 0; frame < POPUP_LAYOUT_MAX_FRAMES; frame++) {
            if (!alive()) {
                return false;
            }
            if (isLayoutReady(panelNode, button)) {
                return true;
            }
            await nextFrame();
        }
        warn("popup-layout", "面板或会话菜单按钮在 " + POPUP_LAYOUT_MAX_FRAMES +
            " 帧内没有形成有效布局，已放弃打开原生浮层以免它落到屏幕角落");
        return false;
    }

    function nextFrame() {
        if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
            return new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
        }
        return sleep(16);
    }

    function isLayoutReady(panelNode, button) {
        if (!panelNode || !panelNode.isConnected || !button || !button.isConnected) {
            return false;
        }
        const panelRect = panelNode.getBoundingClientRect();
        if (!panelRect || panelRect.width <= 0 || panelRect.height <= 0) {
            return false;
        }
        const rect = button.getBoundingClientRect();
        return !!rect && rect.width > 0 && rect.height > 0;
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
        if (popup.classList && popup.classList.contains("agent-session-popup--mobile")) {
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
     * options.source 由调用方声明入口（查找器传 "picker"），
     * 适配层据此决定浮层定位策略。
     */
    async function revealInManager(id, options) {
        const current = panel();
        if (!current) {
            return false;
        }
        const handle = await openPopup(options);
        if (handle.fail) {
            return false;
        }
        const popup = handle.popup;
        // 定位已完成（settlePopup），再恢复可见性并定位条目。
        popup.style.visibility = "";
        const item = await waitForItem(popup, id, 2500);
        if (!alive()) {
            return false;
        }
        if (!item) {
            return false;
        }
        item.scrollIntoView({block: "nearest"});
        item.classList.add("agent-tabs__flash");
        window.setTimeout(() => {
            if (item.isConnected) {
                item.classList.remove("agent-tabs__flash");
            }
        }, 1600);
        return true;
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
                    if (input) {
                        input.focus();
                        input.select();
                    }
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
        findRenameButton,
        resetCache,
        getKernelVersion: getTitle,
    };
}
