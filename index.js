/**
 * SiYuan plugin: siyuan-agent-session-tabs
 * 为内置「AI 智能体」面板添加会话页签栏。
 *
 * 设计原则：
 * - 页签栏只显示「已打开」的页签与固定项，不再按「最近 N 个」自动铺开。
 * - 只读调用 kernel 现有智能体会话列表接口，获取标题与运行状态等元数据。
 * - 不写入、不修改、不删除任何会话或笔记；重命名与删除复用内置面板原有交互。
 * - 内部结构探测失败时只降级，不抛错、不阻断原生面板。
 */
const {Plugin, Menu, Dialog, showMessage, fetchPost} = require("siyuan");

const API = "/api/ai/agent";
const STORAGE_NAME = "agent-tabs.json";

const PANEL_SELECTOR = ".sy__agentChat";
const HEADER_SELECTOR = ".block__icons";
const TITLE_SELECTOR = ".agent-chat__title";
const POPUP_SELECTOR = ".agent-session-popup";
const SEARCH_SELECTOR = ".agent-session-popup__search";
const NEW_BTN_SELECTOR = '.block__icon[data-type="new-session"]';
const MENU_BTN_SELECTOR = '.block__icon[data-type="session-menu"]';
const ITEM_SELECTOR = ".b3-list-item";

// 与 plugin.json 的 version 保持一致，诊断信息里用。
const PLUGIN_VERSION = "0.2.2";

const COMPACT_WIDTH = 360;
const MAX_RETRY = 20;
const OBSERVE_THROTTLE = 300;
const REQUEST_TIMEOUT = 12000;
// 分页拉取全部会话：单页条数、最多翻多少页（防止 total 异常时死循环）。
const SESSIONS_PAGE_SIZE = 100;
const SESSIONS_MAX_PAGES = 50;
// 单页拉取失败时的重试次数，避免一轮刷新耗时失控。
const SESSIONS_PAGE_RETRY = 2;
// 连续刷新失败时的退避阶梯（秒）。取 max(pollInterval, 阶梯值)，
// 这样把刷新间隔调到 60 秒时不会被"退避"成更快的 15 秒。
const POLL_BACKOFF_STEPS = [15, 30, 60];
// 程序化切换的兜底超时：原生 switchSession 不 resolve 时不能永久锁死切换。
const SWITCH_TIMEOUT = 8000;

const DEFAULT_SETTINGS = {
    pollInterval: 15,
    hotkeys: true,
    maxTabWidth: 168,
};

const FALLBACK_LABELS = {
    noOpenTabs: "暂无打开的页签",
    untitled: "未命名会话",
    newSession: "新建会话",
    more: "更多操作",
    settings: "页签栏设置",
    pin: "固定到页签栏",
    unpin: "取消固定",
    openInManager: "在会话管理中定位",
    switchFailed: "切换会话失败，请在会话管理中手动选择",
    panelNotOpen: "请先打开智能体面板",
    pollInterval: "状态刷新间隔（秒）",
    maxTabWidth: "页签最大宽度（像素）",
    hotkeys: "启用键盘快捷键",
    close: "关闭页签",
    rename: "重命名",
    remove: "删除会话",
    cancel: "取消",
    confirm: "确定",
    deleteConfirm: "确定要删除这个会话吗？删除后无法恢复，也不会撤销已经执行过的操作。",
    closeLeft: "关闭左侧页签",
    closeRight: "关闭右侧页签",
    closeOthers: "关闭其他标签",
    closeAll: "关闭全部页签",
    closeAllDone: "已关闭全部页签，可从「会话管理」重新打开",
    closedCount: "已关闭 ${count} 个页签",
    pinFailed: "固定状态切换失败，请稍后重试",
    notFound: "未在会话管理中找到该会话",
    hint: "页签栏只显示你打开过的会话。点击「＋」新建，或从「会话管理」打开其他会话。",
    arrowHint: "Ctrl+Alt+←/→ 切换页签，Ctrl+Alt+1~9 跳转，Ctrl+Alt+T 新建会话",
    diagnose: "检查兼容性",
    diagnoseCopy: "复制诊断结果",
    diagnoseCopied: "已复制",
    diagTitle: "Agent Session Tabs 兼容性诊断",
    diagPanel: "页面里的智能体面板",
    diagHeader: "面板顶栏（.block__icons）",
    diagTitleEl: "面板标题（.agent-chat__title）",
    diagMenuBtn: "会话管理按钮",
    diagNewBtn: "新建会话按钮",
    diagPopup: "当前打开的会话浮层",
    diagInstance: "面板实例",
    diagActive: "当前会话判定",
    diagUnsaved: "未保存新会话",
    diagSessions: "lsSessions 接口",
    diagYes: "找到",
    diagNo: "未找到",
    diagNone: "无",
    diagPopupClosed: "未打开（正常）",
    diagPartial: "部分结果",
    diagNoTotal: "接口未给 total",
};

