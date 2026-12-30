/**
 * 标签栏组件。
 *
 * 只负责三件事：把 store 里的会话数据画成一行页签、接住用户交互、保持焦点与滚动位置。
 * 数据怎么来、切换怎么确认，都不在这里管。
 *
 * 渲染采用按 id 的 keyed 更新：数据没变不碰 DOM，只有变化的那几个页签重建，
 * 这样状态点刷新不会导致焦点丢失、也不会整行闪一下。
 */
import {
    BACKGROUND_BACKOFF_STEPS,
    BACKGROUND_POLL_INTERVAL,
    COMPACT_WIDTH,
    HEADER_SELECTOR,
    POLL_BACKOFF_STEPS,
} from "../constants.js";
import {
    RESTORE_MAX_ATTEMPTS,
    pickRestoreTarget,
    restoreStateOf,
    shouldRestore,
} from "../state/restore.js";
import {
    captureFocus,
    clamp,
    escapeHtml,
    restoreFocus,
    sleep,
} from "../utils/dom.js";

export class TabBar {

    constructor(context) {
        this.ctx = context;
        this.plugin = context.plugin;
        this.store = context.store;
        this.panel = context.panel;

        this.el = null;
        this.scroller = null;
        this.notice = null;
        this.toggleLabel = null;
        this.toggleBadge = null;
        this.panelId = "";

        this.destroyed = false;
        this.nodes = new Map();
        this.renderedKey = "";
        this.renderedIds = [];
        this.lastScrolledActive = "";

        this.refreshing = false;
        this.pendingRefresh = false;
        this.refreshPromise = null;
        this.timer = 0;
        this.failStreak = 0;

        this.dragId = "";
        this.suppressClick = false;
        this.focusIndex = -1;
        this.resizeObserver = null;
        this.resizeTimer = 0;

        // 重启后恢复页签状态用的标记挂在这个实例上，
        // 真正的「只恢复一次」记在 plugin 上（见 maybeRestore），因为标签栏会重建。
        this.onClick = this.onClick.bind(this);
        this.onContextMenu = this.onContextMenu.bind(this);
        this.onWheel = this.onWheel.bind(this);
        this.onKeyDown = this.onKeyDown.bind(this);
        this.onScroll = this.onScroll.bind(this);
        this.onDragStart = this.onDragStart.bind(this);
        this.onDragOver = this.onDragOver.bind(this);
        this.onDrop = this.onDrop.bind(this);
        this.onDragEnd = this.onDragEnd.bind(this);
        this.onDocumentClick = this.onDocumentClick.bind(this);
        this.onVisibilityChange = this.onVisibilityChange.bind(this);
    }

    get L() {
        return this.plugin.L;
    }

    get settings() {
        return this.plugin.settings;
    }

    /** 页面可见、面板也在屏幕上：用户此刻看得到标签栏。 */
    isForeground() {
        return typeof document !== "undefined" && document.visibilityState === "visible" &&
            !!this.panel && this.panel.isConnected && this.panel.clientWidth > 0;
    }

    /**
     * 是否还有「已经观察到运行中」的会话。
     * 后台只为它们保底轮询；没有就不排下一次，等页面重新可见时再恢复。
     */
    hasRunningSessions() {
        const sessions = this.store && Array.isArray(this.store.sessions) ? this.store.sessions : [];
        return sessions.some((session) => !!(session && session.agentRunning));
    }

    /* ---------- 生命周期 ---------- */

    mounted() {
        return !!(this.el && this.el.isConnected && this.panel && this.panel.isConnected &&
            this.el.parentElement === this.panel);
    }

    mount() {
        if (this.destroyed || !this.panel || !this.panel.isConnected) {
            return false;
        }
        const header = this.panel.querySelector(HEADER_SELECTOR);
        if (!header) {
            this.ctx.warn("mount-header", "面板里找不到顶栏 " + HEADER_SELECTOR +
                "，无法插入标签栏");
            return false;
        }
        this.ctx.clearWarn("mount-header");
        if (!this.el) {
            this.createElement();
        }
        if (this.el.previousElementSibling !== header) {
            header.after(this.el);
        }
        this.updateActions();
        this.render(true);
        // 先立刻跑一轮拿数据，再按正常间隔排下一次。
        // 这里不能用 schedule(0)：面板刚插入时 clientWidth 可能还是 0，
        // tick 会直接跳过刷新，页签要等到下一个轮询周期才出现。
        void this.refresh();
        this.schedule();
        return true;
    }

