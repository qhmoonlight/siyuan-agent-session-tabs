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
    ABORTED: "aborted",
};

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
     * 打开会话浮层（若未打开），返回 {popup, created, searchValue}。
     * searchValue 用于结束后还原用户原本的搜索词。
     */
    async function openPopup() {
        const current = panel();
        if (!current) {
            return {fail: ADAPTER_FAIL.NO_PANEL};
        }
        let popup = document.querySelector(POPUP_SELECTOR);
        if (popup) {
            const input = popup.querySelector(SEARCH_SELECTOR);
            return {popup, created: false, searchValue: input ? input.value : "", button: null};
        }
        const button = current.querySelector(MENU_BTN_SELECTOR);
        if (!button) {
            warn("menu-btn-miss", "面板里找不到会话管理按钮 " + MENU_BTN_SELECTOR +
                "，无法用点击的方式操作会话");
            return {fail: ADAPTER_FAIL.NO_MENU_BTN};
        }
        button.click();
        popup = await waitForPopup(2000, true);
        if (!popup) {
            return {fail: ADAPTER_FAIL.NO_POPUP};
        }
        const input = popup.querySelector(SEARCH_SELECTOR);
        return {popup, created: true, searchValue: input ? input.value : "", button};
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
     */
    async function revealInManager(id) {
        const current = panel();
        if (!current) {
            return false;
        }
        const handle = await openPopup();
        if (handle.fail) {
            return false;
        }
        const popup = handle.popup;
        popup.style.visibility = "";
        const item = await waitForItem(popup, id, 2500);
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