function sleep(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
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

function escapeSelector(value) {
    const text = String(value);
    if (window.CSS && typeof window.CSS.escape === "function") {
        return window.CSS.escape(text);
    }
    return text.replace(/["\\]/g, "\\$&");
}

function post(url, payload, headers) {
    return new Promise((resolve) => {
        if (typeof fetchPost !== "function") {
            resolve(null);
            return;
        }
        let settled = false;
        let timer = 0;
        const finish = (value) => {
            if (settled) {
                return;
            }
            settled = true;
            if (timer) {
                window.clearTimeout(timer);
            }
            resolve(value || null);
        };
        timer = window.setTimeout(() => finish(null), REQUEST_TIMEOUT);
        try {
            fetchPost(url, payload || {}, (response) => finish(response), headers || {});
        } catch (error) {
            console.warn("[agent-tabs] request failed:", url, error);
            finish(null);
        }
    });
}

class AgentTabBar {

    constructor(plugin, panel) {
        this.plugin = plugin;
        this.panel = panel;
        this.el = null;
        this.scroller = null;
        this.toggleLabel = null;
        this.sessions = [];
        this.activeId = "";
        // 最近一次确认过的会话 id。findInstance() 拿不到时用它兜底，
        // 比标题全等匹配可靠得多（同名会话、重命名都不会错）。
        this.lastKnownSessionId = "";
        this.unread = new Set();
        this.refreshing = false;
        this.switching = false;
        // 切换的代际号：超时兜底后旧的那次 await 落地时要能认出自己已经过期。
        this.switchToken = 0;
        // 用户在会话浮层里点了、但原生面板还没确认生效的会话 id。
        // 与 lastKnownSessionId（已确认值）分开存，避免"请求"被当成"事实"。
        this.pendingSwitchId = "";
        this.destroyed = false;
        this.timer = 0;
        // 连续刷新失败的次数，用于轮询退避；成功一次即清零。
        this.failStreak = 0;
        this.instance = null;
        this.renderedKey = "";
        this.lastScrolledActive = "";
        this.dragId = "";
        this.suppressClick = false;
        this.resizeObserver = null;
        this.resizeTimer = 0;
        // 上一次已经 warn 过的原因，避免 20 次重试刷屏。
        this.warned = new Set();
        // 最近一轮 lsSessions 的结果，给「检查兼容性」用。
        this.lastFetch = {code: null, total: 0, pages: 0, complete: false, hasTotal: false, status: "", at: 0};

        this.onClick = this.onClick.bind(this);
        this.onContextMenu = this.onContextMenu.bind(this);
        this.onWheel = this.onWheel.bind(this);
        this.onDockScroll = this.onDockScroll.bind(this);
        this.onDragStart = this.onDragStart.bind(this);
        this.onDragOver = this.onDragOver.bind(this);
        this.onDrop = this.onDrop.bind(this);
        this.onDragEnd = this.onDragEnd.bind(this);
        this.onDocumentClick = this.onDocumentClick.bind(this);
    }

    get L() {
        return this.plugin.L;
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
            this.warnOnce("mount-header", "面板里找不到顶栏 " + HEADER_SELECTOR +
                "，无法插入页签栏。面板 class =", this.panel.className);
            return false;
        }
        this.clearWarn("mount-header");
        if (!this.el) {
            this.createElement();
        }
        if (this.el.previousElementSibling !== header) {
            header.after(this.el);
        }
        this.updateActions();
        this.render(true);
        this.startPolling();
        void this.refresh();
        return true;
    }

    createElement() {
        const el = document.createElement("div");
        el.className = "agent-tabs";
        el.setAttribute("data-agent-tabs", "1");
        el.innerHTML = '<div class="agent-tabs__toggle" data-action="toggle" role="button" tabindex="0">' +
            '<svg class="agent-tabs__toggle-icon"><use xlink:href="#iconMenu"></use></svg>' +
            '<span class="agent-tabs__toggle-label"></span>' +
            '<svg class="agent-tabs__toggle-icon"><use xlink:href="#iconDown"></use></svg>' +
            "</div>" +
            '<div class="agent-tabs__scroll" role="tablist" aria-orientation="horizontal"></div>' +
            '<div class="agent-tabs__actions">' +
            '<span class="agent-tabs__btn" data-action="new" role="button" tabindex="0"></span>' +
            '<span class="agent-tabs__btn" data-action="more" role="button" tabindex="0"></span>' +
            "</div>";

        this.el = el;
        this.scroller = el.querySelector(".agent-tabs__scroll");
        this.toggleLabel = el.querySelector(".agent-tabs__toggle-label");

        el.addEventListener("click", this.onClick);
        el.addEventListener("contextmenu", this.onContextMenu);
        el.addEventListener("wheel", this.onWheel, {passive: false});
        el.addEventListener("dragstart", this.onDragStart);
        el.addEventListener("dragover", this.onDragOver);
        el.addEventListener("drop", this.onDrop);
        el.addEventListener("dragend", this.onDragEnd);
        this.scroller.addEventListener("scroll", this.onDockScroll, {passive: true});
        // 会话管理浮层挂在 body 上，不在本组件内，只能在 document 上监听。
        document.addEventListener("click", this.onDocumentClick, true);

        if (typeof ResizeObserver === "function") {
            this.resizeObserver = new ResizeObserver(() => {
                if (this.destroyed || !this.el) {
                    return;
                }
                window.clearTimeout(this.resizeTimer);
                this.resizeTimer = window.setTimeout(() => {
                    if (!this.destroyed) {
                        this.render(true);
                    }
                }, 150);
            });
            this.resizeObserver.observe(this.panel);
        }
    }

    destroy() {
        this.destroyed = true;
        this.stopPolling();
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
        window.clearTimeout(this.resizeTimer);
        if (this.scroller) {
            this.scroller.removeEventListener("scroll", this.onDockScroll);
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
        this.el = null;
        this.scroller = null;
        this.sessions = [];
        document.removeEventListener("click", this.onDocumentClick, true);
    }

    /* ---------- 轮询 ---------- */

    startPolling() {
        this.stopPolling();
        const seconds = this.pollSeconds();
        this.timer = window.setInterval(() => {
            if (this.destroyed || document.visibilityState !== "visible") {
                return;
            }
            if (!this.panel || !this.panel.isConnected || this.panel.clientWidth === 0) {
                return;
            }
            void this.refresh();
        }, seconds * 1000);
    }

    /**
     * 当前轮询间隔（秒）。基础值是用户设置；连续失败时按 15/30/60 阶梯退避，
     * 但不会低于用户设定的间隔——间隔设成 60 秒时，"退避"成 15 秒反而是加速。
     */
    pollSeconds() {
        const base = clamp(Number(this.plugin.settings.pollInterval) || 15, 5, 60);
        if (!this.failStreak) {
            return base;
        }
        const step = POLL_BACKOFF_STEPS[Math.min(this.failStreak, POLL_BACKOFF_STEPS.length) - 1];
        return Math.max(base, step);
    }

    /**
     * 记录一轮刷新的成败，必要时按新的间隔重排定时器。
     * 只有间隔真的变化了才重建定时器，避免每轮都重置计时导致永远不触发。
     */
    noteFetchResult(ok) {
        const before = this.pollSeconds();
        this.failStreak = ok ? 0 : this.failStreak + 1;
        if (this.pollSeconds() !== before && this.timer) {
            this.startPolling();
        }
    }

    stopPolling() {
        if (this.timer) {
            window.clearInterval(this.timer);
            this.timer = 0;
        }
    }

    async refresh() {
        if (this.refreshing || this.destroyed) {
            return;
        }
        this.refreshing = true;
        try {
            const result = await this.fetchAllSessions();
            if (this.destroyed) {
                return;
            }
            // 三种结局分开记：完整、部分、接口失败。
            // 只有「完整」可以参与过期页签清理，另外两种都只能增量合并。
            // 注意「接口失败」要按拿到多少数据来分：code 报错但第一页已经成功时，
            // 这是一份可用的部分结果，不该整轮丢弃。
            let status = "complete";
            if (!result.complete) {
                status = (result.sessions.length === 0 && result.code !== 0) ? "error" : "partial";
            }
            this.lastFetch = {
                code: result.code,
                total: result.total,
                pages: result.pages,
                complete: result.complete,
                status,
                hasTotal: !!result.hasTotal,
                at: Date.now(),
            };
            this.noteFetchResult(status === "complete");
            if (result.code !== 0) {
                this.warnOnce("lsSessions-code-" + result.code,
                    "lsSessions 返回异常，code =", result.code, "msg =", result.msg || "",
                    "；已拿到的", result.sessions.length, "条仍会合并进页签栏");
            } else {
                this.clearWarn("lsSessions-code-" + result.code);
            }
            if (status === "partial") {
                this.warnOnce("lsSessions-partial-" + result.pages,
                    "会话列表只拉到", result.sessions.length, "/", result.total,
                    "条（", result.pages, "页），页签可能不完整");
            } else if (status === "complete") {
                this.clearWarn("lsSessions-partial-" + result.pages);
            }
            // 接口整轮失败且一条都没拿到时没什么可合并的，保持现有页签不动。
            if (status === "error" && result.sessions.length === 0) {
                return;
            }
            this.applySessions(result.sessions, result.total, status === "complete");
            this.plugin.markInitialized();
            const changed = this.resolveActive();
            this.render(changed);
        } finally {
            this.refreshing = false;
        }
    }

    /**
     * 分页拉取全部会话。
     * lsSessions 是标准分页接口，只拉第一页会让第 101 个之后的会话从页签栏里静默消失，
     * 所以这里循环翻页直到凑满 total。单页失败会重试，仍失败则带着已拿到的部分返回。
     *
     * 返回值里的三个标记决定调用方能不能清理页签：
     * - hasTotal：接口到底有没有给出 total，没给就不能拿数量去比
     * - endedNaturally：是"翻到底了"正常结束，而不是撞上页数上限
     * - stoppedEarly：因为失败或销毁中断，拿到的只是一部分
     */
    async fetchAllSessions() {
        const collected = new Map();
        let total = 0;
        let hasTotal = false;
        let pages = 0;
        let code = 0;
        let msg = "";
        let endedNaturally = false;
        let stoppedEarly = false;
        for (let page = 1; page <= SESSIONS_MAX_PAGES; page++) {
            if (this.destroyed) {
                stoppedEarly = true;
                break;
            }
            let response = null;
            for (let attempt = 0; attempt <= SESSIONS_PAGE_RETRY; attempt++) {
                if (this.destroyed) {
                    stoppedEarly = true;
                    break;
                }
                response = await post(API + "/lsSessions", {
                    page,
                    pageSize: SESSIONS_PAGE_SIZE,
                    keyword: "",
                });
                // 请求在飞的时候面板可能已经被销毁，这时不必再重试，直接收摊。
                if (this.destroyed) {
                    stoppedEarly = true;
                    break;
                }
                if (response && response.code === 0 && response.data) {
                    break;
                }
                if (attempt < SESSIONS_PAGE_RETRY) {
                    await sleep(120 * (attempt + 1));
                    if (this.destroyed) {
                        stoppedEarly = true;
                        break;
                    }
                }
            }
            if (stoppedEarly) {
                break;
            }
            if (!response || response.code !== 0 || !response.data) {
                code = response && typeof response.code === "number" ? response.code : -1;
                msg = (response && response.msg) || "";
                stoppedEarly = true;
                break;
            }
            pages = page;
            const list = Array.isArray(response.data.sessions) ? response.data.sessions : [];
            // total 是 0 也要认，那代表"会话被删光了"，是有效信息，不是"没给"。
            const reported = Number(response.data.total);
            if (Number.isFinite(reported) && reported >= 0) {
                total = reported;
                hasTotal = true;
            }
            let added = 0;
            for (const session of list) {
                const id = String((session && session.id) || "");
                if (id && !collected.has(id)) {
                    collected.set(id, session);
                    added++;
                }
            }
            // total 未知、本页为空、或本页没有带来新条目，都说明已经到底。
            if (!list.length || !added || (hasTotal && collected.size >= total)) {
                endedNaturally = true;
                break;
            }
        }
        const sessions = Array.from(collected.values());
        // 有 total 就按数量比；没有 total 时必须确认是自然到底，
        // 撞上页数上限或中途失败都只能算部分结果。
        const complete = hasTotal ? sessions.length >= total : endedNaturally;
        return {
            sessions,
            total: hasTotal ? total : sessions.length,
            pages,
            complete,
            hasTotal,
            endedNaturally,
            stoppedEarly,
            code,
            msg,
        };
    }

    applySessions(list, total, complete) {
        const previous = new Map(this.sessions.map((item) => [item.id, item]));
        for (const session of list) {
            const old = previous.get(session.id);
            if (!old || !old.agentRunning) {
                continue;
            }
            if (!session.agentRunning && session.id !== this.activeId) {
                this.unread.add(session.id);
            }
        }
        this.sessions = list.map((session) => ({
            id: String(session.id || ""),
            title: String(session.title || ""),
            updatedAt: Number(session.updatedAt) || 0,
            createdAt: Number(session.createdAt) || 0,
            pinnedAt: Number(session.pinnedAt) || 0,
            agentRunning: !!session.agentRunning,
        })).filter((session) => session.id);
        // 部分结果只能增量合并：本地已有、这一轮没拿到的会话必须留着，
        // 否则第二页拉失败会让第 101 个之后的页签整体消失，正是这次要修的毛病。
        if (!complete) {
            const seen = new Set(this.sessions.map((session) => session.id));
            for (const previousSession of previous.values()) {
                if (!seen.has(previousSession.id)) {
                    this.sessions.push(previousSession);
                }
            }
        }
        for (const session of this.sessions) {
            if (session.agentRunning) {
                this.unread.delete(session.id);
            }
        }
        // 只有确认拿到了全部会话，才丢弃已不存在的记录，否则分页结果会误删页签。
        if (!complete) {
            return;
        }
        const known = new Set(this.sessions.map((session) => session.id));
        const pins = this.plugin.state.pins.filter((id) => known.has(id));
        const openTabs = this.plugin.state.openTabs.filter((id) => known.has(id));
        let changed = false;
        if (pins.length !== this.plugin.state.pins.length) {
            this.plugin.state.pins = pins;
            changed = true;
        }
        if (openTabs.length !== this.plugin.state.openTabs.length) {
            this.plugin.state.openTabs = openTabs;
            changed = true;
        }
        if (changed) {
            this.plugin.queueSave();
        }
    }

    /**
     * 同一类失败只 warn 一次，避免轮询与 20 次 mount 重试把控制台刷满。
     * 恢复正常时用 clearWarn() 清掉记录，这样下次再坏还会重新报。
     */
    warnOnce(reason, ...args) {
        if (this.warned.has(reason)) {
            return;
        }
        this.warned.add(reason);
        console.warn("[agent-tabs]", ...args);
    }

    clearWarn(reason) {
        if (reason) {
            this.warned.delete(reason);
        } else {
            this.warned.clear();
        }
    }

    /* ---------- 当前会话推断 ---------- */

    findInstance() {
        if (this.instance && this.instance.panelElement === this.panel) {
            return this.instance;
        }
        this.instance = null;
        const layout = window.siyuan && window.siyuan.layout;
        if (!layout || typeof layout !== "object") {
            this.warnOnce("instance-layout", "window.siyuan.layout 不可用，无法读取当前会话 id");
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
                if (candidate && candidate.panelElement === this.panel) {
                    this.instance = candidate;
                    this.clearWarn("instance-miss");
                    this.clearWarn("instance-layout");
                    return candidate;
                }
            }
        }
        this.warnOnce("instance-miss", "在左侧/右侧/底部停靠栏里都没有找到当前智能体面板实例，" +
            "当前会话只能靠兜底逻辑判断");
        return null;
    }

    /**
     * 从已打开的原生会话浮层里读会话 id。
     * 只读已经存在的浮层，绝不主动打开——轮询每 15 秒一次，主动打开会闪菜单、抢焦点。
     * 优先 .b3-menu__checked（highlightCurrent 按 data-id 精确插入的勾选图标），
     * 不认 b3-list-item--focus：浮层首屏为空或当前会话不在前 30 条时，原生会把第一项强制标成 focus。
     */
    readPopupActiveId() {
        const popup = document.querySelector(POPUP_SELECTOR);
        if (!popup) {
            return "";
        }
        const checked = popup.querySelector(".b3-menu__checked");
        if (checked) {
            const item = checked.closest(ITEM_SELECTOR + "[data-id]");
            const id = item && item.getAttribute("data-id");
            if (id) {
                return id;
            }
        }
        return "";
    }

    /**
     * 当前会话推断，按可靠性从高到低：
     * 1. 面板实例的 sessionId，但必须真实存在于会话列表里——
     *    面板刚初始化时原生会给一个还没保存的临时 sessionId，直接采信会让所有页签都不高亮；
     * 2. 已打开的原生浮层里的勾选项（用户刚刚的选择，比历史值新鲜）；
     * 3. 插件自己记下的最近一次确认值（切换页签、原生浮层点选、新建会话时写入）；
     * 4. 用户在浮层里点过、原生还没确认生效的请求值；
     * 5. 标题全等匹配，只在前面全部失效时兜底。
     */
    resolveActive() {
        const next = this.detectActiveId();
        if (!next) {
            return false;
        }
        this.lastKnownSessionId = next;
        // 请求值一旦被采纳就升级成事实，不留在 pending 里继续影响后面的判断。
        if (this.pendingSwitchId === next) {
            this.pendingSwitchId = "";
        }
        if (next === this.activeId) {
            return false;
        }
        this.activeId = next;
        // 切到某个会话本身就是「打开」它。
        this.unread.delete(next);
        this.plugin.openTab(next);
        return true;
    }

    detectActiveId() {
        const known = new Set(this.sessions.map((session) => session.id));
        const instance = this.findInstance();
        const instanceId = instance && typeof instance.sessionId === "string" ? instance.sessionId : "";
        if (instanceId && known.has(instanceId)) {
            this.clearWarn("instance-unsaved");
            this.lastKnownSessionId = instanceId;
            return instanceId;
        }
        if (instanceId) {
            this.warnOnce("instance-unsaved",
                "面板实例的 sessionId 不在会话列表里（未保存的新会话？），暂时改用兜底判断：", instanceId);
        } else {
            this.clearWarn("instance-unsaved");
        }
        // 浮层里的勾选是眼下最直接的证据，必须排在「上次确认值」之前，
        // 否则用户刚选的新会话会被旧值盖住，表现为"点了没反应"。
        const popupId = this.readPopupActiveId();
        if (popupId && known.has(popupId)) {
            this.lastKnownSessionId = popupId;
            return popupId;
        }
        if (this.lastKnownSessionId && known.has(this.lastKnownSessionId)) {
            return this.lastKnownSessionId;
        }
        // 用户在浮层里点过、但原生还没读出新 id 的这段时间，以这次请求为准。
        // 它只是「请求」，所以放在已确认值之后、标题兜底之前。
        if (this.pendingSwitchId && known.has(this.pendingSwitchId)) {
            return this.pendingSwitchId;
        }
        const titleEl = this.panel.querySelector(TITLE_SELECTOR);
        const title = titleEl && titleEl.textContent ? titleEl.textContent.trim() : "";
        if (!title) {
            this.warnOnce("active-title", "面板标题 " + TITLE_SELECTOR + " 读不到文本，无法兜底判断当前会话");
            return "";
        }
        this.clearWarn("active-title");
        const matches = this.sessions.filter((session) => session.title === title);
        if (matches.length === 1) {
            return matches[0].id;
        }
        if (matches.length > 1) {
            this.warnOnce("active-title-dup", "有 " + matches.length +
                " 个会话同名「" + title + "」，标题兜底无法判断，改用会话管理里的选择");
        }
        return "";
    }

    /* ---------- 页签集合 ---------- */

    /**
     * 固定有两种来源：插件自己的固定列表，与原生会话的置顶标记。
     * 渲染必须同时考虑，否则手动固定的页签既没有图钉也没有强调样式。
     */
    isPinnedTab(session) {
        return this.plugin.isPinned(session.id) || session.pinnedAt > 0;
    }

    /**
     * 页签栏的数据来源：已打开的页签（保持顺序）。
     * 固定信息只用于显示图钉与样式，不再单独把页签加回来，
     * 否则固定的页签将无法关闭。
     */
    computeTabs() {
        const byId = new Map(this.sessions.map((session) => [session.id, session]));
        const result = [];
        for (const id of this.plugin.state.openTabs) {
            const session = byId.get(id);
            if (session) {
                result.push(session);
            }
        }
        return result;
    }

    /* ---------- 渲染 ---------- */

    updateActions() {
        if (!this.el) {
            return;
        }
        const L = this.L;
        const newBtn = this.el.querySelector('[data-action="new"]');
        const moreBtn = this.el.querySelector('[data-action="more"]');
        if (newBtn) {
            newBtn.setAttribute("aria-label", L.newSession);
            newBtn.title = L.newSession;
            newBtn.innerHTML = '<svg><use xlink:href="#iconAdd"></use></svg>';
        }
        if (moreBtn) {
            moreBtn.setAttribute("aria-label", L.more);
            moreBtn.title = L.more;
            moreBtn.innerHTML = '<svg><use xlink:href="#iconMore"></use></svg>';
        }
    }

    render(force) {
        if (!this.el || !this.scroller) {
            return;
        }
        const L = this.L;
        const width = this.panel.clientWidth || 0;
        const compact = width > 0 && width < COMPACT_WIDTH;
        const maxWidth = clamp(Number(this.plugin.settings.maxTabWidth) || 168, 96, 260);
        const tabs = this.computeTabs();

        const key = tabs.map((session) => [
            session.id,
            session.title,
            session.agentRunning ? 1 : 0,
            this.isPinnedTab(session) ? 1 : 0,
            this.activeId === session.id ? 1 : 0,
            this.unread.has(session.id) ? 1 : 0,
        ].join("\u0001")).join("\u0002") + "@" + compact + "@" + maxWidth;

        this.el.classList.toggle("agent-tabs--compact", compact);
        if (!force && key === this.renderedKey) {
            this.updateToggleLabel(tabs);
            return;
        }
        this.renderedKey = key;

        const scrollLeft = this.scroller.scrollLeft || 0;

        if (tabs.length === 0) {
            this.scroller.innerHTML = '<div class="agent-tabs__empty">' + escapeHtml(L.noOpenTabs) + "</div>";
            this.updateToggleLabel(tabs);
            this.updateScrollState();
            return;
        }

        let html = "";
        for (const session of tabs) {
            const active = session.id === this.activeId;
            const running = session.agentRunning;
            const done = !running && this.unread.has(session.id);
            let dotClass = "agent-tabs__dot";
            if (running) {
                dotClass += " agent-tabs__dot--running";
            } else if (done) {
                dotClass += " agent-tabs__dot--done";
            }
            const pinned = this.isPinnedTab(session);
            const pin = pinned ? '<svg class="agent-tabs__pin"><use xlink:href="#iconPin"></use></svg>' : "";
            const title = session.title || L.untitled;
            html += '<div class="agent-tabs__item' + (active ? " agent-tabs__item--active" : "") +
                (pinned ? " agent-tabs__item--pinned" : "") +
                '" role="tab" draggable="true" data-id="' + escapeHtml(session.id) +
                '" aria-selected="' + (active ? "true" : "false") +
                '" title="' + escapeHtml(title) +
                '" style="max-width:' + maxWidth + 'px">' +
                '<span class="' + dotClass + '"></span>' + pin +
                '<span class="agent-tabs__label">' + escapeHtml(title) + "</span>" +
                '<span class="agent-tabs__close" role="button" aria-label="' + escapeHtml(L.close) + '">' +
                '<svg><use xlink:href="#iconClose"></use></svg></span>' +
                "</div>";
        }
        this.scroller.innerHTML = html;
        this.scroller.scrollLeft = scrollLeft;
        this.updateToggleLabel(tabs);
        this.updateScrollState();

        if (this.activeId && this.activeId !== this.lastScrolledActive) {
            this.lastScrolledActive = this.activeId;
            const activeEl = this.scroller.querySelector(".agent-tabs__item--active");
            if (activeEl && typeof activeEl.scrollIntoView === "function") {
                activeEl.scrollIntoView({block: "nearest", inline: "nearest"});
            }
        }
    }

    updateToggleLabel(tabs) {
        if (!this.toggleLabel) {
            return;
        }
        const L = this.L;
        const active = tabs.find((session) => session.id === this.activeId);
        const text = active ? (active.title || L.untitled) : (tabs.length > 0 ?
            (tabs[0].title || L.untitled) : L.noOpenTabs);
        this.toggleLabel.textContent = text;
        this.toggleLabel.setAttribute("title", text);
    }

    updateScrollState() {
        if (!this.scroller) {
            return;
        }
        const max = this.scroller.scrollWidth - this.scroller.clientWidth;
        this.scroller.classList.toggle("agent-tabs__scroll--left", this.scroller.scrollLeft > 1);
        this.scroller.classList.toggle("agent-tabs__scroll--right", max > 1 && this.scroller.scrollLeft < max - 1);
    }

    onDockScroll() {
        this.updateScrollState();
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
        if (actionEl) {
            event.preventDefault();
            event.stopPropagation();
            const action = actionEl.getAttribute("data-action");
            if (action === "new") {
                this.createSession();
            } else if (action === "more") {
                this.openMoreMenu(actionEl);
            } else if (action === "toggle") {
                this.openCompactMenu(actionEl);
            }
            return;
        }
        const closeEl = target.closest(".agent-tabs__close");
        const itemEl = target.closest(".agent-tabs__item");
        if (closeEl && itemEl) {
            event.preventDefault();
            event.stopPropagation();
            this.closeTab(itemEl.getAttribute("data-id"));
            return;
        }
        if (itemEl) {
            event.preventDefault();
            event.stopPropagation();
            const id = itemEl.getAttribute("data-id");
            if (id) {
                void this.switchTo(id);
            }
        }
    }

    onContextMenu(event) {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }
        const itemEl = target.closest(".agent-tabs__item");
        if (!itemEl) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        this.openTabMenu(itemEl.getAttribute("data-id"), event);
    }

    onWheel(event) {
        const scroller = this.scroller;
        if (!scroller || scroller.scrollWidth <= scroller.clientWidth + 1) {
            return;
        }
        if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) {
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
        this.render(true);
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
        this.el.querySelectorAll(".agent-tabs__item--dragging, .agent-tabs__item--drop").forEach((el) => {
            el.classList.remove("agent-tabs__item--dragging", "agent-tabs__item--drop");
        });
    }

    /* ---------- 切换 ---------- */

    async switchTo(id) {
        if (!id || this.switching) {
            return;
        }
        if (!this.panel || !this.panel.isConnected) {
            showMessage(this.L.panelNotOpen, 4000, "error");
            return;
        }
        this.switching = true;
        const token = ++this.switchToken;
        try {
            const instance = this.findInstance();
            if (instance && typeof instance.switchSession === "function") {
                try {
                    // 原生的 switchSession 是异步的，某些状态下既不 resolve 也不 reject。
                    // 不给兜底的话 switching 会永远卡住，之后再点页签都没反应。
                    const settled = await Promise.race([
                        Promise.resolve().then(() => instance.switchSession(id)).then(() => true),
                        sleep(SWITCH_TIMEOUT).then(() => false),
                    ]);
                    if (token !== this.switchToken) {
                        return;
                    }
                    if (settled) {
                        if (instance.sessionId === id) {
                            this.setActive(id);
                            return;
                        }
                    } else {
                        this.warnOnce("switch-timeout",
                            "原生 switchSession 超过 " + SWITCH_TIMEOUT + "ms 没有返回，改用点击兜底");
                    }
                } catch (error) {
                    console.warn("[agent-tabs] instance switch failed, falling back:", error);
                }
            }
            if (token !== this.switchToken) {
                return;
            }
            const ok = await this.switchByClick(id);
            if (token !== this.switchToken) {
                return;
            }
            if (ok) {
                this.setActive(id);
                return;
            }
            showMessage(this.L.switchFailed, 5000, "error");
            this.openManager(id);
        } finally {
            // 只有最后一次切换才有资格解锁，避免过期的旧调用提前把锁放掉。
            if (token === this.switchToken) {
                this.switching = false;
            }
        }
    }

    /**
     * 通过原生会话浮层点击切换。
     * 浮层如果是本方法点开的，用完要还原到打开前的样子：
     * 用户本来没开就再点一次菜单按钮关掉，本来开着就只把 visibility 还原。
     * 之前只清 visibility，会留下一层永远可见的残留浮层。
     */
    async switchByClick(id) {
        const button = this.panel.querySelector(MENU_BTN_SELECTOR);
        if (!button) {
            this.warnOnce("menu-btn-miss", "面板里找不到会话管理按钮 " + MENU_BTN_SELECTOR +
                "，无法用点击的方式切换会话");
            return false;
        }
        let popup = document.querySelector(POPUP_SELECTOR);
        const created = !popup;
        if (!popup) {
            button.click();
            popup = await this.waitForPopup(2000);
            if (!popup) {
                return false;
            }
        }
        try {
            const item = await this.waitForItem(popup, id, 2500);
            if (!item) {
                return false;
            }
            item.click();
            return true;
        } finally {
            if (popup && popup.isConnected) {
                if (created) {
                    // 再点一次同一个按钮把浮层收起来；点不掉就退回只还原可见性。
                    button.click();
                    if (popup.isConnected && popup.style.visibility === "hidden") {
                        popup.style.visibility = "";
                    }
                } else if (popup.style.visibility === "hidden") {
                    popup.style.visibility = "";
                }
            }
        }
    }

    async waitForPopup(timeout, hide = true) {
        const start = Date.now();
        while (Date.now() - start < timeout) {
            const popup = document.querySelector(POPUP_SELECTOR);
            if (popup) {
                if (hide) {
                    popup.style.visibility = "hidden";
                }
                return popup;
            }
            await sleep(40);
        }
        this.warnOnce("popup-timeout", "点了会话菜单按钮后 " + timeout + "ms 内没有出现会话浮层 " +
            POPUP_SELECTOR + "，切换功能会退回会话管理列表");
        return null;
    }

    async waitForItem(popup, id, timeout) {
        const selector = ITEM_SELECTOR + '[data-id="' + escapeSelector(id) + '"]';
        const start = Date.now();
        while (Date.now() - start < timeout) {
            const item = popup.querySelector(selector);
            if (item) {
                return item;
            }
            await sleep(60);
        }
        const session = this.sessions.find((entry) => entry.id === id);
        const input = popup.querySelector(SEARCH_SELECTOR);
        if (!input || !session || !session.title) {
            this.warnOnce("item-miss-" + id, "会话浮层里找不到 " + id +
                "（" + (session ? "有标题，但搜索框不存在" : "会话列表里没有这条记录") + "）");
            return null;
        }
        input.value = session.title;
        input.dispatchEvent(new Event("input", {bubbles: true}));
        await sleep(500);
        const found = popup.querySelector(selector);
        if (!found) {
            this.warnOnce("item-still-miss-" + id, "按标题「" + session.title +
                "」搜索后仍然找不到该会话，可能已被删除");
        }
        return found;
    }

    setActive(id) {
        this.activeId = id;
        this.lastKnownSessionId = id;
        // 走完一条切换路径（实例切换或点击命中）就说明这次请求已经兑现。
        this.pendingSwitchId = "";
        this.unread.delete(id);
        // 主动切到这个会话，就视为打开它的页签。
        this.plugin.openTab(id);
        this.render(true);
    }

    createSession() {
        if (!this.panel || !this.panel.isConnected) {
            showMessage(this.L.panelNotOpen, 4000, "error");
            return;
        }
        const button = this.panel.querySelector(NEW_BTN_SELECTOR);
        if (!button) {
            showMessage(this.L.panelNotOpen, 4000, "error");
            return;
        }
        button.click();
        this.activeId = "";
        // 新会话的 id 是原生临时生成的，刷新拿到真实列表前不能拿它判断高亮。
        this.lastKnownSessionId = "";
        this.pendingSwitchId = "";
        this.unread.clear();
        window.setTimeout(() => {
            if (!this.destroyed) {
                this.render(true);
                void this.refresh();
            }
        }, 300);
    }

    /**
     * 关闭单个页签。任何页签都能关闭，包括当前正在查看的会话；
     * 关闭后原生面板内容不变，可从「会话管理」重新打开。
     */
    closeTab(id) {
        if (!id) {
            return;
        }
        this.plugin.closeTab(id);
        this.unread.delete(id);
        this.render(true);
    }

    /**
     * 用户从会话管理里点开某个会话，是明确的「打开」动作：
     * 解除抑制并把页签加回来，否则关掉后再打开将永远不显示。
     */
    onDocumentClick(event) {
        // 程序化切换（switchByClick）不应被当作「用户主动打开」。
        if (this.switching || this.destroyed) {
            return;
        }
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }
        const popup = target.closest(POPUP_SELECTOR);
        if (!popup) {
            return;
        }
        // 重命名、更多、删除等操作按钮不算「打开会话」，否则会误加页签。
        if (target.closest(".b3-list-item__action") || target.closest(".agent-session-more")) {
            return;
        }
        const item = target.closest(ITEM_SELECTOR + "[data-id]");
        if (!item || !popup.contains(item)) {
            return;
        }
        const id = item.getAttribute("data-id");
        if (!id) {
            return;
        }
        // 只补页签，不改 activeId：原生切换是异步的，抢跑会让下一轮轮询把旧会话又加回来。
        // 这是用户"请求"切到某会话，不等于原生已确认生效，
        // 所以记在 pendingSwitchId 里，让 detectActiveId 优先参考它，但确认前不覆盖
        // lastKnownSessionId（那是已确认的事实）。
        this.pendingSwitchId = id;
        this.plugin.openTab(id);
        this.unread.delete(id);
        this.render(true);
        // 等原生切换落地后再刷新一次，让高亮与运行状态立即跟上，不用等下一轮轮询。
        window.setTimeout(() => {
            if (!this.destroyed) {
                void this.refresh();
            }
        }, 200);
    }

    /**
     * 按位置批量关闭：left 左侧、right 右侧、others 其余、all 全部。
     * 任何页签都可以关闭，包括当前正在查看的会话。
     */
    closeSiblings(id, mode) {
        const tabs = this.computeTabs();
        if (tabs.length === 0) {
            return;
        }
        const index = tabs.findIndex((session) => session.id === id);
        if (mode !== "all" && index < 0) {
            return;
        }
        const targets = [];
        for (let i = 0; i < tabs.length; i++) {
            if (mode !== "all" && i === index) {
                continue;
            }
            if (mode === "left" && i > index) {
                continue;
            }
            if (mode === "right" && i < index) {
                continue;
            }
            targets.push(tabs[i].id);
        }
        let count = 0;
        for (const target of targets) {
            if (!target || !this.plugin.isOpen(target)) {
                continue;
            }
            this.plugin.closeTab(target);
            this.unread.delete(target);
            count++;
        }
        // 批量关闭也可能关掉当前正在查看的会话；这里不需要额外处理，
        // 因为 resolveActive 只会在会话真正切换时才补页签。
        this.render(true);
        if (count === 0) {
            return;
        }
        if (mode === "all" && this.computeTabs().length === 0) {
            showMessage(this.L.closeAllDone, 4000);
            return;
        }
        showMessage(this.L.closedCount.replace("${count}", String(count)), 3000);
    }

    step(delta) {
        const tabs = this.computeTabs();
        if (tabs.length === 0) {
            return;
        }
        let index = tabs.findIndex((session) => session.id === this.activeId);
        if (index < 0) {
            index = delta > 0 ? -1 : 0;
        }
        const next = ((index + delta) % tabs.length + tabs.length) % tabs.length;
        void this.switchTo(tabs[next].id);
    }

    jump(index) {
        const tabs = this.computeTabs();
        if (index < 0 || index >= tabs.length) {
            return;
        }
        void this.switchTo(tabs[index].id);
    }

    /* ---------- 菜单 ---------- */

    /**
     * 窄屏折叠态：用下拉菜单代替横向页签，保持同样的切换能力。
     */
    openCompactMenu(anchor) {
        const L = this.L;
        const tabs = this.computeTabs();
        if (tabs.length === 0) {
            showMessage(L.noOpenTabs, 3000);
            return;
        }
        const menu = new Menu("agent-tabs-compact");
        for (const session of tabs) {
            const title = session.title || L.untitled;
            const prefix = session.agentRunning ? "● " : (this.unread.has(session.id) ? "✓ " : "");
            menu.addItem({
                // 折叠态没有竖条，用图钉图标标出固定页签。
                icon: this.isPinnedTab(session) ? "iconPin" : undefined,
                label: escapeHtml(prefix + title),
                current: session.id === this.activeId,
                click: () => void this.switchTo(session.id),
            });
        }
        menu.addSeparator();
        menu.addItem({
            icon: "iconAdd",
            label: L.newSession,
            click: () => this.createSession(),
        });
        menu.addItem({
            icon: "iconFolderClock",
            label: L.openInManager,
            click: () => this.openManager(this.activeId),
        });
        menu.addItem({
            icon: "iconSettings",
            label: L.settings,
            click: () => this.plugin.openSettings(),
        });
        const rect = anchor.getBoundingClientRect();
        menu.open({x: rect.left, y: rect.bottom});
    }

    openMoreMenu(anchor) {
        const L = this.L;
        const menu = new Menu("agent-tabs-more");
        menu.addItem({
            icon: "iconFolderClock",
            label: L.openInManager,
            click: () => this.openManager(this.activeId),
        });
        menu.addItem({
            icon: "iconSettings",
            label: L.settings,
            click: () => this.plugin.openSettings(),
        });
        const rect = anchor.getBoundingClientRect();
        menu.open({x: rect.left, y: rect.bottom});
    }

    openTabMenu(id, event) {
        if (!id) {
            return;
        }
        const L = this.L;
        const tabs = this.computeTabs();
        const session = tabs.find((item) => item.id === id) || this.sessions.find((item) => item.id === id);
        const pinned = !!session && this.isPinnedTab(session);
        const index = tabs.findIndex((item) => item.id === id);
        // 任何页签都可以关闭，包括当前会话，因此这里不再排除 activeId。
        const hasLeft = index > 0;
        const hasRight = index >= 0 && index < tabs.length - 1;
        const hasOthers = index >= 0 && tabs.length > 1;
        const hasAll = tabs.length > 0;

        const menu = new Menu("agent-tabs-item");
        menu.addItem({
            icon: pinned ? "iconUnpin" : "iconPin",
            label: pinned ? L.unpin : L.pin,
            click: () => void this.togglePin(id),
        });
        menu.addItem({
            icon: "iconEdit",
            label: L.rename,
            click: () => void this.nativeAction(id, "rename"),
        });
        menu.addSeparator();
        menu.addItem({
            icon: "iconClose",
            label: L.closeLeft,
            disabled: !hasLeft,
            click: () => this.closeSiblings(id, "left"),
        });
        menu.addItem({
            icon: "iconClose",
            label: L.closeRight,
            disabled: !hasRight,
            click: () => this.closeSiblings(id, "right"),
        });
        menu.addItem({
            icon: "iconClose",
            label: L.closeOthers,
            disabled: !hasOthers,
            click: () => this.closeSiblings(id, "others"),
        });
        menu.addItem({
            icon: "iconClose",
            label: L.closeAll,
            disabled: !hasAll,
            click: () => this.closeSiblings(id, "all"),
        });
        menu.addItem({
            icon: "iconClose",
            label: L.close,
            click: () => this.closeTab(id),
        });
        menu.addSeparator();
        menu.addItem({
            icon: "iconFolderClock",
            label: L.openInManager,
            click: () => this.openManager(id),
        });
        menu.addItem({
            icon: "iconTrashcan",
            label: L.remove,
            click: () => this.confirmDelete(id),
        });
        menu.open({x: event.clientX, y: event.clientY});
    }

    /* ---------- 固定状态切换 ---------- */

    /**
     * 固定与取消固定。取消时若该会话在原生会话管理中被置顶，也一并取消，
     * 否则页签会因原生置顶而继续显示为固定，用户会以为操作无效。
     */
    async togglePin(id) {
        if (!id) {
            return;
        }
        const session = this.sessions.find((item) => item.id === id);
        const nativePinned = !!(session && session.pinnedAt > 0);
        if (this.plugin.isPinned(id) || nativePinned) {
            this.plugin.removePin(id);
            if (nativePinned) {
                const response = await post(API + "/setPinned", {id, pinned: false});
                if (response && response.code === 0) {
                    if (session) {
                        session.pinnedAt = 0;
                    }
                } else {
                    showMessage(this.L.pinFailed, 4000, "error");
                }
            }
        } else {
            this.plugin.addPin(id);
        }
        this.render(true);
        void this.refresh();
    }

    /* ---------- 删除确认 ---------- */

    /**
     * 内置会话管理的删除没有二次确认，这里先让用户确认，再复用原生删除流程。
     */
    confirmDelete(id) {
        const L = this.L;
        const dialog = new Dialog({
            title: L.remove,
            width: "460px",
            content: '<div class="b3-dialog__content">' + escapeHtml(L.deleteConfirm) + "</div>" +
                '<div class="b3-dialog__action">' +
                '<button class="b3-button b3-button--cancel" data-role="cancel">' +
                escapeHtml(L.cancel) + "</button>" +
                '<div class="fn__space"></div>' +
                '<button class="b3-button b3-button--text" data-role="ok">' +
                escapeHtml(L.confirm) + "</button>" +
                "</div>",
        });
        const root = dialog.element;
        root.querySelector('[data-role="cancel"]').addEventListener("click", () => dialog.destroy());
        root.querySelector('[data-role="ok"]').addEventListener("click", () => {
            dialog.destroy();
            void this.nativeAction(id, "delete");
        });
    }

    /* ---------- 复用原生交互 ---------- */

    openManager(id) {
        if (!this.panel || !this.panel.isConnected) {
            return;
        }
        const button = this.panel.querySelector(MENU_BTN_SELECTOR);
        if (!button) {
            return;
        }
        let popup = document.querySelector(POPUP_SELECTOR);
        const created = !popup;
        if (!popup) {
            button.click();
        }
        if (!id) {
            return;
        }
        void (async () => {
            if (created) {
                popup = await this.waitForPopup(1500, false);
            }
            if (!popup) {
                return;
            }
            popup.style.visibility = "";
            const item = await this.waitForItem(popup, id, 2500);
            if (!item) {
                return;
            }
            item.scrollIntoView({block: "nearest"});
            item.classList.add("agent-tabs__flash");
            window.setTimeout(() => item.classList.remove("agent-tabs__flash"), 1600);
        })();
    }

    async nativeAction(id, action) {
        if (!this.panel || !this.panel.isConnected) {
            return;
        }
        const L = this.L;
        let popup = document.querySelector(POPUP_SELECTOR);
        if (!popup) {
            const button = this.panel.querySelector(MENU_BTN_SELECTOR);
            if (!button) {
                return;
            }
            button.click();
            popup = await this.waitForPopup(2000);
        }
        if (!popup) {
            return;
        }
        popup.style.visibility = "";
        const item = await this.waitForItem(popup, id, 2500);
        if (!item) {
            showMessage(L.notFound, 4000, "error");
            return;
        }
        item.scrollIntoView({block: "nearest"});
        if (action === "rename") {
            const renameBtn = Array.from(item.querySelectorAll(".b3-list-item__action"))
                .find((el) => !el.classList.contains("agent-session-more"));
            if (!renameBtn) {
                showMessage(L.notFound, 4000, "error");
                return;
            }
            renameBtn.dispatchEvent(new MouseEvent("click", {bubbles: true, cancelable: true}));
            window.setTimeout(() => {
                const input = item.querySelector("input");
                if (input) {
                    input.focus();
                    input.select();
                }
            }, 40);
            return;
        }
        const moreBtn = item.querySelector(".agent-session-more");
        if (!moreBtn) {
            showMessage(L.notFound, 4000, "error");
            return;
        }
        moreBtn.dispatchEvent(new MouseEvent("click", {bubbles: true, cancelable: true}));
        await sleep(80);
        const deleteBtn = moreBtn.querySelector('[data-action="delete"]');
        if (!deleteBtn) {
            showMessage(L.notFound, 4000, "error");
            return;
        }
        deleteBtn.dispatchEvent(new MouseEvent("click", {bubbles: true, cancelable: true}));
        // 不在这里手动清理页签：原生删除是异步的，且会话运行中会被拒绝。
        // 下一次 refresh 会按实际存在的会话自动清理已失效的页签与固定记录。
    }
}