    createElement() {
        const el = document.createElement("div");
        el.className = "agent-tabs";
        el.setAttribute("data-agent-tabs", "1");
        el.innerHTML = '<div class="agent-tabs__toggle" data-action="toggle" role="button"' +
            ' tabindex="-1" aria-haspopup="menu">' +
            '<svg class="agent-tabs__toggle-icon agent-tabs__toggle-menu"><use xlink:href="#iconMenu"></use></svg>' +
            '<span class="agent-tabs__toggle-label"></span>' +
            '<span class="agent-tabs__toggle-badge" hidden></span>' +
            '<svg class="agent-tabs__toggle-icon agent-tabs__toggle-arrow"><use xlink:href="#iconDown"></use></svg>' +
            "</div>" +
            '<div class="agent-tabs__scroll" role="tablist" aria-orientation="horizontal"></div>' +
            '<div class="agent-tabs__notice" data-role="join-notice" hidden></div>' +
            '<div class="agent-tabs__actions">' +
            '<button class="agent-tabs__btn" type="button" data-action="new"></button>' +
            '<button class="agent-tabs__btn" type="button" data-action="picker"></button>' +
            '<button class="agent-tabs__btn" type="button" data-action="more"' +
            ' aria-haspopup="menu"></button>' +
            "</div>";

        this.el = el;
        this.scroller = el.querySelector(".agent-tabs__scroll");
        this.notice = el.querySelector('[data-role="join-notice"]');
        this.toggleLabel = el.querySelector(".agent-tabs__toggle-label");
        this.toggleBadge = el.querySelector(".agent-tabs__toggle-badge");
        this.ensurePanelId();

        el.addEventListener("click", this.onClick);
        el.addEventListener("contextmenu", this.onContextMenu);
        el.addEventListener("wheel", this.onWheel, {passive: false});
        el.addEventListener("dragstart", this.onDragStart);
        el.addEventListener("dragover", this.onDragOver);
        el.addEventListener("drop", this.onDrop);
        el.addEventListener("dragend", this.onDragEnd);
        this.scroller.addEventListener("scroll", this.onScroll, {passive: true});
        this.scroller.addEventListener("keydown", this.onKeyDown);
        document.addEventListener("click", this.onDocumentClick, true);
        document.addEventListener("visibilitychange", this.onVisibilityChange);

        if (typeof ResizeObserver === "function") {
            this.resizeObserver = new ResizeObserver(() => {
                if (this.destroyed || !this.el) {
                    return;
                }
                window.clearTimeout(this.resizeTimer);
                this.resizeTimer = window.setTimeout(() => {
                    if (!this.destroyed) {
                        this.render(false);
                    }
                }, 150);
            });
            this.resizeObserver.observe(this.panel);
        }
    }

    destroy() {
        this.destroyed = true;
        this.stopPolling();
        this.ctx.coordinator.invalidate();
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
        window.clearTimeout(this.resizeTimer);
        if (this.scroller) {
            this.scroller.removeEventListener("scroll", this.onScroll);
            this.scroller.removeEventListener("keydown", this.onKeyDown);
        }
        if (this.el) {
            this.el.removeEventListener("click", this.onClick);
            this.el.removeEventListener("contextmenu", this.onContextMenu);
            this.el.removeEventListener("wheel", this.onWheel);
            this.el.removeEventListener("dragstart", this.onDragStart);
            this.el.removeEventListener("dragover", this.onDragOver);
            this.el.removeEventListener("drop", this.onDrop);
            this.el.removeEventListener("dragend", this.onDragEnd);
            this.el.remove();
        }
        document.removeEventListener("click", this.onDocumentClick, true);
        document.removeEventListener("visibilitychange", this.onVisibilityChange);
        this.el = null;
        this.scroller = null;
        this.nodes.clear();
        this.renderedIds = [];
    }

    /* ---------- 调度 ---------- */

    /**
     * 自调度定时器：间隔从「本轮结束」算起，而不是固定节拍。
     * 用 setInterval 的话，一轮刷新慢于间隔时会出现请求叠罗汉。
     */
    schedule(delay) {
        if (this.destroyed) {
            return;
        }
        this.stopPolling();
        const wait = typeof delay === "number" ? delay : this.pollMillis();
        // pollMillis 返回 null：后台且没有运行中的会话，不需要再轮询。
        if (wait === null) {
            return;
        }
        this.timer = window.setTimeout(() => {
            this.timer = 0;
            void this.tick();
        }, wait);
    }

    pollMillis() {
        const base = clamp(Number(this.settings.pollInterval) || 15, 5, 60) * 1000;
        if (!this.isForeground()) {
            // 后台不能按前台频率刷，也不能完全不刷：只对运行中的会话保底检测完成，
            // 间隔不低于 BACKGROUND_POLL_INTERVAL，失败后再按更长的阶梯退避。
            if (!this.hasRunningSessions()) {
                return null;
            }
            const floor = Math.max(base, BACKGROUND_POLL_INTERVAL * 1000);
            if (!this.failStreak) {
                return floor;
            }
            const steps = BACKGROUND_BACKOFF_STEPS;
            const step = steps[Math.min(this.failStreak, steps.length) - 1] * 1000;
            return Math.max(floor, step);
        }
        if (!this.failStreak) {
            return base;
        }
        const steps = POLL_BACKOFF_STEPS;
        const step = steps[Math.min(this.failStreak, steps.length) - 1] * 1000;
        return Math.max(base, step);
    }

    stopPolling() {
        if (this.timer) {
            window.clearTimeout(this.timer);
            this.timer = 0;
        }
    }

    async tick() {
        if (this.destroyed) {
            return;
        }
        // 前台照旧刷新；后台只有存在运行中的会话时才刷新（检测它们是否完成）。
        if (this.isForeground() || this.hasRunningSessions()) {
            await this.refresh();
        }
        if (this.destroyed) {
            return;
        }
        this.schedule();
    }

