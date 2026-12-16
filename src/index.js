/**
 * 插件入口与组装层。
 *
 * 这个文件只做三件事：
 * 1. 把各模块按依赖顺序接起来（存储 → 状态 → 适配层 → 协调器 → 标签栏）；
 * 2. 承担 Plugin 生命周期：加载、布局就绪、卸载、持久化；
 * 3. 放那些「一次性」的界面粘合代码：菜单、诊断、快捷键、设置面板入口。
 *
 * 数据同步、切换确认、渲染细节都不在这里，分别由
 * session-repository / switch-coordinator / tab-bar 负责。
 */
import {Plugin, Menu, Dialog, showMessage, fetchPost} from "siyuan";

import {
    API,
    COMPLETION_NOTIFY_MODES,
    CONTENT_DISK_CHARS,
    CONTENT_DISK_ENTRIES,
    DEFAULT_SETTINGS,
    MAX_RETRY,
    MENU_BTN_SELECTOR,
    OBSERVE_THROTTLE,
    PANEL_SELECTOR,
    POPUP_SELECTOR,
    STORAGE_NAME,
} from "./constants.js";
import {createRequester} from "./api/request.js";
import {createSessionRepository} from "./api/session-repository.js";
import {createContentRepository} from "./api/content-repository.js";
import {createContentIndex} from "./search/content-index.js";
import {createContentIndexStorage} from "./state/content-index-storage.js";
import {createAgentPanelAdapter, ADAPTER_FAIL} from "./native/agent-panel-adapter.js";
import {SwitchCoordinator} from "./native/switch-coordinator.js";
import {SessionStore} from "./state/store.js";
import {createStorage} from "./state/storage.js";
import {restoreStateOf} from "./state/restore.js";
import {TabBar} from "./ui/tab-bar.js";
import {openSessionPicker} from "./ui/session-picker.js";
import {openFindBar} from "./ui/find-bar.js";
import {refreshFeedbackOf} from "./ui/refresh-feedback.js";
import {openSettingsDialog} from "./ui/settings.js";
import {FALLBACK_LABELS} from "./utils/labels.js";
import {escapeHtml, sleep} from "./utils/dom.js";
import {showSystemNotification} from "./utils/notify.js";

/* 构建时由 esbuild 用 plugin.json 的版本号替换，源码里不再手写版本。 */
const PLUGIN_VERSION = typeof __PLUGIN_VERSION__ !== "undefined" ? __PLUGIN_VERSION__ : "0.0.0-dev";

const SAVE_DEBOUNCE = 400;
const ENSURE_DELAY = 200;

export default class AgentSessionTabs extends Plugin {