module.exports = class AgentSessionTabs extends Plugin {

    async onload() {
        this.destroyed = false;
        this.tabBar = null;
        this.observer = null;
        this.ensureTimer = 0;
        this.saveTimer = 0;
        this.ensureRetry = 0;
        this.lastObserveAt = 0;
        this.hotkeyHandler = null;
        this.settings = Object.assign({}, DEFAULT_SETTINGS);
        // openTabs 是页签栏的唯一数据源：只显示打开过的页签，重启后原样恢复。
        this.state = {pins: [], openTabs: [], initialized: false};
        this.buildLabels();
        await this.loadState();
    }

    onLayoutReady() {
        if (this.destroyed) {
            return;
        }
        this.buildLabels();
        if (this.tabBar) {
            this.tabBar.updateActions();
            this.tabBar.render(true);
        }
        this.startObserver();
        this.ensureTabBar();
        this.bindHotkeys();
    }

    onunload() {
        this.destroyed = true;
        if (this.ensureTimer) {
            window.clearTimeout(this.ensureTimer);
            this.ensureTimer = 0;
        }
        if (this.saveTimer) {
            window.clearTimeout(this.saveTimer);
            this.saveTimer = 0;
        }
        if (this.observer) {
            this.observer.disconnect();
            this.observer = null;
        }
        if (this.tabBar) {
            this.tabBar.destroy();
            this.tabBar = null;
        }
        this.unbindHotkeys();
    }

    /* ---------- 文案 ---------- */

    buildLabels() {
        const i18n = this.i18n && typeof this.i18n === "object" ? this.i18n : {};
        const labels = {};
        for (const key of Object.keys(FALLBACK_LABELS)) {
            const value = i18n[key];
            labels[key] = (typeof value === "string" && value) ? value : FALLBACK_LABELS[key];
        }
        this.L = labels;
        // 思源基类不暴露 manifest，版本号只能自己写死在顶部常量里。
        this.version = PLUGIN_VERSION;
    }

    /* ---------- 持久化 ---------- */

    async loadState() {
        try {
            const data = await this.loadData(STORAGE_NAME);
            if (!data || typeof data !== "object") {
                return;
            }
            if (data.settings && typeof data.settings === "object") {
                for (const key of Object.keys(DEFAULT_SETTINGS)) {
                    if (typeof data.settings[key] === typeof DEFAULT_SETTINGS[key]) {
                        this.settings[key] = data.settings[key];
                    }
                }
            }
            if (Array.isArray(data.pins)) {
                this.state.pins = data.pins.filter((id) => typeof id === "string" && id);
            }
            if (Array.isArray(data.openTabs)) {
                this.state.openTabs = data.openTabs.filter((id) => typeof id === "string" && id);
                this.state.initialized = true;
            }
        } catch (error) {
            console.warn("[agent-tabs] load state failed:", error);
        }
    }

    persist() {
        try {
            return this.saveData(STORAGE_NAME, {
                settings: this.settings,
                pins: this.state.pins,
                openTabs: this.state.openTabs,
            });
        } catch (error) {
            console.warn("[agent-tabs] save state failed:", error);
            return Promise.resolve();
        }
    }

    queueSave() {
        if (this.saveTimer) {
            window.clearTimeout(this.saveTimer);
        }
        this.saveTimer = window.setTimeout(() => {
            this.saveTimer = 0;
            void this.persist();
        }, 400);
    }

    /** 首次取到会话列表后标记已初始化，之后不再做任何自动铺开。 */
    markInitialized() {
        if (this.state.initialized) {
            return;
        }
        this.state.initialized = true;
        this.queueSave();
    }

    /* ---------- 固定与排序 ---------- */

    isPinned(id) {
        return this.state.pins.indexOf(id) >= 0;
    }

    removePin(id) {
        const index = this.state.pins.indexOf(id);
        if (index >= 0) {
            this.state.pins.splice(index, 1);
            this.queueSave();
        }
    }

    addPin(id) {
        if (id && !this.isPinned(id)) {
            this.state.pins.push(id);
            // 固定的页签必须始终可见。
            this.openTab(id);
            this.queueSave();
        }
    }

    /* ---------- 页签打开状态 ---------- */

    isOpen(id) {
        return this.state.openTabs.indexOf(id) >= 0;
    }

    openTab(id) {
        if (id && !this.isOpen(id)) {
            this.state.openTabs.push(id);
            this.queueSave();
        }
    }

    closeTab(id) {
        const index = this.state.openTabs.indexOf(id);
        if (index >= 0) {
            this.state.openTabs.splice(index, 1);
            this.queueSave();
        }
    }

    reorderTabs(dragId, targetId, before) {
        const next = this.state.openTabs.filter((id) => id !== dragId);
        const index = next.indexOf(targetId);
        if (index < 0) {
            next.push(dragId);
        } else {
            next.splice(before ? index : index + 1, 0, dragId);
        }
        this.state.openTabs = next;
        this.queueSave();
    }

    /* ---------- 挂载 ---------- */

    startObserver() {
        if (this.observer) {
            return;
        }
        this.observer = new MutationObserver(() => {
            if (this.destroyed) {
                return;
            }
            if (this.tabBar && this.tabBar.mounted()) {
                return;
            }
            const now = Date.now();
            if (now - this.lastObserveAt < OBSERVE_THROTTLE) {
                return;
            }
            this.lastObserveAt = now;
            this.scheduleEnsure();
        });
        this.observer.observe(document.body, {childList: true, subtree: true});
    }

    scheduleEnsure() {
        if (this.ensureTimer) {
            return;
        }
        this.ensureTimer = window.setTimeout(() => {
            this.ensureTimer = 0;
            this.ensureTabBar();
        }, 200);
    }

    ensureTabBar() {
        if (this.destroyed) {
            return;
        }
        const panel = document.querySelector(PANEL_SELECTOR);
        if (!panel) {
            if (this.tabBar) {
                this.tabBar.destroy();
                this.tabBar = null;
            }
            this.ensureRetry = 0;
            return;
        }
        if (this.tabBar && this.tabBar.panel === panel && this.tabBar.mounted()) {
            this.ensureRetry = 0;
            return;
        }
        if (this.tabBar) {
            this.tabBar.destroy();
            this.tabBar = null;
        }
        const bar = new AgentTabBar(this, panel);
        if (bar.mount()) {
            this.tabBar = bar;
            this.ensureRetry = 0;
            return;
        }
        bar.destroy();
        if (this.ensureRetry < MAX_RETRY) {
            this.ensureRetry++;
            this.scheduleEnsure();
        } else {
            // 重试到头仍然插不进去，说明面板结构与插件预期不一致，静默下去用户只会觉得「坏了」。
            this.ensureRetry = 0;
            console.warn("[agent-tabs] 连续 " + MAX_RETRY + " 次都未能把页签栏插入面板 " +
                PANEL_SELECTOR + "，本次不再重试。可在插件设置里点「检查兼容性」查看是哪一层选择器失效");
        }
    }

    /* ---------- 快捷键 ---------- */

    bindHotkeys() {
        this.unbindHotkeys();
        if (!this.settings.hotkeys) {
            return;
        }
        this.hotkeyHandler = (event) => {
            if (this.destroyed || !this.tabBar || !this.settings.hotkeys) {
                return;
            }
            if (!event.ctrlKey || !event.altKey || event.shiftKey || event.metaKey) {
                return;
            }
            const panel = this.tabBar.panel;
            // 面板收起时宽高为 0，此时不响应，避免在非智能体界面里误劫持组合键。
            if (!panel || !panel.isConnected || panel.clientWidth === 0) {
                return;
            }
            const key = event.key;
            const code = event.code || "";
            if (key === "ArrowLeft") {
                event.preventDefault();
                event.stopPropagation();
                this.tabBar.step(-1);
                return;
            }
            if (key === "ArrowRight") {
                event.preventDefault();
                event.stopPropagation();
                this.tabBar.step(1);
                return;
            }
            // 部分键盘布局下 Alt 组合会改变 event.key，这里同时校验物理键位。
            if (key === "t" || key === "T" || code === "KeyT") {
                event.preventDefault();
                event.stopPropagation();
                this.tabBar.createSession();
                return;
            }
            let digit = -1;
            if (/^[1-9]$/.test(key)) {
                digit = Number(key) - 1;
            } else if (/^Digit[1-9]$/.test(code)) {
                digit = Number(code.slice(5)) - 1;
            }
            if (digit >= 0) {
                event.preventDefault();
                event.stopPropagation();
                this.tabBar.jump(digit);
            }
        };
        window.addEventListener("keydown", this.hotkeyHandler, true);
    }

    unbindHotkeys() {
        if (this.hotkeyHandler) {
            window.removeEventListener("keydown", this.hotkeyHandler, true);
            this.hotkeyHandler = null;
        }
    }

    /* ---------- 设置 ---------- */

    /**
     * 兼容性诊断：把每一层选择器的命中情况和最近一次 lsSessions 的结果摊开，
     * 思源升级后用户点一下就能把结果贴出来，不用靠猜。
     */
    collectDiagnostics() {
        const L = this.L;
        const panel = document.querySelector(PANEL_SELECTOR);
        const lines = [];
        const add = (label, value, ok) => {
            lines.push({label, value, ok});
        };
        const hit = (selector, scope) => {
            const root = scope || document;
            return root.querySelector(selector);
        };

        add(L.diagPanel, panel ? "OK" : L.diagNo, !!panel);
        if (!panel) {
            // 面板都没开的时候选择器当然是全灭的，那不是故障，别让一串 [fail] 误导判断。
            // 但这一轮的接口结果仍然有价值，必须留下来。
            this.addLastFetchLine(add, L);
            return {lines, text: this.formatDiagnostics(lines)};
        }

        add(L.diagHeader, hit(HEADER_SELECTOR, panel) ? "OK" : L.diagNo, !!hit(HEADER_SELECTOR, panel));
        const titleEl = hit(TITLE_SELECTOR, panel);
        add(L.diagTitleEl, titleEl ? "OK" : L.diagNo, !!titleEl);
        const menuBtn = hit(MENU_BTN_SELECTOR, panel);
        add(L.diagMenuBtn, menuBtn ? "OK" : L.diagNo, !!menuBtn);
        const newBtn = hit(NEW_BTN_SELECTOR, panel);
        add(L.diagNewBtn, newBtn ? "OK" : L.diagNo, !!newBtn);
        const popup = document.querySelector(POPUP_SELECTOR);
        // 浮层本来就只在菜单展开时存在，没打开是常态，不能和"选择器失效"混为一谈。
        add(L.diagPopup, popup ? "OK" : L.diagPopupClosed, !!popup);

        const bar = this.tabBar;
        const instance = bar ? bar.findInstance() : null;
        const known = bar ? new Set(bar.sessions.map((item) => item.id)) : new Set();
        const instanceId = instance && instance.sessionId ? instance.sessionId : "";
        // 未保存的新会话 id 是原生临时生成的，不在列表里但并不是故障，单独标出来免得误判。
        const instanceValue = !instance ? L.diagNo
            : (instanceId || L.diagNone) + (instanceId && !known.has(instanceId) ? " · " + L.diagUnsaved : "");
        add(L.diagInstance, instanceValue, !!instance && (!instanceId || known.has(instanceId)));
        const activeId = bar ? (bar.activeId || L.diagNone) : L.diagNone;
        add(L.diagActive, activeId, !!activeId && activeId !== L.diagNone);

        this.addLastFetchLine(add, L);

        return {lines, text: this.formatDiagnostics(lines)};
    }

    /**
     * 「检查兼容性」里唯一一条接口维度的信息，两个入口（面板在/不在）都要有。
     */
    addLastFetchLine(add, L) {
        const bar = this.tabBar;
        const last = bar && bar.lastFetch ? bar.lastFetch : null;
        if (!last || !last.at) {
            add(L.diagSessions, L.diagNone, false);
            return;
        }
        const parts = [bar.sessions.length + " / " + last.total];
        if (!last.complete) {
            parts.push(L.diagPartial + " " + last.pages + "p");
        }
        if (!last.hasTotal) {
            parts.push(L.diagNoTotal);
        }
        parts.push("code " + last.code);
        add(L.diagSessions, parts.join(" · "), last.code === 0 && last.complete);
    }

    formatDiagnostics(lines) {
        const head = "[agent-tabs] " + (this.L.diagTitle || "diagnostics") +
            " · SiYuan " + ((window.siyuan && window.siyuan.config && window.siyuan.config.system &&
                window.siyuan.config.system.kernelVersion) || "?") +
            " · plugin " + (this.version || "?");
        const body = lines.map((line) => (line.ok ? "  [ok]   " : "  [fail] ") +
            line.label + ": " + line.value).join("\n");
        return head + "\n" + body;
    }

    openSettings() {
        const L = this.L;
        const settings = this.settings;
        const row = (text, control) => '<div class="agent-tabs-settings__row">' +
            '<div class="agent-tabs-settings__label">' + escapeHtml(text) + "</div>" +
            control + "</div>";
        const dialog = new Dialog({
            title: L.settings,
            width: "480px",
            content: '<div class="b3-dialog__content agent-tabs-settings">' +
                row(L.pollInterval, '<input class="b3-text-field fn__size200" type="number" min="5" max="60"' +
                    ' step="5" data-key="pollInterval" value="' + settings.pollInterval + '">') +
                row(L.maxTabWidth, '<input class="b3-text-field fn__size200" type="number" min="96" max="260"' +
                    ' step="8" data-key="maxTabWidth" value="' + settings.maxTabWidth + '">') +
                row(L.hotkeys, '<input class="b3-switch" type="checkbox" data-key="hotkeys"' +
                    (settings.hotkeys ? " checked" : "") + ">") +
                '<div class="agent-tabs-settings__hint">' + escapeHtml(L.hint) + "</div>" +
                '<div class="agent-tabs-settings__hint">' + escapeHtml(L.arrowHint) + "</div>" +
                '<div class="agent-tabs-settings__actions">' +
                '<button class="b3-button b3-button--outline" data-action="diagnose">' +
                escapeHtml(L.diagnose) + "</button>" +
                '<button class="b3-button b3-button--text fn__none" data-action="copy">' +
                escapeHtml(L.diagnoseCopy) + "</button>" +
                "</div>" +
                '<pre class="agent-tabs-settings__diag fn__none"></pre>' +
                "</div>",
        });
        const diagBox = dialog.element.querySelector(".agent-tabs-settings__diag");
        const copyButton = dialog.element.querySelector('[data-action="copy"]');
        let diagText = "";
        dialog.element.addEventListener("click", async (event) => {
            const target = event.target instanceof Element ? event.target : null;
            const button = target && target.closest("[data-action]");
            if (!button) {
                return;
            }
            const action = button.getAttribute("data-action");
            if (action === "diagnose") {
                const result = this.collectDiagnostics();
                diagText = result.text;
                diagBox.textContent = diagText;
                diagBox.classList.remove("fn__none");
                copyButton.classList.remove("fn__none");
                console.log(diagText);
                return;
            }
            if (action === "copy") {
                if (!diagText) {
                    return;
                }
                try {
                    await navigator.clipboard.writeText(diagText);
                    showMessage(L.diagnoseCopied, 2000);
                } catch (error) {
                    console.warn("[agent-tabs] 复制诊断结果失败:", error);
                    showMessage(diagText, 6000);
                }
            }
        });
        dialog.element.addEventListener("change", (event) => {
            const input = event.target;
            if (!(input instanceof HTMLInputElement)) {
                return;
            }
            const key = input.getAttribute("data-key");
            if (!key) {
                return;
            }
            if (key === "hotkeys") {
                this.settings.hotkeys = input.checked;
                this.bindHotkeys();
                this.queueSave();
                return;
            }
            const limits = {
                pollInterval: [5, 60],
                maxTabWidth: [96, 260],
            };
            const range = limits[key];
            if (!range) {
                return;
            }
            const value = Number(input.value);
            if (!Number.isFinite(value)) {
                input.value = String(this.settings[key]);
                return;
            }
            this.settings[key] = clamp(Math.round(value), range[0], range[1]);
            input.value = String(this.settings[key]);
            if (key === "pollInterval" && this.tabBar) {
                this.tabBar.startPolling();
            }
            if (this.tabBar) {
                this.tabBar.render(true);
            }
            this.queueSave();
        });
    }
};