    onVisibilityChange() {
        if (this.destroyed) {
            return;
        }
        if (document.visibilityState === "visible") {
            // 页面重新可见时立刻补一次，但别把正在进行的那一轮打断。
            this.schedule(0);
            return;
        }
        // 变为后台：按后台策略重排定时器；没有运行中的会话就停掉轮询。
        this.schedule();
    }

    /* ---------- 数据 ---------- */

    /**
     * 同步一轮会话列表，返回本轮结果 {status, code, total, complete, at}。
     *
     * 调度包装与实际那一轮分开，原因见 0.3.1 的问题：refresh() 在已有刷新时
     * 只设 pendingRefresh 就返回，调用方以为刷新完了（查找器的「重新加载」
     * 就是这样提前结束等待的）。现在并发调用共享同一个 refreshPromise，
     * 并且要等补刷也跑完才 resolve。
     */
    async refresh() {
        if (this.destroyed) {
            return {status: "aborted", code: 0, total: 0, complete: false, at: Date.now()};
        }
        if (this.refreshPromise) {
            // 已有请求在跑：登记一次补刷，然后等那一个（含补刷）结束。
            this.pendingRefresh = true;
            return this.refreshPromise;
        }
        const promise = (async () => {
            let result = null;
            for (;;) {
                this.pendingRefresh = false;
                result = await this.runRefresh();
                if (this.destroyed || !this.pendingRefresh) {
                    break;
                }
            }
            return result;
        })();
        this.refreshPromise = promise;
        try {
            return await promise;
        } finally {
            if (this.refreshPromise === promise) {
                this.refreshPromise = null;
            }
        }
    }

    /** 真正跑一轮。只由 refresh() 调用，返回本轮结果。 */
    async runRefresh() {
        const at = Date.now();
        if (this.destroyed) {
            return {status: "aborted", code: 0, total: 0, complete: false, at};
        }
        this.refreshing = true;
        try {
            const result = await this.ctx.repository.fetchAll();
            if (this.destroyed) {
                return {status: "aborted", code: 0, total: 0, complete: false, at};
            }
            let status = "complete";
            if (!result.complete) {
                status = (result.sessions.length === 0 && result.code !== 0) ? "error" : "partial";
            }
            const stamp = Date.now();
            this.store.lastFetch = {
                code: result.code,
                total: result.total,
                pages: result.pages,
                complete: result.complete,
                hasTotal: !!result.hasTotal,
                status,
                at: stamp,
            };
            this.failStreak = status === "complete" ? 0 : this.failStreak + 1;
            this.store.failStreak = this.failStreak;
            if (status === "complete") {
                this.store.lastCompleteAt = stamp;
            }
            this.reportWarnings(result, status);

            if (!(status === "error" && result.sessions.length === 0)) {
                const normalized = this.ctx.repository.normalize(result.sessions);
                const removed = this.store.merge(normalized, status === "complete");
                if (removed.length > 0) {
                    this.plugin.dropSessions(removed);
                }
                this.plugin.markInitialized();
                this.resolveActive();
                this.render(false);
                this.ctx.onSynced();
                this.maybeRestore();
            }
            return {
                status,
                code: result.code,
                total: result.total,
                complete: !!result.complete,
                at: stamp,
            };
        } finally {
            this.refreshing = false;
        }
    }

    reportWarnings(result, status) {
        if (result.code !== 0) {
            this.ctx.warn("fetch-code", "lsSessions 返回异常，code =", result.code,
                "msg =", result.msg || "", "；已拿到的", result.sessions.length, "条仍会合并进标签栏");
        } else {
            this.ctx.clearWarn("fetch-code");
        }
        if (status === "partial") {
            this.ctx.warn("fetch-partial", "会话列表只拉到", result.sessions.length, "/",
                result.total, "条（", result.pages, "页），页签可能不完整");
        } else if (status === "complete") {
            this.ctx.clearWarn("fetch-partial");
        }
    }

    /**
     * 当前会话推断，按可靠性从高到低：
     * 1. 面板实例的 sessionId，但必须真实存在于会话列表里
     * 2. 已打开的原生浮层里的勾选项
     * 3. 插件记下的最近一次确认值
     * 4. 用户点过、原生还没确认的请求值
     * 5. 标题全等匹配
     */
    detectActiveId() {
        const store = this.store;
        const instanceId = this.ctx.adapter.instanceSessionId();
        if (instanceId && store.has(instanceId)) {
            this.ctx.clearWarn("instance-unsaved");
            return instanceId;
        }
        if (instanceId) {
            this.ctx.warn("instance-unsaved",
                "面板实例的 sessionId 不在会话列表里（未保存的新会话？），暂时改用兜底判断：", instanceId);
        } else {
            this.ctx.clearWarn("instance-unsaved");
        }
        const popupId = this.ctx.adapter.readPopupActiveId();
        if (popupId && store.has(popupId)) {
            return popupId;
        }
        if (store.lastKnownSessionId && store.has(store.lastKnownSessionId)) {
            return store.lastKnownSessionId;
        }
        if (store.pendingSwitchId && store.has(store.pendingSwitchId)) {
            return store.pendingSwitchId;
        }
        const title = this.ctx.adapter.panelTitle();
        if (!title) {
            this.ctx.warn("active-title", "面板标题读不到文本，无法兜底判断当前会话");
            return "";
        }
        this.ctx.clearWarn("active-title");
        const matches = this.store.sessions.filter((session) => session.title === title);
        if (matches.length === 1) {
            return matches[0].id;
        }
        if (matches.length > 1) {
            this.ctx.warn("active-title-dup", "有 " + matches.length +
                " 个会话同名「" + title + "」，标题兜底无法判断");
        }
        return "";
    }