    async onload() {
        this.destroyed = false;
        this.tabBar = null;
        this.observer = null;
        this.ensureTimer = 0;
        this.saveTimer = 0;
        this.ensureRetry = 0;
        this.lastObserveAt = 0;
        this.hotkeyHandler = null;
        this.saveChain = Promise.resolve();
        this.pinLocks = new Map();
        this.pickerOpen = false;
        this.findBar = null;
        this.managerPromise = null;
        this.lastManagerResult = null;

        this.settings = Object.assign({}, DEFAULT_SETTINGS);
        this.state = {pins: [], openTabs: [], activeTabId: "", initialized: false};

        this.store = new SessionStore();
        this.requester = createRequester(fetchPost);
        this.repository = createSessionRepository(this.requester, () => this.isAlive());
        this.storage = createStorage(this);
        // 正文索引是插件级的：跨多次打开查找器复用缓存，关掉查找器不销毁它。
        // 它自己管并发和预算，查找器只管拿来用。
        this.contentStorage = createContentIndexStorage({
            plugin: this,
            isAlive: () => this.isAlive(),
            warn: (key, ...args) => this.warn("content-" + key, ...args),
            budgetChars: CONTENT_DISK_CHARS,
            budgetEntries: CONTENT_DISK_ENTRIES,
        });
        this.contentIndex = createContentIndex({
            repository: createContentRepository(this.requester, () => this.isAlive()),
            storage: this.contentStorage,
            // 传函数而不是值：设置面板改完立刻生效，不用重载插件。
            // 关掉之后既不再读盘也不再写盘，但已经攒着的那批会先落盘再停。
            persist: () => this.settings.persistContentIndex,
            isAlive: () => this.isAlive(),
            warn: (key, ...args) => this.warn("content-" + key, ...args),
            scanLimit: () => this.settings.contentScanLimit,
        });

        this.adapter = createAgentPanelAdapter({
            getPanel: () => this.panelElement(),
            warn: (key, ...args) => this.warn("adapter-" + key, ...args),
            clearWarn: (key) => this.clearWarn("adapter-" + key),
            alive: () => this.isAlive(),
            getSessions: () => this.store.sessions,
            getTitle: () => this.kernelVersion(),
        });

        this.coordinator = new SwitchCoordinator({
            adapter: this.adapter,
            store: this.store,
            isAlive: () => this.isAlive(),
            onPendingChange: () => {
                if (this.tabBar) {
                    this.tabBar.render(false);
                }
            },
            onCommit: (id) => {
                this.openTab(id);
                // 用户（或原生）已经自己切过了，重启恢复就别再插一手把人拽走。
                this.markRestored();
                this.queueSave(true);
                if (this.tabBar) {
                    this.tabBar.render(true);
                }
            },
            onFailure: (reason) => {
                if (reason === "unconfirmed" || reason === "switch-timeout") {
                    return;
                }
                showMessage(this.L.switchFailed, 5000, "error");
                this.openManager(this.store.activeId);
            },
            requestRefresh: () => {
                void this.refreshNow();
            },
            warn: (key, ...args) => this.warn(key, ...args),
        });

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
            // 防抖里还压着一次保存，卸载时先把它落盘再走。
            void this.flushSave();
        }
        if (this.observer) {
            this.observer.disconnect();
            this.observer = null;
        }
        if (this.tabBar) {
            this.tabBar.destroy();
            this.tabBar = null;
        }
        if (this.findBar) {
            // 查找条挂着 CSS 高亮与 MutationObserver，卸载前必须摘掉。
            const bar = this.findBar;
            this.findBar = null;
            bar.destroy();
        }
        if (this.contentIndex) {
            // 卸载后不能再有回调往 UI 写；已发出的 HTTP 请求收不回来，
            // 但结果会被丢弃，不会渲染到任何地方。
            this.contentIndex.dispose();
            this.contentIndex = null;
        }
        this.unbindHotkeys();
    }

    isAlive() {
        return !this.destroyed;
    }

    /* ---------- 文案与版本 ---------- */

    buildLabels() {
        const i18n = this.i18n && typeof this.i18n === "object" ? this.i18n : {};
        const labels = {};
        for (const key of Object.keys(FALLBACK_LABELS)) {
            const value = i18n[key];
            labels[key] = (typeof value === "string" && value) ? value : FALLBACK_LABELS[key];
        }
        this.L = labels;
        this.version = PLUGIN_VERSION;
    }

    kernelVersion() {
        try {
            const config = window.siyuan && window.siyuan.config;
            return (config && config.system && config.system.kernelVersion) || "";
        } catch (error) {
            return "";
        }
    }

    /* ---------- 警告：类别 + 当前详情 ---------- */

    /**
     * 0.2.x 把错误码/页数拼进 key，同一类故障换个数字就重新提示一次，
     * 而且旧 key 永远清不掉。这里改成「类别进 key，详情进状态」，
     * 恢复时按类别一次性清理。
     */
    warn(category, ...args) {
        this.warnDetails = this.warnDetails || new Map();
        this.warnDetails.set(category, args.join(" "));
        if (!this.warnedCategories) {
            this.warnedCategories = new Set();
        }
        if (!this.warnedCategories.has(category)) {
            this.warnedCategories.add(category);
            console.warn("[agent-tabs]", category, ...args);
        }
    }

    clearWarn(category) {
        if (this.warnedCategories) {
            this.warnedCategories.delete(category);
        }
        if (this.warnDetails) {
            this.warnDetails.delete(category);
        }
    }

    clearAllWarn() {
        this.warnedCategories = new Set();
        this.warnDetails = new Map();
    }

    /* ---------- 持久化 ---------- */

    async loadState() {
        try {
            const data = await this.storage.load();
            this.settings = data.settings;
            this.state.pins = data.pins;
            this.state.openTabs = data.openTabs;
            this.state.activeTabId = data.activeTabId;
            this.state.initialized = data.initialized;
            this.store.restoreUnread(data.unread);
        } catch (error) {
            this.store.saveError = "读取设置失败：" + String(error && error.message ? error.message : error);
            console.warn("[agent-tabs] load state failed:", error);
        }
    }

    snapshot() {
        return {
            settings: this.settings,
            pins: this.state.pins,
            openTabs: this.state.openTabs,
            activeTabId: this.state.activeTabId,
            initialized: this.state.initialized,
            unread: this.store.unreadSnapshot(),
        };
    }

    /**
     * 保存。必须 await saveData：0.2.x 用同步 try/catch 只兜得住「调用即抛」，
     * 异步拒绝会变成未处理的 Promise rejection，而且用户完全看不到失败。
     */
    persist() {
        const chain = this.saveChain.then(async () => {
            try {
                await this.storage.save(this.snapshot());
                this.store.saveError = "";
                return true;
            } catch (error) {
                this.store.saveError = String(error && error.message ? error.message : error);
                console.warn("[agent-tabs] save state failed:", error);
                return false;
            }
        });
        this.saveChain = chain.catch(() => false);
        return chain;
    }

    /**
     * 高频状态防抖保存；关键操作（关闭、固定、标已读）直接同步落盘。
     */
    queueSave(immediate) {
        if (this.destroyed) {
            return;
        }
        if (immediate) {
            if (this.saveTimer) {
                window.clearTimeout(this.saveTimer);
                this.saveTimer = 0;
            }
            void this.persist();
            return;
        }
        if (this.saveTimer) {
            return;
        }
        this.saveTimer = window.setTimeout(() => {
            this.saveTimer = 0;
            void this.persist();
        }, SAVE_DEBOUNCE);
    }

    async flushSave() {
        await this.persist();
    }

    markInitialized() {
        if (!this.state.initialized) {
            this.state.initialized = true;
            this.queueSave();
        }
    }

    /**
     * 关闭重启恢复：用户或原生已经自己切换过了。
     *
     * 恢复的目标是「上次停在的那个页签」。一旦有人手动切到别处，
     * 再去按磁盘上的旧记录切回来就是跟用户抢控制权，所以这里一次性关死。
     */
    markRestored() {
        restoreStateOf(this).done = true;
    }

    /* ---------- 页签集合 ---------- */

    isPinned(id) {
        return this.state.pins.includes(id);
    }

    removePin(id) {
        const index = this.state.pins.indexOf(id);
        if (index >= 0) {
            this.state.pins.splice(index, 1);
            return true;
        }
        return false;
    }

    addPin(id) {
        if (!this.state.pins.includes(id)) {
            this.state.pins.push(id);
            return true;
        }
        return false;
    }

    isOpen(id) {
        return this.state.openTabs.includes(id);
    }

    openTab(id) {
        if (!this.isOpen(id)) {
            this.state.openTabs.push(id);
        }
        this.setActiveTab(id);
    }

    /**
     * 记住「当前停在哪个页签」。
     *
     * 只为了重启后知道先恢复哪一个：openTabs 只保序，不保「停在哪」。
     * 不写盘也不发通知，保存交给调用方原来的 queueSave。
     */
    setActiveTab(id) {
        const next = String(id || "");
        if (this.state.activeTabId === next) {
            return false;
        }
        this.state.activeTabId = next;
        return true;
    }

    closeTab(id) {
        const index = this.state.openTabs.indexOf(id);
        if (index < 0) {
            return false;
        }
        this.state.openTabs.splice(index, 1);
        if (this.state.activeTabId === id) {
            // 关掉的正是当前页签：交给下一次同步去挑，别让重启时指向一个不存在的会话。
            this.state.activeTabId = "";
        }
        return true;
    }

    /**
     * 完整同步里已经不存在的会话：页签与固定记录一并清掉。
     */
    dropSessions(ids) {
        if (!Array.isArray(ids) || ids.length === 0) {
            return;
        }
        for (const id of ids) {
            this.closeTab(id);
            this.removePin(id);
            this.store.markRead(id);
        }
        this.queueSave();
    }

    reorderTabs(dragId, targetId, before) {
        const tabs = this.state.openTabs;
        const from = tabs.indexOf(dragId);
        const to = tabs.indexOf(targetId);
        if (from < 0 || to < 0 || from === to) {
            return;
        }
        tabs.splice(from, 1);
        const targetIndex = tabs.indexOf(targetId);
        tabs.splice(before ? targetIndex : targetIndex + 1, 0, dragId);
    }

    /* ---------- 面板与标签栏 ---------- */

    panelElement() {
        return document.querySelector(PANEL_SELECTOR);
    }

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
        if (this.ensureTimer || this.destroyed) {
            return;
        }
        this.ensureTimer = window.setTimeout(() => {
            this.ensureTimer = 0;
            this.ensureTabBar();
        }, ENSURE_DELAY);
    }

    ensureTabBar() {
        if (this.destroyed) {
            return;
        }
        const panel = this.panelElement();
        if (!panel) {
            if (this.tabBar) {
                this.tabBar.destroy();
                this.tabBar = null;
                this.adapter.resetCache();
            }
            this.ensureRetry = 0;
            return;
        }
        if (this.tabBar && this.tabBar.mounted()) {
            if (this.tabBar.panel !== panel) {
                // 面板实例被换掉了（切换工作空间/重开面板），旧引用全部作废。
                this.tabBar.destroy();
                this.tabBar = null;
                this.adapter.resetCache();
            } else {
                return;
            }
        }
        if (this.tabBar && !this.tabBar.mounted()) {
            this.tabBar.destroy();
            this.tabBar = null;
        }
        const bar = new TabBar(this.tabContext(panel));
        try {
            if (bar.mount()) {
                this.tabBar = bar;
                this.ensureRetry = 0;
            } else {
                bar.destroy();
                this.retryEnsure();
            }
        } catch (error) {
            bar.destroy();
            console.warn("[agent-tabs] mount tab bar failed:", error);
            this.retryEnsure();
        }
    }

    retryEnsure() {
        this.ensureRetry += 1;
        if (this.ensureRetry > MAX_RETRY) {
            console.warn("[agent-tabs] tab bar mount retries exceeded:", this.ensureRetry);
            return;
        }
        window.setTimeout(() => {
            if (!this.destroyed) {
                this.ensureTabBar();
            }
        }, Math.min(400 * this.ensureRetry, 3000));
    }

    tabContext(panel) {
        return {
            plugin: this,
            store: this.store,
            panel,
            adapter: this.adapter,
            coordinator: this.coordinator,
            repository: this.repository,
            warn: (category, ...args) => this.warn(category, ...args),
            clearWarn: (category) => this.clearWarn(category),
            onSynced: () => this.afterSync(),
            switchTo: (id) => this.switchTo(id),
            createSession: () => this.createSession(),
            openMoreMenu: (anchor, activeId) => this.openMoreMenu(anchor, activeId),
            openPicker: () => this.openPicker(),
            openCompactMenu: (anchor) => this.openCompactMenu(anchor),
            openTabMenu: (id, event) => this.openTabMenu(id, event),
        };
    }

    /* ---------- 刷新 ---------- */

    /**
     * 立刻同步一轮，返回本轮结果 {status, code, total, complete, at}。
     *
     * 返回值给查找器的「重新加载」用：那边要等这一轮真跑完才重绘，
     * 0.3.1 用固定 400ms 定时器猜结束时间，慢请求时会显示旧数据。
     * 拿不到标签栏时返回 aborted/error，不把「什么都没做」当成成功。
     */
    async refreshNow() {
        if (this.destroyed || !this.tabBar) {
            return {status: "aborted", code: 0, total: 0, complete: false, at: Date.now()};
        }
        const result = await this.tabBar.refresh();
        if (!this.destroyed) {
            this.tabBar.schedule();
        }
        if (result && result.status) {
            return result;
        }
        return {status: "error", code: 0, total: 0, complete: false, at: Date.now()};
    }

    /**
     * 一轮同步结束后处理「完成提醒」。
     *
     * 先把本轮完成的会话取走再判断开关：关掉提醒时也要清掉记录，
     * 否则以后重新打开会把很久以前完成的会话一次性提醒出来。
     * - off：不提醒；
     * - system：后台（页面隐藏或面板不可见）发系统通知，发送失败回退思源内提示；
     *   前台只用思源内提示，避免用户正看着时再弹一次系统通知；
     * - toast：只用思源内提示。
     */
    afterSync() {
        const fresh = this.store.takeCompleted();
        if (fresh.length === 0) {
            return;
        }
        const mode = COMPLETION_NOTIFY_MODES.includes(this.settings.completionNotify)
            ? this.settings.completionNotify
            : DEFAULT_SETTINGS.completionNotify;
        if (mode === "off") {
            return;
        }
        const foreground = this.tabBar && typeof this.tabBar.isForeground === "function"
            ? this.tabBar.isForeground()
            : (typeof document !== "undefined" && document.visibilityState === "visible");
        for (const id of fresh) {
            if (id === this.store.activeId) {
                continue;
            }
            const session = this.store.get(id);
            if (!session) {
                continue;
            }
            const text = this.L.completedToast.replace("${title}", session.title || this.L.untitled);
            if (mode === "system" && !foreground) {
                const shown = showSystemNotification({
                    title: "Agent Session Tabs",
                    body: text,
                    tag: "agent-tabs-" + id,
                    onClick: () => {
                        void this.switchTo(id);
                    },
                });
                if (shown) {
                    continue;
                }
            }
            showMessage(text, 4000);
        }
    }

    /* ---------- 切换 ---------- */

    switchTo(id) {
        return this.coordinator.switchTo(id);
    }

    createSession() {
        if (!this.isAlive()) {
            return;
        }
        const instance = this.adapter.findInstance();
        const panel = this.panelElement();
        if (!panel) {
            showMessage(this.L.panelNotOpen, 4000, "error");
            return;
        }
        this.adapter.clickNewSession();
        this.store.activeId = "";
        this.store.lastKnownSessionId = "";
        this.store.clearPending();
        if (this.tabBar) {
            window.setTimeout(() => {
                if (this.destroyed) {
                    return;
                }
                this.tabBar.render(true);
                void this.refreshNow();
            }, 300);
        }
        if (!instance) {
            this.warn("create-no-instance", "新建会话后没有找到面板实例，等待下一轮同步校准");
        }
    }

    /* ---------- 菜单 ---------- */

    openCompactMenu(anchor) {
        const L = this.L;
        if (!this.tabBar) {
            return;
        }
        const tabs = this.tabBar.computeTabs();
        if (tabs.length === 0) {
            showMessage(L.noOpenTabs, 3000);
            return;
        }
        const menu = new Menu("agent-tabs-compact");
        for (const session of tabs) {
            const title = session.title || L.untitled;
            const unread = this.store.isUnread(session.id);
            const prefix = session.agentRunning ? "● " : (unread ? "✓ " : "");
            menu.addItem({
                icon: this.tabBar.isPinnedTab(session) ? "iconPin" : undefined,
                label: escapeHtml(prefix + title),
                current: session.id === this.store.activeId,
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
            icon: "iconSearch",
            label: L.picker,
            click: () => this.openPicker(),
        });
        menu.addItem({
            icon: "iconFolderClock",
            label: L.openInManager,
            click: () => this.openManager(this.store.activeId),
        });
        menu.addItem({
            icon: "iconSettings",
            label: L.settings,
            click: () => this.openSettings(),
        });
        openMenuAt(menu, anchor);
    }

    openMoreMenu(anchor) {
        const L = this.L;
        const menu = new Menu("agent-tabs-more");
        menu.addItem({
            icon: "iconSearch",
            label: L.picker,
            click: () => this.openPicker(),
        });
        menu.addItem({
            // 和上面「查找会话」的 iconSearch 区分开：那是跨会话找标题，
            // 这个是钻进当前会话正文里定位。iconZoomIn 放大镜带加号，
            // 两个入口一眼能分辨。
            icon: "iconZoomIn",
            label: L.findInSession,
            click: () => void this.openFindFromMenu(),
        });
        menu.addItem({
            icon: "iconRefresh",
            label: L.refreshNow,
            click: () => void this.refreshFromMenu(),
        });
        if (this.store.unreadCount() > 0) {
            menu.addItem({
                icon: "iconCheck",
                label: L.markAllRead,
                click: () => this.markAllRead(),
            });
        }
        menu.addSeparator();
        menu.addItem({
            icon: "iconFolderClock",
            label: L.openInManager,
            click: () => this.openManager(this.store.activeId),
        });
        menu.addItem({
            icon: "iconSettings",
            label: L.settings,
            click: () => this.openSettings(),
        });
        openMenuAt(menu, anchor);
    }

    openTabMenu(id, event) {
        if (!id || !this.tabBar) {
            return;
        }
        const L = this.L;
        const tabs = this.tabBar.computeTabs();
        const session = tabs.find((item) => item.id === id) || this.store.get(id);
        const pinned = !!session && this.tabBar.isPinnedTab(session);
        const index = tabs.findIndex((item) => item.id === id);
        const unread = this.store.isUnread(id);

        const menu = new Menu("agent-tabs-item");
        menu.addItem({
            icon: pinned ? "iconUnpin" : "iconPin",
            label: pinned ? L.unpin : L.pin,
            click: () => void this.togglePin(id),
        });
        if (unread) {
            menu.addItem({
                icon: "iconCheck",
                label: L.markRead,
                click: () => {
                    this.store.markRead(id);
                    this.queueSave(true);
                    if (this.tabBar) {
                        this.tabBar.render(true);
                    }
                },
            });
        }
        menu.addItem({
            icon: "iconEdit",
            label: L.rename,
            click: () => void this.nativeAction(id, "rename"),
        });
        menu.addSeparator();
        menu.addItem({
            icon: "iconClose",
            label: L.closeLeft,
            disabled: index <= 0,
            click: () => this.closeSiblings(id, "left"),
        });
        menu.addItem({
            icon: "iconClose",
            label: L.closeRight,
            disabled: index < 0 || index >= tabs.length - 1,
            click: () => this.closeSiblings(id, "right"),
        });
        menu.addItem({
            icon: "iconClose",
            label: L.closeOthers,
            disabled: tabs.length <= 1,
            click: () => this.closeSiblings(id, "others"),
        });
        menu.addItem({
            icon: "iconClose",
            label: L.closeAll,
            disabled: tabs.length === 0,
            click: () => this.closeSiblings(id, "all"),
        });
        menu.addItem({
            icon: "iconClose",
            label: L.close,
            click: () => this.closeTabById(id),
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

    /* ---------- 固定 ---------- */

    /**
     * 固定切换是「原生置顶 + 插件固定」两个开关，必须原子。
     *
     * 0.2.x 先删本地固定再发请求，请求失败时本地已经丢了，页签高亮和实际状态就错开了。
     * 现在的顺序是：先让原生成功，再动本地；失败就整体回滚并刷新核实。
     * 同一会话的固定操作串行化，避免快速双击把两次操作叠成反向结果。
     */
    async togglePin(id) {
        if (!id) {
            return;
        }
        const previous = this.pinLocks.get(id) || Promise.resolve();
        const task = previous.then(() => this.runTogglePin(id)).catch((error) => {
            console.warn("[agent-tabs] toggle pin failed:", error);
            return false;
        });
        this.pinLocks.set(id, task);
        const result = await task;
        if (this.pinLocks.get(id) === task) {
            this.pinLocks.delete(id);
        }
        return result;
    }

    async runTogglePin(id) {
        const session = this.store.get(id);
        const nativePinned = !!(session && session.pinnedAt > 0);
        const localPinned = this.isPinned(id);

        if (localPinned || nativePinned) {
            if (nativePinned) {
                const response = await this.requester(API + "/setPinned", {id, pinned: false});
                if (!response || !response.ok) {
                    showMessage(this.L.pinFailed, 4000, "error");
                    // 本地不动，立刻刷新核实原生到底改没改。
                    void this.refreshNow();
                    return false;
                }
                if (session) {
                    session.pinnedAt = 0;
                }
            }
            this.removePin(id);
        } else {
            this.addPin(id);
        }
        this.queueSave(true);
        if (this.tabBar) {
            this.tabBar.render(true);
        }
        void this.refreshNow();
        return true;
    }

    /* ---------- 关闭 ---------- */

    closeTabById(id) {
        if (this.closeTab(id)) {
            this.queueSave(true);
            if (this.tabBar) {
                this.tabBar.render(false);
            }
        }
    }

    /**
     * 批量关闭：合并成一次状态提交、一次保存、一次渲染。
     */
    closeSiblings(id, mode) {
        if (!this.tabBar) {
            return;
        }
        const L = this.L;
        const tabs = this.tabBar.computeTabs();
        const index = tabs.findIndex((item) => item.id === id);
        let targets = [];
        if (mode === "left") {
            targets = tabs.slice(0, Math.max(index, 0));
        } else if (mode === "right") {
            targets = index >= 0 ? tabs.slice(index + 1) : [];
        } else if (mode === "others") {
            targets = tabs.filter((item) => item.id !== id);
        } else if (mode === "all") {
            targets = tabs.slice();
        }
        if (targets.length === 0) {
            return;
        }
        for (const session of targets) {
            this.closeTab(session.id);
        }
        this.queueSave(true);
        if (this.tabBar) {
            this.tabBar.render(true);
        }
        if (mode === "all") {
            showMessage(L.closeAllDone, 3000);
        } else {
            showMessage(L.closedCount.replace("${count}", String(targets.length)), 2000);
        }
    }

    markAllRead() {
        const count = this.store.markAllRead();
        if (count === 0) {
            return;
        }
        this.queueSave(true);
        if (this.tabBar) {
            this.tabBar.render(true);
        }
        showMessage(this.L.markedAllRead.replace("${count}", String(count)), 2000);
    }

    /* ---------- 删除 ---------- */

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

    /**
     * 打开原生会话管理并定位。
     *
     * options.source 由入口声明（查找器传 "picker"），适配层据此决定浮层定位：
     * 从查找器进入时浮层居中，其他入口保留原生锚点、仅在异常时兜底。
     *
     * 返回 Promise<{ok, fail, located}>，不再把结果丢掉：
     * 0.3.1 的查找器是先销毁自己再 fire-and-forget，原生浮层没打开时用户
     * 只看到查找器消失、没有任何反馈。
     *
     * 并发入口（页签菜单、更多菜单、切换失败提示）共用同一个 managerPromise，
     * 避免等待期间重复点原生按钮。
     */
    openManager(id, options) {
        if (this.managerPromise) {
            return this.managerPromise;
        }
        const source = (options && options.source) || "";
        if (!this.isAlive()) {
            return Promise.resolve({ok: false, fail: ADAPTER_FAIL.ABORTED, located: false, source});
        }
        if (!this.panelElement()) {
            showMessage(this.L.panelNotOpen, 4000, "error");
            return Promise.resolve({ok: false, fail: ADAPTER_FAIL.NO_PANEL, located: false, source});
        }
        const promise = this.adapter.revealInManager(id, options || {})
            .catch((error) => {
                // 适配层内部已把已知异常转成结构化失败，这里兜住意外抛出的情况，
                // 保证查找器那边的 await 永远能拿到结果而不是未处理拒绝。
                this.warn("manager-open", "打开会话管理时抛错：" +
                    String((error && error.message) || error).slice(0, 160));
                return {ok: false, fail: ADAPTER_FAIL.NO_POPUP, located: false, source};
            })
            .then((result) => {
                if (result && result.ok === false && result.fail !== ADAPTER_FAIL.ABORTED) {
                    this.lastManagerResult = result;
                }
                return result;
            })
            .finally(() => {
                if (this.managerPromise === promise) {
                    this.managerPromise = null;
                }
            });
        this.managerPromise = promise;
        return promise;
    }

    async nativeAction(id, action) {
        if (!this.isAlive()) {
            return;
        }
        const L = this.L;
        const result = await this.adapter.nativeAction(id, action);
        if (result.ok) {
            this.clearWarn("native-action");
            return;
        }
        if (result.fail === ADAPTER_FAIL.NO_RENAME) {
            showMessage(L.renameUnavailable, 5000, "error");
        } else if (result.fail === ADAPTER_FAIL.NO_DELETE) {
            showMessage(L.deleteUnavailable, 5000, "error");
        } else if (result.fail === ADAPTER_FAIL.ABORTED) {
            return;
        } else {
            showMessage(L.notFound, 4000, "error");
        }
        // 删除/重命名结果让下一轮刷新核实，不提前改本地页签。
        void this.refreshNow();
    }

    /* ---------- 查找器与设置 ---------- */

    openPicker() {
        if (this.pickerOpen || !this.isAlive()) {
            return;
        }
        this.pickerOpen = true;
        const dialog = openSessionPicker({
            plugin: this,
            store: this.store,
            contentIndex: this.contentIndex,
            switchTo: (id) => this.switchTo(id),
            openManager: (id, options) => this.openManager(id, options),
            openFind: (options) => this.openFind(options),
        });
        const originalDestroy = dialog.destroy.bind(dialog);
        dialog.destroy = () => {
            this.pickerOpen = false;
            return originalDestroy();
        };
    }

    /**
     * 在会话正文里打开查找条。
     *
     * 从查找器带关键词进来时，切换是异步的：会话内容要等原生面板渲染完才有。
     * 这里不猜时间，轮询等「面板里出现了目标会话的消息容器」再开条。
     *
     * 返回 true 表示查找条已经打开。返回 false 只有两种原因：面板根本没开，
     * 或者已经开着一个了 —— 调用方据此给用户说清是哪一种，不能静默失败。
     */
    async openFind(options) {
        if (!this.isAlive()) {
            return false;
        }
        if (this.findBar) {
            return false;
        }
        const keyword = String((options && options.keyword) || "");
        const panel = await this.waitForChartedPanel(options && options.after);
        if (!panel) {
            return false;
        }
        this.findBar = openFindBar({
            plugin: this,
            panel,
            keyword,
            onClose: () => {
                this.findBar = null;
            },
        });
        return true;
    }

    /**
     * 等原生面板进入可查找的状态。
     *
     * 有 after 这个 Promise 就先等它（切换完成），再等容器里出现消息。
     * 每 100ms 看一次，最多 3 秒。
     *
     * 关键是最后那一档兜底：等满 3 秒还没消息，只要面板和消息容器都在，
     * 仍然把面板交出去 —— 空会话本来就一条消息都没有，此时「找不到关键字」
     * 是正确结果；此前这里一律返回 null，用户在空会话里点菜单会毫无反应。
     * 面板本身不在，才真的返回 null。
     */
    async waitForChartedPanel(after) {
        if (after) {
            try {
                await after;
            } catch (error) {
                // 切换失败也要继续判断：面板里可能已经有内容了。
            }
        }
        const deadline = Date.now() + 3000;
        let fallback = null;
        while (Date.now() < deadline && this.isAlive()) {
            const panel = this.panelElement();
            const messages = panel && panel.querySelector(".agent-chat__messages");
            if (messages) {
                if (messages.querySelector(".agent-chat__msg")) {
                    return panel;
                }
                fallback = panel;
            }
            await sleep(100);
        }
        return fallback;
    }

    /**
     * 菜单里的「在会话里查找」。
     *
     * openFind 是给查找器（带关键词、带切换 Promise）用的通用入口，
     * 失败时只能返回 false，因为它不知道调用方是谁。菜单这一侧必须
     * 有可见反馈：面板没开、面板里还没有消息，都是用户点完「什么都没
     * 发生」的典型场景，此前就是这样静默失败的。
     */
    async openFindFromMenu() {
        if (!this.isAlive()) {
            return;
        }
        if (this.findBar) {
            showMessage(this.L.findAlreadyOpen, 3000);
            return;
        }
        // waitForChartedPanel 最长会等 3 秒（空会话要等满 timeout 才走兜底）。
        // 这 3 秒里界面上一点动静都没有，用户会以为点击没生效、接着再点一次。
        // 先给一条即时提示，把这段等待明确出来。
        showMessage(this.L.findOpening, 2000);
        const done = await this.openFind({});
        if (!done && this.isAlive()) {
            showMessage(this.L.panelNotOpen, 4000, "error");
        }
    }

    /**
     * 菜单里的「立即刷新」。
     *
     * refreshNow 有返回值但此前没人消费，点完界面上一点动静都没有。
     * 这里做三件事：立刻提示「正在刷新」、跑完按 status 报结果、
     * 异常兜住也报出来——用户必须知道这一下到底成没成。
     */
    async refreshFromMenu() {
        if (!this.isAlive()) {
            return;
        }
        if (this.refreshPending) {
            showMessage(this.L.refreshing, 2000);
            return;
        }
        this.refreshPending = true;
        showMessage(this.L.refreshing, 4000);
        let result = null;
        try {
            result = await this.refreshNow();
        } catch (error) {
            if (this.isAlive()) {
                this.warn("menu-refresh", "手动刷新抛错：" +
                    String((error && error.message) || error).slice(0, 160));
            }
        }
        this.refreshPending = false;
        if (!this.isAlive()) {
            return;
        }
        // 抛错时 result 仍是 null，refreshFeedbackOf 会按失败报，不会误报成功。
        const feedback = refreshFeedbackOf(result, this.L);
        if (feedback.kind) {
            showMessage(feedback.text, feedback.duration, feedback.kind);
        } else {
            showMessage(feedback.text, feedback.duration);
        }
    }

    openSettings() {
        openSettingsDialog(this);
    }

    /**
     * 思源原生设置入口：集市齿轮、顶栏菜单和原生设置窗口宿主都调用这里。
     */
    openSetting() {
        return this.openSettings();
    }

    /* ---------- 快捷键 ---------- */

    applyHotkeys() {
        this.unbindHotkeys();
        this.bindHotkeys();
    }

    bindHotkeys() {
        if (!this.settings.hotkeys || this.hotkeyHandler) {
            return;
        }
        this.hotkeyHandler = (event) => {
            if (!event.ctrlKey || !event.altKey || event.shiftKey || event.metaKey) {
                return;
            }
            const panel = this.panelElement();
            if (!panel || panel.clientWidth === 0 || !this.tabBar) {
                return;
            }
            const key = event.key;
            const code = event.code;
            if (key === "ArrowLeft") {
                event.preventDefault();
                this.step(-1);
                return;
            }
            if (key === "ArrowRight") {
                event.preventDefault();
                this.step(1);
                return;
            }
            if (key === "t" || key === "T" || code === "KeyT") {
                event.preventDefault();
                this.createSession();
                return;
            }
            const digitMatch = /^[1-9]$/.test(key) ? key : (/^Digit([1-9])$/.test(code) ? code.slice(5) : "");
            if (digitMatch) {
                event.preventDefault();
                this.jump(Number(digitMatch) - 1);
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

    step(delta) {
        if (!this.tabBar) {
            return;
        }
        const tabs = this.tabBar.computeTabs();
        if (tabs.length === 0) {
            return;
        }
        let index = tabs.findIndex((session) => session.id === this.store.activeId);
        if (index < 0) {
            index = 0;
        }
        const next = (index + delta + tabs.length) % tabs.length;
        void this.switchTo(tabs[next].id);
    }

    jump(index) {
        if (!this.tabBar) {
            return;
        }
        const tabs = this.tabBar.computeTabs();
        if (index < 0 || index >= tabs.length) {
            return;
        }
        void this.switchTo(tabs[index].id);
    }

    /* ---------- 诊断 ---------- */

    collectDiagnostics() {
        const L = this.L;
        const lines = [];
        const add = (label, value, level) => {
            lines.push({
                label,
                value: value === undefined || value === null ? "" : String(value),
                level: level === undefined ? "ok" : level,
            });
        };

        const panel = this.panelElement();
        add(L.diagPanel, panel ? L.diagYes : L.diagNo, panel ? "ok" : "info");
        if (!panel) {
            // 面板都没开，选择器当然是全灭的，那不是故障。
            this.addSyncLines(add, L);
            return {lines, text: this.formatDiagnostics(lines)};
        }

        const header = panel.querySelector(".block__icons");
        add(L.diagHeader, header ? L.diagYes : L.diagNo, header ? "ok" : "fail");
        const titleEl = panel.querySelector(".agent-chat__title");
        add(L.diagTitleEl, titleEl && titleEl.textContent ? titleEl.textContent.trim() : L.diagNo,
            titleEl ? "ok" : "fail");
        const menuBtn = panel.querySelector(MENU_BTN_SELECTOR);
        add(L.diagMenuBtn, menuBtn ? L.diagYes : L.diagNo, menuBtn ? "ok" : "fail");
        const newBtn = panel.querySelector('.block__icon[data-type="new-session"]');
        add(L.diagNewBtn, newBtn ? L.diagYes : L.diagNo, newBtn ? "ok" : "fail");

        const popup = document.querySelector(POPUP_SELECTOR);
        add(L.diagPopup, popup ? L.diagYes : L.diagPopupClosed, popup ? "ok" : "info");

        const instance = this.adapter.findInstance();
        if (instance) {
            const sessionId = this.adapter.instanceSessionId();
            const known = sessionId && this.store.has(sessionId);
            add(L.diagInstance, (sessionId || L.diagNone) + (known ? "" : "（" + L.diagUnsaved + "）"),
                known ? "ok" : "warn");
        } else {
            add(L.diagInstance, L.diagNo, "warn");
        }

        const activeId = this.tabBar ? this.tabBar.detectActiveId() : this.store.lastKnownSessionId;
        add(L.diagActive, activeId || L.diagNone, activeId ? "ok" : "warn");

        add(L.diagPending, this.store.pendingSwitchId || L.diagNone,
            this.store.pendingSwitchId ? "warn" : "ok");

        // 最近一次「打开会话管理」的结果。方案要求失败时能看出卡在哪一步
        // （面板/按钮/布局/浮层/可见性），所以把阶段名和已等待时间一起带出来。
        const manager = this.lastManagerResult;
        if (manager) {
            const parts = [manager.fail || L.diagNone];
            if (manager.stage) {
                parts.push("@" + manager.stage);
            }
            if (typeof manager.waited === "number") {
                parts.push(manager.waited + "ms");
            }
            if (manager.rect) {
                parts.push(manager.rect);
            }
            // 布局阶段额外带一整套逐项摘要：面板矩形、按钮矩形、按钮是否
            // 属于这个面板。只看 rect 分不出这三件事，而它们的修法完全不同。
            if (manager.layout) {
                parts.push(manager.layout);
            }
            add(L.diagManager, parts.join(" · "), "warn");
        } else {
            add(L.diagManager, L.diagNone, "ok");
        }

        this.addSyncLines(add, L);

        if (this.store.saveError) {
            add(L.diagSaveError, this.store.saveError, "fail");
        } else {
            add(L.diagSaveError, L.diagNone, "ok");
        }
        return {lines, text: this.formatDiagnostics(lines)};
    }

    /**
     * 同步状态的四档：完整 / 部分 / 失败 / 尚未同步，各自有独立文案，
     * 不把「没开面板」「接口没给 total」这类正常情况标成 fail。
     */
    addSyncLines(add, L) {
        const last = this.store.lastFetch;
        if (!last || !last.at) {
            add(L.diagSessions, L.diagNone, "info");
        } else {
            const parts = [this.store.sessions.length + " / " + last.total];
            if (!last.complete) {
                parts.push(L.diagPartial + " " + last.pages + "p");
            }
            if (!last.hasTotal) {
                parts.push(L.diagNoTotal);
            }
            parts.push("code " + last.code);
            let level = "ok";
            if (last.code !== 0) {
                level = "fail";
            } else if (!last.complete) {
                level = "warn";
            }
            add(L.diagSessions, parts.join(" · "), level);
        }

        const completeAt = this.store.lastCompleteAt;
        if (completeAt) {
            const ago = Math.max(0, Math.round((Date.now() - completeAt) / 1000));
            add(L.diagLastSuccess, ago < 60 ? L.syncJustNow
                : L.syncMinutesAgo.replace("${count}", String(Math.round(ago / 60))),
                ago < 300 ? "ok" : "warn");
        } else {
            add(L.diagLastSuccess, L.diagNone, "info");
        }

        const interval = this.tabBar ? Math.round(this.tabBar.pollMillis() / 1000) : 0;
        add(L.diagBackoff, interval ? interval + "s / fail " + (this.tabBar ? this.tabBar.failStreak : 0)
            : L.diagNone, (this.tabBar && this.tabBar.failStreak > 0) ? "warn" : "ok");
    }

    formatDiagnostics(lines) {
        const head = "[agent-tabs] " + this.L.diagTitle +
            " · SiYuan " + this.kernelVersion() +
            " · plugin " + this.version;
        const body = lines.map((line) => {
            const tag = line.level === "fail" ? "  [fail] " : (line.level === "warn" ? "  [warn] " :
                (line.level === "info" ? "  [info] " : "  [ok]   "));
            return tag + line.label + ": " + line.value;
        }).join("\n");
        return head + "\n" + body;
    }
}

/* ---------- 小工具 ---------- */

function openMenuAt(menu, anchor) {
    if (!anchor || typeof anchor.getBoundingClientRect !== "function") {
        menu.open({x: 0, y: 0});
        return;
    }
    const rect = anchor.getBoundingClientRect();
    menu.open({x: rect.left, y: rect.bottom});
}
