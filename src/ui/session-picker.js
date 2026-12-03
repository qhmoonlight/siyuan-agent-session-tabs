/**
 * 会话查找器。
 *
 * 只搜「已经成功加载到的会话元数据」，不读会话正文、不发额外请求。
 * 结果一次最多画 PICKER_RENDER_LIMIT 条，其余用总数说明，避免几千条会话把对话框拖死。
 * 选中后统一走 SwitchCoordinator，不在这里另写一套原生点击。
 */
import {Dialog} from "siyuan";
import {PICKER_DEBOUNCE, PICKER_RENDER_LIMIT} from "../constants.js";
import {escapeHtml} from "../utils/dom.js";

const FILTERS = ["all", "running", "unread"];

export function openSessionPicker(context) {
    const L = context.plugin.L;
    const store = context.store;

    let filter = "all";
    let activeIndex = 0;
    let visible = [];
    let debounceTimer = 0;

    const dialog = new Dialog({
        title: L.pickerTitle,
        width: "560px",
        content: '<div class="b3-dialog__content agent-tabs-picker">' +
            '<input class="b3-text-field fn__block" data-role="search" type="text" placeholder="' +
            escapeHtml(L.pickerPlaceholder) + '" aria-label="' + escapeHtml(L.pickerTitle) + '">' +
            '<div class="agent-tabs-picker__filters" role="tablist">' +
            FILTERS.map((key) => '<button type="button" class="b3-button b3-button--outline fn__size200"' +
                ' data-filter="' + key + '" role="tab" aria-selected="' + (key === filter) + '">' +
                escapeHtml(labelOf(L, key)) + "</button>").join("") +
            "</div>" +
            '<div class="agent-tabs-picker__status" data-role="status"></div>' +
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

    function render() {
        const total = compute();
        if (activeIndex >= visible.length) {
            activeIndex = visible.length > 0 ? visible.length - 1 : 0;
        }

        const parts = [];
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

        list.innerHTML = visible.map((session, index) => {
            const title = session.title || L.untitled;
            const running = session.agentRunning;
            const unread = store.isUnread(session.id);
            const pinned = context.plugin.isPinned(session.id) || session.pinnedAt > 0;
            const marks = [];
            if (running) {
                marks.push(L.tabRunning);
            }
            if (unread && !running) {
                marks.push(L.tabDone);
            }
            if (pinned) {
                marks.push(L.tabPinned);
            }
            return '<div class="agent-tabs-picker__item' + (index === activeIndex ? " is-active" : "") + '"' +
                ' role="option" aria-selected="' + (index === activeIndex) + '"' +
                ' data-id="' + escapeHtml(session.id) + '" data-index="' + index + '">' +
                '<span class="agent-tabs-picker__title">' + escapeHtml(title) + "</span>" +
                (marks.length > 0 ? '<span class="agent-tabs-picker__marks">' +
                    escapeHtml(marks.join(" · ")) + "</span>" : "") +
                '<span class="agent-tabs-picker__time">' + escapeHtml(formatTime(session.updatedAt)) + "</span>" +
                "</div>";
        }).join("");

        const active = list.querySelector(".agent-tabs-picker__item.is-active");
        if (active && typeof active.scrollIntoView === "function") {
            active.scrollIntoView({block: "nearest"});
        }
    }

    function formatTime(value) {
        const at = Number(value);
        if (!Number.isFinite(at) || at <= 0) {
            return "";
        }
        const date = new Date(at);
        const pad = (num) => (num < 10 ? "0" + num : String(num));
        return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
            " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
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
            const action = actionBtn.getAttribute("data-action");
            if (action === "retry") {
                void context.plugin.refreshNow();
                window.setTimeout(() => {
                    if (dialog.element && dialog.element.isConnected) {
                        render();
                    }
                }, 400);
                return;
            }
            if (action === "manager") {
                dialog.destroy();
                context.openManager(store.activeId);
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