    resolveActive() {
        if (this.plugin && this.plugin.emptyResetting) {
            return false;
        }
        const next = this.detectActiveId();
        if (!next) {
            return false;
        }
        if (this.plugin && typeof this.plugin.isClosedTab === "function" &&
            this.plugin.isClosedTab(next)) {
            this.store.lastKnownSessionId = "";
            if (typeof this.plugin.handleClosedActive === "function") {
                this.plugin.handleClosedActive(next);
            }
            return false;
        }
        this.store.lastKnownSessionId = next;
        const changed = this.store.activeId !== next;
        if (changed) {
            this.plugin.openTab(next);
        }
        this.store.commitActive(next);
        this.dropStaleSwitch(next);
        return changed;
    }

    /**
     * 重启后把页签对应的会话恢复出来。
     *
     * 为什么必须主动做：思源重启后面板 initSessions() 会新建一个空会话，
     * 原生不会回到上次的会话；而 detectActiveId() 认不出这个空会话（它不在会话列表里），
     * resolveActive() 因此直接返回，没人发切换，页签就一直空着等用户手点。
     *
     * 状态放在 plugin 上而不是这里，因为标签栏会随面板重建；
     * 「整个插件生命周期只恢复一次」必须跨重建成立，否则用户手动切走后又被拽回来。
     */
    maybeRestore() {
        if (this.destroyed) {
            return false;
        }
        if (this.plugin && this.plugin.emptyResetting) {
            return false;
        }
        const state = restoreStateOf(this.plugin);
        if (state.done || state.busy) {
            return false;
        }
        const openTabs = this.plugin.state.openTabs;
        const available = this.store.sessions.map((session) => session.id);
        const options = {
            openTabs,
            available,
            activeTabId: this.plugin.state.activeTabId,
            currentId: this.store.activeId,
            pending: !!this.store.pendingSwitchId,
            hasInstance: !!this.ctx.adapter.findInstance(),
        };
        const target = pickRestoreTarget(options);
        if (!target || !shouldRestore(options)) {
            return false;
        }
        if (state.attempts >= RESTORE_MAX_ATTEMPTS) {
            state.done = true;
            this.ctx.warn("restore-giveup", "试了 " + RESTORE_MAX_ATTEMPTS +
                " 次都没能回到页签对应的会话，等用户手动切换");
            return false;
        }
        state.attempts += 1;
        state.busy = true;
        void this.ctx.switchTo(target).then((ok) => {
            state.busy = false;
            if (this.destroyed) {
                return;
            }
            if (ok) {
                state.done = true;
                state.attempts = 0;
                this.ctx.clearWarn("restore-giveup");
            }
        }).catch(() => {
            state.busy = false;
        });
        return true;
    }

    /**
     * 收掉迟迟没被确认的切换请求。
     *
     * 用户点了会话、插件记下 pending，然后原生那边失败了（busy 拦下、网络异常），
     * 插件收不到任何通知，页签就会一直挂着半透明的「正在切换」。
     * 这里用轮询兜底：已经过了一个轮询周期，而原生读到的当前会话还不是它，就认定失败。
     * 时长取 pollMillis()，因为轮询间隔本身是用户可配的（5～60 秒）。
     */
    dropStaleSwitch(currentId) {
        const store = this.store;
        const pending = store.pendingSwitchId;
        if (!pending || !store.pendingSwitchAt) {
            return false;
        }
        if (pending === currentId) {
            return false;
        }
        if (Date.now() - store.pendingSwitchAt < this.pollMillis()) {
            return false;
        }
        store.cancelSwitch();
        this.render(false);
        return true;
    }

    /* ---------- 页签集合 ---------- */

    /**
     * 固定状态以思源原生置顶为唯一事实来源（0.5.0 M5 裁决）。
     * 0.4.2 及更早版本的本地 pins 只是兼容镜像，不再单独决定固定显示。
     */
    isPinnedTab(session) {
        return !!(session && session.pinnedAt > 0);
    }

    /**
     * 为页签与对话区建立 aria-controls 关联。优先指向消息区；
     * 没有消息容器时退回到面板本身，并保证生成的 id 不冲突。
     */
    ensurePanelId() {
        if (this.panelId) {
            return this.panelId;
        }
        if (!this.panel) {
            return "";
        }
        const target = this.panel.querySelector(".agent-chat__messages") || this.panel;
        if (!target) {
            return "";
        }
        if (target.id) {
            this.panelId = target.id;
            return this.panelId;
        }
        let candidate = "agent-tabs-conversation";
        let suffix = 1;
        while (typeof document !== "undefined" &&
            document.getElementById && document.getElementById(candidate)) {
            candidate = "agent-tabs-conversation-" + (++suffix);
        }
        target.setAttribute("id", candidate);
        this.panelId = candidate;
        return this.panelId;
    }

