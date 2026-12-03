/**
 * 会话查找器。
 *
 * 只搜「已经成功加载到的会话元数据」，不读会话正文、不发额外请求。
 * 结果一次最多画 PICKER_RENDER_LIMIT 条，其余用总数说明，避免几千条会话把对话框拖死。
 * 选中后统一走 SwitchCoordinator，不在这里另写一套原生点击。
 */
import {Dialog, showMessage} from "siyuan";
import {PICKER_DEBOUNCE, PICKER_RENDER_LIMIT} from "../constants.js";
import {escapeHtml} from "../utils/dom.js";
import {ADAPTER_FAIL} from "../native/agent-panel-adapter.js";
import {pickerDialogWidth, pickerItemHtml} from "./picker-view.js";

const FILTERS = ["all", "running", "unread"];

export function openSessionPicker(context) {
    const L = context.plugin.L;
    const store = context.store;

    let filter = "all";
    let activeIndex = 0;
    let visible = [];
    let debounceTimer = 0;
    // 最近一次操作反馈。和「结果统计」分开展示：0.3.1 里刷新失败会被
    // 「没有匹配的会话」直接盖掉，用户以为只是没搜到。
    let notice = null;
    // 正在进行的操作："" 表示空闲，"refresh" 或 "manager"。
    // 等待期间两个按钮都禁用，防止重复点击原生按钮或重复刷新。
    let busy = "";

    const dialog = new Dialog({
        title: L.pickerTitle,
        width: pickerDialogWidth(),
        content: '<div class="b3-dialog__content agent-tabs-picker">' +
            '<input class="b3-text-field fn__block" data-role="search" type="text" placeholder="' +
            escapeHtml(L.pickerPlaceholder) + '" aria-label="' + escapeHtml(L.pickerTitle) + '">' +
            '<div class="agent-tabs-picker__filters" role="tablist">' +
            FILTERS.map((key) => '<button type="button" class="b3-button b3-button--outline fn__size200"' +
                ' data-filter="' + key + '" role="tab" aria-selected="' + (key === filter) + '">' +
                escapeHtml(labelOf(L, key)) + "</button>").join("") +
            "</div>" +
            // aria-live：刷新和管理的结果要让读屏也念出来，而不是只有视觉用户看得到。
            '<div class="agent-tabs-picker__status" data-role="status" aria-live="polite"></div>' +
            '<div class="agent-tabs-picker__list" data-role="list" role="listbox"' +
            ' aria-label="' + escapeHtml(L.pickerTitle) + '"></div>' +
            '<div class="agent-tabs-picker__footer">' +
            '<button type="button" class="b3-button b3-button--outline" data-action="retry">' +
            escapeHtml(L.pickerRetry) + "</button>" +
            '<button type="button" class="b3-button b3-button--outline" data-action="manager">' +
            escapeHtml(L.pickerOpenManager) + "</button>" +
            '<span class="agent-tabs-picker__hint">' + escapeHtml(L.keyboardHint) + "</span>" +
            "</div>" +
            "</div>",
    });

    const root = dialog.element;
    const input = root.querySelector('[data-role="search"]');
    const list = root.querySelector('[data-role="list"]');
    const status = root.querySelector('[data-role="status"]');

    /** 对话框是否还活着。异步回调里一律先问这个，避免往已销毁的 DOM 上写。 */
    function alive() {
        return !!root && root.isConnected !== false;
    }

    function labelOf(labels, key) {
        if (key === "running") {
            return labels.pickerRunning;
        }
        if (key === "unread") {
            return labels.pickerUnread;
        }
        return labels.pickerAll;
    }

    function matches(session, keyword) {
        if (filter === "running" && !session.agentRunning) {
            return false;
        }
        if (filter === "unread" && !store.isUnread(session.id)) {
            return false;
        }
        if (!keyword) {
            return true;
        }
        return (session.title || "").toLowerCase().includes(keyword);
    }

    function compute() {
        const keyword = (input.value || "").trim().toLowerCase();
        const all = store.sessions.filter((session) => matches(session, keyword));
        // 更新时间新的排前面：刚聊过的会话更可能是要找的那个。
        all.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        visible = all.slice(0, PICKER_RENDER_LIMIT);
        return all.length;
    }

    /** 把反馈转成一句人话。total 是当前筛选下的结果数，用于「共 N 个结果」。 */
    function noticeText(total) {
        if (!notice) {
            return "";
        }
        switch (notice.kind) {
            case "refreshing":
                return L.refreshing;
            case "refreshed":
                return L.refreshed + " · " + L.pickerTotal.replace("${count}", String(total));
            case "partial":
                return L.pickerRefreshPartial;
            case "failed":
                return L.pickerRefreshFailed;
            case "manager":
                return L.pickerManagerOpening;
            case "managerFailed":
                return notice.message || L.pickerManagerFailed;
            default:
                return "";
        }
    }

    /**
     * 把 openManager 的失败码映射成用户能理解的一句话。
     *
     * 每个码代表卡在哪一步：找不到面板、找不到按钮、布局没稳定（面板还在展开）、
     * 浮层没出现、浮层出现但不可见。这样用户知道是该等一等、展开面板，还是重试。
     */
    function managerErrorMessage(fail) {
        switch (fail) {
            case ADAPTER_FAIL.NO_PANEL:
                return L.panelNotOpen;
            case ADAPTER_FAIL.NO_MENU_BTN:
                return L.pickerManagerNoMenuBtn;
            case ADAPTER_FAIL.NO_LAYOUT:
                return L.pickerManagerNoLayout;
            case ADAPTER_FAIL.INVISIBLE:
                return L.pickerManagerInvisible;
            case ADAPTER_FAIL.NO_POPUP:
                return L.pickerManagerNoPopup;
            case ADAPTER_FAIL.NO_ITEM:
                return L.pickerManagerNotFound;
            default:
                return L.pickerManagerFailed;
        }
    }

    function setActionsDisabled(disabled) {
        root.querySelectorAll("[data-action]").forEach((btn) => {
            btn.disabled = disabled;
        });
    }

    function render() {
        const total = compute();
        if (activeIndex >= visible.length) {
            activeIndex = visible.length > 0 ? visible.length - 1 : 0;
        }

        const parts = [];
        const text = noticeText(total);
        if (text) {
            parts.push(escapeHtml(text));
        }
        if (total === 0) {
            parts.push(escapeHtml(L.pickerEmpty));
        } else {
            parts.push(escapeHtml(L.pickerTotal.replace("${count}", String(total))));
            if (total > visible.length) {
                parts.push(escapeHtml(L.pickerLimited.replace("${shown}", String(visible.length))));
            }
            if (store.lastFetch.status === "partial") {
                parts.push(escapeHtml(L.pickerIncomplete));
            }
        }
        status.textContent = "";
        for (let index = 0; index < parts.length; index++) {
            if (index > 0) {
                status.appendChild(document.createTextNode(" · "));
            }
            status.insertAdjacentHTML("beforeend", parts[index]);
        }

        if (visible.length === 0) {
            list.innerHTML = '<div class="agent-tabs-picker__empty">' + escapeHtml(L.pickerEmpty) + "</div>";
            return;
        }

        list.innerHTML = visible.map((session, index) => pickerItemHtml({
            session,
            L,
            index,
            activeIndex,
            running: session.agentRunning,
            unread: store.isUnread(session.id),
            pinned: context.plugin.isPinned(session.id) || session.pinnedAt > 0,
        })).join("");

        const active = list.querySelector(".agent-tabs-picker__item.is-active");
        if (active && typeof active.scrollIntoView === "function") {
            active.scrollIntoView({block: "nearest"});
        }
    }

    function choose(index) {
        const session = visible[index];
        if (!session) {
            return;
        }
        context.plugin.openTab(session.id);
        store.markRead(session.id);
        context.plugin.queueSave(true);
        void context.switchTo(session.id);
        dialog.destroy();
    }

    function moveFocus(delta) {
        if (visible.length === 0) {
            return;
        }
        activeIndex = (activeIndex + delta + visible.length) % visible.length;
        render();
    }

    /**
     * 「重新加载」：等真实结果，不再用固定 400ms 定时器猜什么时候结束。
     *
     * 0.3.1 的做法是 fire-and-forget 加 400ms 后重绘，慢请求时重绘出来的
     * 还是旧数据，用户点了等于没点。现在等 refreshNow() 返回结果再重绘，
     * 并把完整成功 / 部分成功 / 失败分别写进状态区。
     */
    async function runRefresh() {
        if (busy) {
            return;
        }
        busy = "refresh";
        notice = {kind: "refreshing"};
        setActionsDisabled(true);
        render();

        let result = null;
        try {
            result = await context.plugin.refreshNow();
        } catch (error) {
            result = {status: "error"};
        }
        busy = "";
        if (!alive()) {
            // 等待期间用户自己关了查找器：不重开、不再动 DOM。
            return;
        }
        const state = result && result.status;
        if (state === "complete") {
            notice = {kind: "refreshed"};
        } else if (state === "partial") {
            notice = {kind: "partial"};
        } else {
            // error 和 aborted 都算没拿到新数据；已有结果留在列表里不动。
            notice = {kind: "failed"};
        }
        setActionsDisabled(false);
        render();
    }

    /**
     * 「打开会话管理」：先确认原生浮层真的可用，再关掉查找器。
     *
     * 0.3.1 是先 dialog.destroy() 再 fire-and-forget 调原生，一旦原生没开起来，
     * 用户只看到查找器消失、什么都没发生。现在改成等结果：成功才销毁，
     * 失败就留着让用户重试。
     */
    async function runManager() {
        if (busy) {
            return;
        }
        busy = "manager";
        notice = {kind: "manager"};
        setActionsDisabled(true);
        render();

        let result = null;
        try {
            result = await context.openManager(store.activeId, {source: "picker"});
        } catch (error) {
            result = {ok: false, fail: ""};
        }
        busy = "";
        if (!alive()) {
            return;
        }
        if (result && result.ok === true) {
            setActionsDisabled(false);
            dialog.destroy();
            if (result.located === false) {
                // 浮层确实打开了，只是列表里没有目标会话（可能已被删除）。
                // 这时不该报「打开失败」，但也不能让用户以为定位成功了。
                showMessage(L.pickerManagerNotFound, 4000);
            }
            return;
        }
        if (result && result.fail === ADAPTER_FAIL.ABORTED) {
            // 插件正在卸载：静默，不弹任何东西。
            setActionsDisabled(false);
            return;
        }
        notice = {kind: "managerFailed", message: managerErrorMessage(result && result.fail)};
        setActionsDisabled(false);
        render();
    }

    input.addEventListener("input", () => {
        window.clearTimeout(debounceTimer);
        debounceTimer = window.setTimeout(() => {
            activeIndex = 0;
            render();
        }, PICKER_DEBOUNCE);
    });

    input.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            moveFocus(1);
            return;
        }
        if (event.key === "ArrowUp") {
            event.preventDefault();
            moveFocus(-1);
            return;
        }
        if (event.key === "Enter") {
            event.preventDefault();
            choose(activeIndex);
            return;
        }
        if (event.key === "Escape") {
            event.preventDefault();
            dialog.destroy();
        }
    });

    root.addEventListener("click", (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }
        const filterBtn = target.closest("[data-filter]");
        if (filterBtn) {
            filter = filterBtn.getAttribute("data-filter");
            root.querySelectorAll("[data-filter]").forEach((btn) => {
                btn.setAttribute("aria-selected", String(btn === filterBtn));
            });
            activeIndex = 0;
            render();
            return;
        }
        const actionBtn = target.closest("[data-action]");
        if (actionBtn) {
            if (actionBtn.disabled) {
                return;
            }
            const action = actionBtn.getAttribute("data-action");
            if (action === "retry") {
                void runRefresh();
                return;
            }
            if (action === "manager") {
                // 声明入口来源：查找器是居中的模态框，原生浮层从这里拉起时
                // 贴原生按钮锚点会跑到屏幕角落，适配层据此改走视口居中。
                void runManager();
                return;
            }
        }
        const item = target.closest(".agent-tabs-picker__item");
        if (item) {
            const index = Number(item.getAttribute("data-index"));
            if (Number.isInteger(index)) {
                activeIndex = index;
                choose(index);
            }
        }
    });

    dialog.element.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            dialog.destroy();
        }
    });

    render();
    window.setTimeout(() => {
        if (input.isConnected) {
            input.focus();
            input.select();
        }
    }, 30);

    return dialog;
}
