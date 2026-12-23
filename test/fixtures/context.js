/**
 * 测试夹具：把标签栏需要的那一圈协作者拼起来。
 *
 * 全部用假对象，不碰真实思源：面板是 stub，适配层是记录调用的桩，
 * 协调器用真的（它就是被测对象之一）。
 */
import {createDocument, StubElement, createEventClass} from "../dom-stub.js";
import {TabBar} from "../../src/ui/tab-bar.js";
import {SessionStore} from "../../src/state/store.js";
import {SwitchCoordinator} from "../../src/native/switch-coordinator.js";
import {DEFAULT_SETTINGS} from "../../src/constants.js";

/** 安装最小全局环境，返回清理函数。 */
export function installGlobals() {
    const doc = createDocument();
    const previous = {
        document: globalThis.document,
        window: globalThis.window,
        Element: globalThis.Element,
        MouseEvent: globalThis.MouseEvent,
        ResizeObserver: globalThis.ResizeObserver,
        CSS: globalThis.CSS,
        Highlight: globalThis.Highlight,
    };
    globalThis.document = doc;
    globalThis.window = globalThis;
    globalThis.Element = StubElement;
    globalThis.MouseEvent = createEventClass();
    // 真实思源里 .file-tree .block__icons 的图标默认 display:none，靠 :hover 才显示。
    // 适配层要按计算样式判断「是不是被样式隐藏」，stub 得能回答这个问题。
    // 默认返回 block，不设 style 的元素行为与加这个桩之前完全一致。
    const previousComputed = globalThis.getComputedStyle;
    globalThis.getComputedStyle = (element) => {
        const style = (element && element.style) || {};
        return {
            display: style.display || (element && element.__computedDisplay) || "block",
            visibility: style.visibility || (element && element.__computedVisibility) || "visible",
        };
    };
    globalThis.ResizeObserver = class {
        constructor(callback) {
            this.callback = callback;
        }

        observe() {}

        disconnect() {}
    };
    // CSS Custom Highlight API：查找条主路径靠它挂高亮。
    // 桩只需要一个 Map 样子的注册表 + 一个记住 Range 的构造函数，
    // 足够断言「哪几条 Range 被挂上去了」。
    globalThis.CSS = {
        highlights: new Map(),
        // CSS.escape 的测试替身只覆盖标识符里常见的字符；插件名是字母、数字和连字符。
        escape(value) {
            return String(value).replace(/([^a-zA-Z0-9_-])/g, "\\$1");
        },
    };
    globalThis.Highlight = class {
        constructor(...ranges) {
            this.ranges = ranges;
            this.size = ranges.length;
            this.type = "highlight";
        }

        add(range) {
            this.ranges.push(range);
            this.size = this.ranges.length;
        }
    };
    return () => {
        globalThis.document = previous.document;
        globalThis.window = previous.window;
        globalThis.Element = previous.Element;
        globalThis.MouseEvent = previous.MouseEvent;
        globalThis.ResizeObserver = previous.ResizeObserver;
        globalThis.CSS = previous.CSS;
        globalThis.Highlight = previous.Highlight;
        globalThis.getComputedStyle = previousComputed;
    };
}

export function makeSession(index, extra) {
    return Object.assign({
        id: "s" + index,
        title: "会话 " + index,
        updatedAt: 1000 + index,
        createdAt: 1,
        pinnedAt: 0,
        agentRunning: false,
    }, extra || {});
}

/** 文案：不做真翻译，直接用键名，断言时看键名更清楚。 */
export function makeLabels(overrides) {
    const base = {
        untitled: "未命名",
        noOpenTabs: "没有打开的页签",
        switchTabs: "切换会话页签",
        close: "关闭",
        newSession: "新建会话",
        more: "更多",
        picker: "查找会话",
        tabRunning: "运行中",
        tabDone: "有新结果",
        tabPinned: "已固定",
        unreadCount: "${count} 个未读",
        pin: "固定",
        unpin: "取消固定",
        remove: "删除",
        openInManager: "在会话管理中打开",
        settings: "设置",
        closeLeft: "关闭左侧",
        closeRight: "关闭右侧",
        closeOthers: "关闭其他",
        closeAll: "关闭全部",
        closeAllDone: "已关闭全部标签页",
        closedCount: "已关闭 ${count} 个页签",
        markAllRead: "全部标为已读",
        markRead: "标为已读",
        markedAllRead: "已全部标为已读",
        rename: "重命名",
        switchFailed: "切换失败",
        panelNotOpen: "面板未打开",
    };
    return Object.assign(base, overrides || {});
}