    computeTabs() {
        const byId = new Map(this.store.sessions.map((session) => [session.id, session]));
        const result = [];
        for (const id of this.plugin.state.openTabs) {
            const session = byId.get(id);
            if (session) {
                result.push(session);
            }
        }
        return result;
    }

    get compact() {
        const width = this.panel.clientWidth || 0;
        return width > 0 && width < COMPACT_WIDTH;
    }

    /* ---------- 渲染 ---------- */

    updateActions() {
        if (!this.el) {
            return;
        }
        const L = this.L;
        const set = (action, label, icon) => {
            const btn = this.el.querySelector('[data-action="' + action + '"]');
            if (!btn) {
                return;
            }
            btn.setAttribute("aria-label", label);
            btn.title = label;
            btn.innerHTML = '<svg><use xlink:href="#' + icon + '"></use></svg>';
        };
        const newLabel = typeof this.plugin.withShortcut === "function"
            ? this.plugin.withShortcut(L.newSession, "hotkeyNewSession")
            : L.newSession;
        set("new", newLabel, "iconAdd");
        set("picker", L.picker, "iconSearch");
        set("more", L.more, "iconMore");
        const toggle = this.el.querySelector('[data-action="toggle"]');
        if (toggle) {
            // 折叠入口的名字就是当前会话，可访问名称用「打开会话列表」而不是会话标题，
            // 否则读屏会把同一个标题念两遍。
            toggle.setAttribute("aria-label", L.switchTabs || L.more);
            toggle.setAttribute("title", L.switchTabs || L.more);
        }
        const scroll = this.el.querySelector(".agent-tabs__scroll");
        if (scroll) {
            scroll.setAttribute("aria-label", L.switchTabs || L.more);
        }
    }

    /**
     * 主渲染。
     * force 为 true 时无视指纹整体重建；否则按 id 做 keyed 更新。
     */
    render(force) {
        if (!this.el || !this.scroller) {
            return;
        }
        const L = this.L;
        const compact = this.compact;
        const maxWidth = clamp(Number(this.settings.maxTabWidth) || 168, 96, 260);
        const tabs = this.computeTabs();
        const focusSnapshot = captureFocus(this.scroller);
        this.ensurePanelId();

        this.el.classList.toggle("agent-tabs--compact", compact);
        this.updateToggleLabel(tabs);
        this.updateUnreadBadge();
        this.updateJoinNotice(tabs);

        const current = this.store.activeId
            ? this.store.sessions.find((session) => session.id === this.store.activeId)
            : null;
        const hotkeyKey = this.settings.hotkeys
            ? "H:" + (this.settings.hotkeyCloseCurrent || "") + ":" +
                (this.settings.hotkeyPinCurrent || "")
            : "H:off";
        const key = tabs.map((session) => [
            session.id,
            session.title,
            session.agentRunning ? 1 : 0,
            this.isPinnedTab(session) ? 1 : 0,
            this.store.activeId === session.id ? 1 : 0,
            this.store.isUnread(session.id) ? 1 : 0,
            this.store.pendingSwitchId === session.id ? 1 : 0,
        ].join("\u0001")).join("\u0002") + "@" + compact + "@" + maxWidth + "@" +
            (this.store.activeId || "") + "@" + (current ? current.title : "") + "@" + hotkeyKey;

        if (!force && key === this.renderedKey) {
            return;
        }
        this.renderedKey = key;

        const scrollLeft = this.scroller.scrollLeft || 0;

        if (tabs.length === 0) {
            this.nodes.clear();
            this.renderedIds = [];
            this.scroller.innerHTML = '<div class="agent-tabs__empty" role="status">' +
                escapeHtml(L.noOpenTabs) + "</div>";
            this.updateScrollState();
            return;
        }

        // keyed 更新：按顺序复用已有节点，只重建真正变了的那几个。
        const nextNodes = new Map();
        const children = [];
        for (let index = 0; index < tabs.length; index++) {
            const session = tabs[index];
            const signature = this.itemSignature(session, maxWidth);
            const existing = this.nodes.get(session.id);
            let node;
            if (existing && existing.getAttribute("data-signature") === signature) {
                node = existing;
            } else {
                node = this.buildItem(session, maxWidth, index === this.focusIndex);
                if (!node) {
                    continue;
                }
                if (existing && existing.parentElement) {
                    existing.replaceWith(node);
                }
            }
            node.setAttribute("data-signature", signature);
            nextNodes.set(session.id, node);
            children.push(node);
        }
        this.nodes = nextNodes;
        this.renderedIds = tabs.map((session) => session.id);

        const empty = this.scroller.querySelector(".agent-tabs__empty");
        if (empty) {
            empty.remove();
        }
        for (let index = 0; index < children.length; index++) {
            const node = children[index];
            // children 在实机是 HTMLCollection（只含元素、无下标外的数组方法），
            // 这里只按下标读，不会踩到 slice/forEach 那类坑。
            const current = this.scroller.children[index];
            if (current !== node) {
                this.scroller.insertBefore(node, current || null);
            }
        }
        while (this.scroller.children.length > children.length) {
            const last = this.scroller.lastElementChild;
            if (!last) {
                break;
            }
            this.scroller.removeChild(last);
        }

        this.scroller.scrollLeft = scrollLeft;
        this.updateScrollState();
        this.ensureRovingTabIndex();

        if (this.store.activeId && this.store.activeId !== this.lastScrolledActive) {
            this.lastScrolledActive = this.store.activeId;
            const activeEl = this.nodes.get(this.store.activeId);
            if (activeEl && typeof activeEl.scrollIntoView === "function") {
                activeEl.scrollIntoView({block: "nearest", inline: "nearest"});
            }
        }

        restoreFocus(this.scroller, focusSnapshot);
    }

    itemSignature(session, maxWidth) {
        const shortcutKey = this.settings.hotkeys
            ? (this.settings.hotkeyCloseCurrent || "") + ":" + (this.settings.hotkeyPinCurrent || "")
            : "off";
        return [
            session.title,
            session.agentRunning ? 1 : 0,
            this.isPinnedTab(session) ? 1 : 0,
            this.store.activeId === session.id ? 1 : 0,
            this.store.isUnread(session.id) ? 1 : 0,
            this.store.pendingSwitchId === session.id ? 1 : 0,
            maxWidth,
            this.compact ? 1 : 0,
            shortcutKey,
        ].join("|");
    }

    /** 当前会话不在标签栏时显示占位提示与「加入标签栏」入口（M3）。 */
    updateJoinNotice(tabs) {
        if (!this.notice) {
            return;
        }
        const L = this.L;
        const currentId = this.store.activeId;
        const inTabs = !!currentId && tabs.some((session) => session.id === currentId);
        const current = currentId
            ? this.store.sessions.find((session) => session.id === currentId)
            : null;
        if (!current || inTabs) {
            this.notice.hidden = true;
            this.notice.innerHTML = "";
            return;
        }
        this.notice.hidden = false;
        this.notice.innerHTML = '<span class="agent-tabs__notice-text">' +
            escapeHtml(L.currentNotInTabs) + "</span>" +
            '<button class="agent-tabs__notice-btn" type="button" data-action="join">' +
            escapeHtml(L.joinCurrentMenu) + "</button>";
    }

    buildItem(session, maxWidth, focusable) {
        const L = this.L;
        const active = session.id === this.store.activeId;
        const running = session.agentRunning;
        const unread = this.store.isUnread(session.id);
        const pending = this.store.pendingSwitchId === session.id;
        const pinned = this.isPinnedTab(session);
        const title = session.title || L.untitled;

        let dotClass = "agent-tabs__dot";
        if (running) {
            dotClass += " agent-tabs__dot--running";
        } else if (unread) {
            dotClass += " agent-tabs__dot--done";
        }

        const shortcut = (setting) => (typeof this.plugin.shortcutFor === "function"
            ? this.plugin.shortcutFor(setting)
            : "");
        const closeShortcut = shortcut("hotkeyCloseCurrent");
        const pinShortcut = shortcut("hotkeyPinCurrent");
        const tipParts = [title];
        if (pinShortcut) {
            tipParts.push(L.pin + "：" + pinShortcut);
        }
        if (closeShortcut) {
            tipParts.push(L.close + "：" + closeShortcut);
        }
        const tip = tipParts.join(" · ");

        const node = document.createElement("div");
        node.className = "agent-tabs__item" +
            (active ? " agent-tabs__item--active" : "") +
            (pinned ? " agent-tabs__item--pinned" : "") +
            (pending ? " agent-tabs__item--pending" : "");
        node.setAttribute("role", "tab");
        node.setAttribute("data-id", session.id);
        node.setAttribute("draggable", "true");
        node.setAttribute("aria-selected", active ? "true" : "false");
        node.setAttribute("aria-controls", this.ensurePanelId());
        node.setAttribute("tabindex", focusable ? "0" : "-1");
        node.setAttribute("title", tip);
        node.style.maxWidth = maxWidth + "px";

        const statusParts = [];
        if (running) {
            statusParts.push(L.tabRunning);
        }
        if (unread && !running) {
            statusParts.push(L.tabDone);
        }
        if (pinned) {
            statusParts.push(L.tabPinned);
        }
        const aria = statusParts.length ? title + "，" + statusParts.join("，") : title;
        node.setAttribute("aria-label", aria);

        node.innerHTML = '<span class="' + dotClass + '"></span>' +
            (pinned ? '<svg class="agent-tabs__pin" aria-hidden="true"><use xlink:href="#iconPin"></use></svg>' : "") +
            '<span class="agent-tabs__label">' + escapeHtml(title) + "</span>" +
            '<button class="agent-tabs__close" type="button" tabindex="-1" aria-label="' +
            escapeHtml(title + " · " + L.close + (closeShortcut ? "（" + closeShortcut + "）" : "")) +
            '" title="' + escapeHtml(L.close + (closeShortcut ? "（" + closeShortcut + "）" : "")) + '">' +
            '<svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>';
        return node;
    }