/** 面板桩：只有 clientWidth / isConnected / querySelector。 */
export function makePanel(doc, width) {
    const panel = doc.createElement("div");
    panel.className = "sy__agentChat";
    panel.clientWidth = width === undefined ? 600 : width;
    panel.__connected = true;
    const header = doc.createElement("div");
    header.className = "block__icons";
    panel.appendChild(header);
    doc.body.appendChild(panel);
    return panel;
}

/** 插件桩：实现标签栏真正会调的那些成员。 */
export function makePlugin(options) {
    const state = {pins: [], openTabs: [], initialized: true};
    const calls = {saved: 0, opened: [], closed: [], marked: 0};
    const plugin = {
        L: makeLabels(options && options.L),
        settings: Object.assign({}, DEFAULT_SETTINGS, (options && options.settings) || {}),
        state,
        calls,
        isPinned: (id) => state.pins.includes(id),
        openTab(id) {
            calls.opened.push(id);
            if (!state.openTabs.includes(id)) {
                state.openTabs.push(id);
            }
        },
        closeTab(id) {
            calls.closed.push(id);
            state.openTabs = state.openTabs.filter((item) => item !== id);
        },
        queueSave() {
            calls.saved += 1;
        },
        markInitialized() {
            state.initialized = true;
        },
        dropSessions(ids) {
            state.openTabs = state.openTabs.filter((id) => !ids.includes(id));
            state.pins = state.pins.filter((id) => !ids.includes(id));
        },
    };
    return plugin;
}

/**
 * 组装一套完整的上下文。
 * adapter 与 repository 可覆盖，没覆盖就用「一切正常」的默认桩。
 */
export function makeContext(options) {
    const opts = options || {};
    const doc = globalThis.document;
    const panel = opts.panel || makePanel(doc, opts.width);
    const plugin = opts.plugin || makePlugin(opts);
    const store = opts.store || new SessionStore();
    if (opts.sessions) {
        store.sessions = opts.sessions;
    }
    const events = {warned: [], committed: [], refreshed: 0, failures: []};
    const adapter = Object.assign({
        instanceSessionId: () => store.activeId,
        readPopupActiveId: () => "",
        panelTitle: () => "",
        findInstance: () => null,
        clickSession: async () => ({ok: true}),
        revealInManager: () => true,
        nativeAction: async () => ({ok: true}),
        clickNewSession: () => true,
        resetCache: () => {},
    }, opts.adapter || {});
    const coordinator = opts.coordinator || new SwitchCoordinator({
        adapter,
        store,
        isAlive: () => true,
        onPendingChange: () => {
            if (opts.bar) {
                opts.bar.render(false);
            }
        },
        onCommit: (id) => {
            events.committed.push(id);
            plugin.openTab(id);
            plugin.queueSave(true);
        },
        onFailure: (reason) => events.failures.push(reason),
        requestRefresh: () => {
            events.refreshed += 1;
        },
        warn: (key) => events.warned.push(key),
    });
    const context = {
        plugin,
        store,
        panel,
        adapter,
        coordinator,
        repository: opts.repository || {
            fetchAll: async () => ({
                sessions: [], total: 0, pages: 1, complete: true, code: 0,
                hasTotal: true, endedNaturally: true, stoppedEarly: false,
            }),
            normalize: (list) => list,
        },
        warn: (key) => events.warned.push(key),
        clearWarn: () => {},
        onSynced: () => {},
        switchTo: (id) => coordinator.switchTo(id),
        createSession: () => events.created = (events.created || 0) + 1,
        openMoreMenu: (anchor) => events.menu = "more",
        openPicker: () => events.picker = (events.picker || 0) + 1,
        openCompactMenu: () => events.menu = "compact",
        openTabMenu: (id) => events.tabMenu = id,
    };
    return {context, plugin, store, panel, adapter, coordinator, events};
}

export function makeBar(context) {
    return new TabBar(context);
}