    updateToggleLabel(tabs) {
        if (!this.toggleLabel) {
            return;
        }
        const L = this.L;
        const active = tabs.find((session) => session.id === this.store.activeId);
        const text = active ? (active.title || L.untitled) : (tabs.length > 0 ?
            (tabs[0].title || L.untitled) : L.noOpenTabs);
        this.toggleLabel.textContent = text;
        this.toggleLabel.setAttribute("title", text);
        const toggle = this.el && this.el.querySelector('[data-action="toggle"]');
        if (toggle) {
            // 折叠后仍要通过悬停看到完整会话标题（可能被 CSS 截断）。
            toggle.setAttribute("title", text + " · " + (L.switchTabs || L.more));
        }
    }

    updateUnreadBadge() {
        if (!this.toggleBadge) {
            return;
        }
        const count = this.store.unreadCount();
        if (count > 0) {
            this.toggleBadge.hidden = false;
            this.toggleBadge.textContent = String(count > 99 ? "99+" : count);
            this.toggleBadge.setAttribute("aria-label",
                this.L.unreadCount.replace("${count}", String(count)));
            return;
        }
        this.toggleBadge.hidden = true;
        this.toggleBadge.textContent = "";
        this.toggleBadge.removeAttribute("aria-label");
    }

    updateScrollState() {
        if (!this.scroller) {
            return;
        }
        const max = this.scroller.scrollWidth - this.scroller.clientWidth;
        this.scroller.classList.toggle("agent-tabs__scroll--left", this.scroller.scrollLeft > 1);
        this.scroller.classList.toggle("agent-tabs__scroll--right",
            max > 1 && this.scroller.scrollLeft < max - 1);
    }

    onScroll() {
        this.updateScrollState();
    }

    /* ---------- roving tabindex ---------- */

    ensureRovingTabIndex() {
        if (this.renderedIds.length === 0) {
            this.focusIndex = -1;
            return;
        }
        if (this.focusIndex < 0 || this.focusIndex >= this.renderedIds.length) {
            const activeIndex = this.renderedIds.indexOf(this.store.activeId);
            this.focusIndex = activeIndex >= 0 ? activeIndex : 0;
        }
        this.renderedIds.forEach((id, index) => {
            const node = this.nodes.get(id);
            if (node) {
                node.setAttribute("tabindex", index === this.focusIndex ? "0" : "-1");
            }
        });
    }

    focusTabAt(index) {
        const count = this.renderedIds.length;
        if (count === 0) {
            return;
        }
        const next = ((index % count) + count) % count;
        this.focusIndex = next;
        const node = this.nodes.get(this.renderedIds[next]);
        if (!node) {
            return;
        }
        this.ensureRovingTabIndex();
        node.focus();
        if (typeof node.scrollIntoView === "function") {
            node.scrollIntoView({block: "nearest", inline: "nearest"});
        }
    }

    /* ---------- 事件 ---------- */

    onClick(event) {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }
        if (this.suppressClick) {
            this.suppressClick = false;
            event.preventDefault();
            event.stopPropagation();
            return;
        }
        const actionEl = target.closest("[data-action]");
        if (actionEl && this.el.contains(actionEl)) {
            event.preventDefault();
            event.stopPropagation();
            const action = actionEl.getAttribute("data-action");
            if (action === "new") {
                this.ctx.createSession();
            } else if (action === "more") {
                this.ctx.openMoreMenu(actionEl, this.store.activeId);
            } else if (action === "picker") {
                this.ctx.openPicker();
            } else if (action === "join") {
                this.plugin.joinCurrentTab();
                this.render(false);
            } else if (action === "toggle") {
                this.ctx.openCompactMenu(actionEl);
            }
            return;
        }
        const closeEl = target.closest(".agent-tabs__close");
        const itemEl = target.closest(".agent-tabs__item");
        if (closeEl && itemEl) {
            event.preventDefault();
            event.stopPropagation();
            const closeId = itemEl.getAttribute("data-id");
            if (typeof this.plugin.closeTabById === "function") {
                this.plugin.closeTabById(closeId);
            } else {
                this.plugin.closeTab(closeId);
                this.store.markRead(closeId);
                this.plugin.queueSave(true);
            }
            this.render(false);
            return;
        }
        if (itemEl) {
            event.preventDefault();
            event.stopPropagation();
            const id = itemEl.getAttribute("data-id");
            this.focusIndex = this.renderedIds.indexOf(id);
            if (id) {
                void this.ctx.switchTo(id);
            }
        }
    }

    onContextMenu(event) {
        const target = event.target instanceof Element ? event.target.closest(".agent-tabs__item") : null;
        if (!target) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        this.ctx.openTabMenu(target.getAttribute("data-id"), event);
    }

    /**
     * 键盘操作：
     * ←/→ 移动焦点，Home/End 首尾，Enter/Space 切换，Shift+F10 打开菜单，Delete 关闭。
     */
    onKeyDown(event) {
        const item = event.target instanceof Element ? event.target.closest(".agent-tabs__item") : null;
        if (!item || this.destroyed) {
            return;
        }
        const index = this.renderedIds.indexOf(item.getAttribute("data-id"));
        if (index < 0) {
            return;
        }
        const id = item.getAttribute("data-id");
        let handled = true;
        switch (event.key) {
            case "ArrowLeft":
                this.focusTabAt(index - 1);
                break;
            case "ArrowRight":
                this.focusTabAt(index + 1);
                break;
            case "Home":
                this.focusTabAt(0);
                break;
            case "End":
                this.focusTabAt(this.renderedIds.length - 1);
                break;
            case "Enter":
            case " ":
            case "Spacebar":
                this.focusIndex = index;
                void this.ctx.switchTo(id);
                break;
            case "F10":
                if (!event.shiftKey) {
                    handled = false;
                    break;
                }
                this.ctx.openTabMenu(id, event);
                break;
            case "Delete":
                if (typeof this.plugin.closeTabById === "function") {
                    this.plugin.closeTabById(id);
                } else {
                    this.plugin.closeTab(id);
                    this.store.markRead(id);
                    this.plugin.queueSave(true);
                }
                this.render(false);
                break;
            default:
                handled = false;
        }
        if (handled) {
            event.preventDefault();
            event.stopPropagation();
        }
    }

    /**
     * 竖向滚轮转横向滚动，但只在「还能往那个方向滚」时才拦。
     * 滚到头之后必须把事件交还给页面，否则标签栏成了滚动黑洞。
     */
    onWheel(event) {
        const scroller = this.scroller;
        if (!scroller || scroller.scrollWidth <= scroller.clientWidth + 1) {
            return;
        }
        if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) {
            return;
        }
        const max = scroller.scrollWidth - scroller.clientWidth;
        if (event.deltaY > 0 && scroller.scrollLeft >= max - 1) {
            return;
        }
        if (event.deltaY < 0 && scroller.scrollLeft <= 1) {
            return;
        }
        event.preventDefault();
        scroller.scrollLeft += event.deltaY;
    }

    onDragStart(event) {
        const target = event.target instanceof Element ? event.target.closest(".agent-tabs__item") : null;
        if (!target) {
            return;
        }
        this.dragId = target.getAttribute("data-id") || "";
        this.suppressClick = true;
        if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = "move";
            try {
                event.dataTransfer.setData("text/plain", this.dragId);
            } catch (error) {
                // 部分环境禁止写入拖拽数据，忽略即可。
            }
        }
        target.classList.add("agent-tabs__item--dragging");
    }

    onDragOver(event) {
        const target = event.target instanceof Element ? event.target.closest(".agent-tabs__item") : null;
        if (!target || !this.dragId) {
            return;
        }
        event.preventDefault();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = "move";
        }
        this.clearDropHints();
        target.classList.add("agent-tabs__item--drop");
    }

    onDrop(event) {
        const target = event.target instanceof Element ? event.target.closest(".agent-tabs__item") : null;
        const dragId = this.dragId;
        this.dragId = "";
        this.clearDropHints();
        if (!target || !dragId) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        const targetId = target.getAttribute("data-id");
        if (!targetId || targetId === dragId) {
            return;
        }
        const rect = target.getBoundingClientRect();
        const before = event.clientX < rect.left + rect.width / 2;
        this.plugin.reorderTabs(dragId, targetId, before);
        this.plugin.queueSave(true);
        this.render(false);
    }

    onDragEnd() {
        this.dragId = "";
        this.clearDropHints();
        window.setTimeout(() => {
            this.suppressClick = false;
        }, 150);
    }

    clearDropHints() {
        if (!this.el) {
            return;
        }
        this.el.querySelectorAll(".agent-tabs__item--dragging, .agent-tabs__item--drop")
            .forEach((el) => {
                el.classList.remove("agent-tabs__item--dragging", "agent-tabs__item--drop");
            });
    }

    /**
     * 用户从原生会话浮层里点开某个会话，是明确的「打开」动作。
     * 程序化切换（coordinator）不在此列，那个分支自己会处理。
     */
    onDocumentClick(event) {
        if (this.destroyed || this.ctx.coordinator.busy) {
            return;
        }
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }
        const popup = target.closest(".agent-session-popup");
        if (!popup) {
            return;
        }
        if (target.closest(".b3-list-item__action") || target.closest(".agent-session-more")) {
            return;
        }
        const item = target.closest(".b3-list-item[data-id]");
        if (!item || !popup.contains(item)) {
            return;
        }
        const id = item.getAttribute("data-id");
        if (!id) {
            return;
        }
        // 用户自己在原生浮层里换了会话，重启恢复就不该再把人拽回上次那个页签。
        this.plugin.markRestored();
        this.store.requestSwitch(id);
        this.plugin.openTab(id, true);
        this.store.markRead(id);
        this.plugin.queueSave(true);
        this.render(false);
        // 原生切换落地后同步一次；即便还没落地，下一轮轮询也会用真实状态校准。
        window.setTimeout(() => {
            if (this.destroyed) {
                return;
            }
            // 这里是「用户点了原生浮层」，不是插件发起的切换，
            // 所以不走 coordinator，但要保证刷新不与正在跑的那一轮打架。
            void this.refresh();
        }, 200);
    }

    /* ---------- 查找器用到的辅助 ---------- */

    visibleSessionIds() {
        return this.computeTabs().map((session) => session.id);
    }

    async flashSession(id) {
        const node = this.nodes.get(id);
        if (!node) {
            return;
        }
        node.classList.add("agent-tabs__item--pending");
        await sleep(600);
        if (node.isConnected && this.store.pendingSwitchId !== id) {
            node.classList.remove("agent-tabs__item--pending");
        }
    }
}
