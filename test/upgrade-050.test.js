/**
 * 0.5.0 更新回归测试：M1 通知权限、M2 快捷键、M4 兼容提示、M5 统一固定、
 * O1 撤销关闭、O2 快捷键帮助、O3 页签无障碍关系。
 */
import test from "node:test";
import assert from "node:assert/strict";
import module from "node:module";

import {installGlobals, makeContext, makePlugin, makeBar, makeSession, makePanel} from "./fixtures/context.js";
import {DEFAULT_SETTINGS} from "../src/constants.js";
import {parseState} from "../src/state/storage.js";
import {FALLBACK_LABELS} from "../src/utils/labels.js";
import {
    DEFAULT_HOTKEY_BINDINGS,
    HOTKEY_DEFINITIONS,
    checkHotkeyConflict,
    matchHotkey,
    normalizeHotkey,
} from "../src/utils/hotkeys.js";

const STUB_URL = new URL("./siyuan-stub.mjs", import.meta.url).href;
module.registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") {
            return {url: STUB_URL, shortCircuit: true};
        }
        return nextResolve(specifier, context);
    },
});

const stub = await import("./siyuan-stub.mjs");
const {default: AgentSessionTabs} = await import("../src/index.js");

function withEnv(fn) {
    return async () => {
        const restore = installGlobals();
        const prior = {};
        for (const name of ["Notification", "addEventListener", "removeEventListener"]) {
            prior[name] = {
                has: Object.prototype.hasOwnProperty.call(globalThis, name),
                value: globalThis[name],
            };
        }
        const listeners = new Map();
        globalThis.addEventListener = (type, handler) => {
            if (typeof handler !== "function") {
                return;
            }
            if (!listeners.has(type)) {
                listeners.set(type, new Set());
            }
            listeners.get(type).add(handler);
        };
        globalThis.removeEventListener = (type, handler) => {
            if (listeners.has(type)) {
                listeners.get(type).delete(handler);
            }
        };
        stub.resetStub();
        try {
            await fn({listeners});
        } finally {
            for (const name of ["Notification", "addEventListener", "removeEventListener"]) {
                if (prior[name].has) {
                    globalThis[name] = prior[name].value;
                } else {
                    delete globalThis[name];
                }
            }
            restore();
        }
    };
}

function makeNotificationClass(permission, options) {
    const opts = options || {};
    return class FakeNotification {
        static permission = permission;
        static instances = [];
        static requests = 0;
        static async requestPermission() {
            this.requests += 1;
            if (opts.denyOnRequest) {
                this.permission = "denied";
                return "denied";
            }
            this.permission = "granted";
            return "granted";
        }
        constructor(title, config) {
            if (opts.throwOnConstruct) {
                throw new Error("constructor failed");
            }
            this.title = title;
            this.config = config;
            this.onclick = null;
            this.closeCalls = 0;
            FakeNotification.instances.push(this);
        }
        close() {
            this.closeCalls += 1;
        }
    };
}

function makeHost(overrides) {
    const host = Object.create(AgentSessionTabs.prototype);
    const state = {openTabs: [], pins: [], compatNotices: {}, activeTabId: ""};
    const store = {
        sessions: [],
        activeId: "",
        lastFetch: null,
        has(id) {
            return this.sessions.some((session) => session.id === id);
        },
        get(id) {
            return this.sessions.find((session) => session.id === id) || null;
        },
        markRead() {},
        takeCompleted() {
            return [];
        },
        isUnread() {
            return false;
        },
    };
    Object.assign(host, {
        destroyed: false,
        L: FALLBACK_LABELS,
        settings: Object.assign({}, DEFAULT_SETTINGS),
        state,
        store,
        recentClosed: [],
        pinLocks: new Map(),
        queueSave() {},
        render() {},
        refreshNow: async () => {},
        tabBar: null,
        panelElement: () => document.querySelector(".sy__agentChat"),
        switchTo: async () => {},
        step() {},
        jump() {},
        createSession() {},
        openHotkeyHelp: AgentSessionTabs.prototype.openHotkeyHelp,
        warn() {},
        requester: async () => ({ok: true}),
        lastNotifyFallback: null,
        settings_: null,
    }, overrides || {});
    host.state = Object.assign(host.state, (overrides && overrides.state) || {});
    return host;
}

function pressKey(listeners, key, extra) {
    const event = Object.assign({
        type: "keydown",
        key,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        metaKey: false,
        isComposing: false,
        keyCode: 0,
        defaultPrevented: false,
        preventDefault() {
            this.defaultPrevented = true;
        },
        stopPropagation() {},
        target: document.body,
    }, extra || {});
    for (const handler of (listeners.get("keydown") || [])) {
        handler(event);
    }
    return event;
}

test("0.5.0：默认设置包含新增字段并向后兼容旧存储", withEnv(() => {
    assert.equal(DEFAULT_SETTINGS.hotkeys, true);
    assert.equal(DEFAULT_SETTINGS.hotkeyScope, "visible");
    assert.equal(DEFAULT_SETTINGS.notifyGuideSeen, false);
    for (const [key, value] of Object.entries(DEFAULT_HOTKEY_BINDINGS)) {
        assert.equal(DEFAULT_SETTINGS[key], value, key);
    }
    const parsed = parseState({openTabs: ["a"], pins: ["a"], settings: {hotkeys: false}});
    assert.equal(parsed.settings.hotkeys, false);
    assert.equal(parsed.settings.hotkeyScope, "visible");
    assert.equal(parsed.settings.hotkeyNext, DEFAULT_HOTKEY_BINDINGS.hotkeyNext);
    assert.deepEqual(parsed.compatNotices, {});
    assert.deepEqual(parsed.openTabs, ["a"]);
    // 重复键位在存储层回退默认，仍重复则留空（关闭该动作）。
    // HOTKEY_DEFINITIONS 顺序中 prev 在前：prev 占用 ArrowRight 后，
    // next 回退到自己的默认 ArrowRight 仍然重复，于是被留空。
    const dup = parseState({settings: {
        hotkeyNext: "Ctrl+Alt+ArrowRight",
        hotkeyPrev: "Ctrl+Alt+ArrowRight",
    }}).settings;
    assert.equal(dup.hotkeyPrev, "Ctrl+Alt+ArrowRight");
    assert.equal(dup.hotkeyNext, "");
}));

test("0.5.0：快捷键规范化、冲突检测与事件匹配", () => {
    assert.equal(normalizeHotkey("alt+ctrl+arrowright"), "Ctrl+Alt+ArrowRight");
    assert.equal(normalizeHotkey("shift+ctrl+t"), "Ctrl+Shift+T");
    assert.equal(normalizeHotkey("Ctrl+Shift"), "");
    assert.equal(normalizeHotkey("Ctrl+K"), "Ctrl+K");
    assert.equal(checkHotkeyConflict({}, "hotkeyNext", "Ctrl+Alt+ArrowLeft"), "duplicate");
    assert.equal(checkHotkeyConflict({}, "hotkeyNewSession", "Ctrl+Alt+T"), "");
    assert.equal(checkHotkeyConflict({}, "hotkeyNewSession", "Ctrl+Shift"), "invalid");
    assert.equal(checkHotkeyConflict({}, "hotkeyNewSession", ""), "invalid");
    // 空值在规范化时仍回退默认键位，因此它仍占用 ArrowRight。
    assert.equal(checkHotkeyConflict({hotkeyNext: ""}, "hotkeyPrev", "Ctrl+Alt+ArrowRight"), "duplicate");
    const right = {ctrlKey: true, altKey: true, shiftKey: false, metaKey: false,
        key: "ArrowRight", code: "ArrowRight"};
    assert.equal(matchHotkey(right, "Ctrl+Alt+ArrowRight"), true);
    assert.equal(matchHotkey(Object.assign({}, right, {shiftKey: true}), "Ctrl+Alt+ArrowRight"), false);
    const digit = {ctrlKey: true, altKey: true, shiftKey: false, metaKey: false, key: "3", code: "Digit3"};
    assert.equal(matchHotkey(digit, "Ctrl+Alt+3"), true);
    assert.equal(HOTKEY_DEFINITIONS.length, 15);
});

test("M2：快捷键忽略输入框、对话框、输入法、隐藏窗口与不可见面板", withEnv(({listeners}) => {
    const panel = makePanel(document, 600);
    const actions = [];
    const host = makeHost({
        panelElement: () => panel,
        tabBar: {},
        runHotkeyAction(action) {
            actions.push(action);
        },
        openHotkeyHelp() {
            actions.push("help");
        },
    });
    host.bindHotkeys();
    assert.ok(host.hotkeyHandler, "开启状态应绑定 keydown");
    const input = document.createElement("input");
    panel.appendChild(input);
    pressKey(listeners, "t", {ctrlKey: true, altKey: true, target: input});
    assert.deepEqual(actions, []);
    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "true");
    pressKey(listeners, "t", {ctrlKey: true, altKey: true, target: editable});
    assert.deepEqual(actions, []);
    editable.setAttribute("contenteditable", "false");
    pressKey(listeners, "t", {ctrlKey: true, altKey: true, target: editable});
    assert.deepEqual(actions, ["newSession"], "contenteditable=false 不应被当成可编辑区");
    actions.length = 0;
    document.activeElement = document.body;

    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    const dialogTarget = document.createElement("span");
    dialog.appendChild(dialogTarget);
    pressKey(listeners, "t", {ctrlKey: true, altKey: true, target: dialogTarget});
    assert.deepEqual(actions, []);

    pressKey(listeners, "t", {ctrlKey: true, altKey: true, isComposing: true});
    assert.deepEqual(actions, [], "输入法组合中的按键不响应");
    pressKey(listeners, "ArrowRight", {ctrlKey: true, altKey: true, key: "Process"});
    assert.deepEqual(actions, []);

    document.visibilityState = "hidden";
    pressKey(listeners, "ArrowRight", {ctrlKey: true, altKey: true});
    assert.deepEqual(actions, [], "页面隐藏时不响应");
    document.visibilityState = "visible";

    panel.clientWidth = 0;
    pressKey(listeners, "ArrowRight", {ctrlKey: true, altKey: true});
    assert.deepEqual(actions, [], "面板不可见时不响应");
    panel.clientWidth = 600;

    const event = pressKey(listeners, "ArrowRight", {ctrlKey: true, altKey: true, target: panel});
    assert.deepEqual(actions, ["next"]);
    assert.equal(event.defaultPrevented, true);

    host.settings.hotkeys = false;
    pressKey(listeners, "ArrowRight", {ctrlKey: true, altKey: true});
    assert.deepEqual(actions, ["next"], "关闭总开关后即使处理器仍在也不响应");
    host.unbindHotkeys();
}));

test("M2：panel 作用域要求焦点在面板内；总开关关闭不绑定", withEnv(({listeners}) => {
    const panel = makePanel(document, 600);
    const outside = document.createElement("div");
    document.body.appendChild(outside);
    const actions = [];
    const host = makeHost({
        panelElement: () => panel,
        tabBar: {},
        settings: Object.assign({}, DEFAULT_SETTINGS, {hotkeyScope: "panel"}),
        runHotkeyAction(action) {
            actions.push(action);
        },
        openHotkeyHelp() {
            actions.push("help");
        },
    });
    host.bindHotkeys();
    pressKey(listeners, "ArrowRight", {ctrlKey: true, altKey: true, target: outside});
    assert.deepEqual(actions, [], "焦点在面板外不响应 panel 作用域");
    document.activeElement = outside;
    pressKey(listeners, "ArrowRight", {ctrlKey: true, altKey: true, target: outside});
    assert.deepEqual(actions, []);
    pressKey(listeners, "ArrowRight", {ctrlKey: true, altKey: true, target: panel});
    assert.deepEqual(actions, ["next"]);
    host.settings.hotkeyScope = "visible";
    pressKey(listeners, "t", {ctrlKey: true, altKey: true, target: outside});
    assert.deepEqual(actions, ["next", "newSession"]);
    host.unbindHotkeys();

    const off = makeHost({settings: Object.assign({}, DEFAULT_SETTINGS, {hotkeys: false})});
    off.bindHotkeys();
    assert.equal(off.hotkeyHandler, undefined, "总开关关闭时不绑定");
    assert.equal(listeners.get("keydown") ? listeners.get("keydown").size : 0, 0);
}));

test("O2：快捷键帮助列出键位、关闭状态与忽略规则", withEnv(() => {
    const open = makeHost({settings: Object.assign({}, DEFAULT_SETTINGS)});
    open.openHotkeyHelp();
    assert.equal(stub.dialogs.length, 1);
    let content = stub.dialogs[0].options.content || "";
    assert.match(content, /Ctrl\+Alt\+ArrowRight/);
    assert.match(content, /Ctrl\+Alt\+T/);
    assert.doesNotMatch(content, /快捷键总开关已关闭/);

    stub.resetStub();
    const closed = makeHost({settings: Object.assign({}, DEFAULT_SETTINGS, {hotkeys: false})});
    closed.openHotkeyHelp();
    content = stub.dialogs[0].options.content || "";
    assert.match(content, /快捷键总开关已关闭/);
    assert.match(content, /已关闭/);
}));

test("M1：首次通知引导只在合理条件下出现一次", withEnv(() => {
    const panel = makePanel(document, 600);
    globalThis.Notification = makeNotificationClass("default");
    const writes = [];
    const host = makeHost({
        panelElement: () => panel,
        queueSave(immediate) {
            writes.push(immediate);
        },
    });
    assert.equal(host.maybeNotifyGuide(), true);
    assert.equal(host.settings.notifyGuideSeen, true);
    assert.equal(writes.length, 1);
    assert.equal(stub.messages.length, 1);
    assert.equal(typeof stub.messages[0], "string");
    assert.equal(host.maybeNotifyGuide(), false, "同一安装只引导一次");
    assert.equal(stub.messages.length, 1);

    const fresh = () => makeHost({
        panelElement: () => panel,
        queueSave(immediate) {
            writes.push(immediate);
        },
    });
    stub.resetStub();
    globalThis.Notification = makeNotificationClass("denied");
    assert.equal(fresh().maybeNotifyGuide(), false, "已拒绝不弹首次引导");
    globalThis.Notification = makeNotificationClass("granted");
    assert.equal(fresh().maybeNotifyGuide(), false, "已授权不弹首次引导");
    assert.equal(stub.messages.length, 0);
    globalThis.Notification = makeNotificationClass("default");
    const hidden = fresh();
    document.visibilityState = "hidden";
    assert.equal(hidden.maybeNotifyGuide(), false, "窗口隐藏时不弹引导");
    assert.equal(hidden.settings.notifyGuideSeen, false);
    document.visibilityState = "visible";
    panel.clientWidth = 0;
    assert.equal(fresh().maybeNotifyGuide(), false, "面板不可见时不弹引导");
    panel.clientWidth = 600;
    const toast = fresh();
    toast.settings.completionNotify = "toast";
    assert.equal(toast.maybeNotifyGuide(), false, "非系统通知模式不弹引导");
    assert.equal(toast.settings.notifyGuideSeen, false);
}));

test("M1：通知回退记录原因并体现在诊断里", withEnv(async () => {
    const panel = makePanel(document, 600);
    const makeAfterSync = (permission, ctorOptions) => {
        globalThis.Notification = makeNotificationClass(permission, ctorOptions);
        const done = makeSession(1, {id: "s1", title: "后台任务"});
        const active = makeSession(2, {id: "s2", title: "当前会话"});
        const host = makeHost({
            panelElement: () => panel,
            tabBar: {isForeground: () => false},
            store: {
                sessions: [done, active],
                activeId: "s2",
                lastFetch: null,
                has(id) {
                    return this.sessions.some((session) => session.id === id);
                },
                get(id) {
                    return this.sessions.find((session) => session.id === id) || null;
                },
                markRead() {},
                isUnread() { return false; },
                takeCompleted() { return ["s1"]; },
            },
            switchTo: async () => {},
            lastNotifyFallback: null,
            settings: Object.assign({}, DEFAULT_SETTINGS, {completionNotify: "system"}),
        });
        return host;
    };
    stub.resetStub();
    const denied = makeAfterSync("denied");
    denied.afterSync();
    assert.equal(denied.lastNotifyFallback.reason, "denied");
    assert.equal(stub.messages.length, 1);
    assert.match(stub.messages[0], /后台任务/);
    const lines = [];
    const add = (label, value, level) => lines.push({label, value, level});
    AgentSessionTabs.prototype.addNotifyLines.call(denied, add, FALLBACK_LABELS);
    assert.ok(lines.some((line) => line.label === FALLBACK_LABELS.diagNotifyPermission &&
        line.value === FALLBACK_LABELS.diagNotifyDenied));
    assert.ok(lines.some((line) => line.label === FALLBACK_LABELS.diagNotifyFallback &&
        line.value === FALLBACK_LABELS.diagNotifyFallbackDenied));

    stub.resetStub();
    const unsupported = makeAfterSync("denied");
    delete globalThis.Notification;
    unsupported.afterSync();
    assert.equal(unsupported.lastNotifyFallback.reason, "unsupported");

    stub.resetStub();
    const defaultPerm = makeAfterSync("default");
    defaultPerm.afterSync();
    assert.equal(defaultPerm.lastNotifyFallback.reason, "default");

    stub.resetStub();
    const sendFailed = makeAfterSync("granted", {throwOnConstruct: true});
    sendFailed.afterSync();
    assert.equal(sendFailed.lastNotifyFallback.reason, "sendFailed");

    stub.resetStub();
    const granted = makeAfterSync("granted");
    granted.afterSync();
    assert.equal(granted.lastNotifyFallback, null);
    assert.equal(stub.messages.length, 0);
    assert.equal(globalThis.Notification.instances.length, 1);

    stub.resetStub();
    const foreground = makeAfterSync("denied");
    foreground.tabBar.isForeground = () => true;
    foreground.afterSync();
    assert.equal(foreground.lastNotifyFallback, null, "前台只走思源内提示，不记录回退");

    stub.resetStub();
    const off = makeAfterSync("denied");
    off.settings.completionNotify = "off";
    off.afterSync();
    assert.equal(off.lastNotifyFallback, null);
    assert.equal(stub.messages.length, 0);
}));

test("M5：固定与取消固定都调用原生 setPinned 并串行", withEnv(async () => {
    const session = makeSession(1, {id: "s1", pinnedAt: null});
    const calls = [];
    let gate;
    const pending = new Promise((resolve) => {
        gate = resolve;
    });
    const host = makeHost({
        store: {
            sessions: [session],
            activeId: "s1",
            has(id) { return id === "s1"; },
            get(id) { return id === "s1" ? session : null; },
            markRead() {},
            isUnread() { return false; },
            takeCompleted() { return []; },
        },
        requester: async (url, body) => {
            calls.push({url, body});
            if (calls.length === 1) {
                await pending;
            }
            return {ok: true};
        },
        queueSave(immediate) { calls.push({saved: immediate}); },
        refreshNow: async () => { calls.push({refreshed: true}); },
    });
    const first = host.togglePin("s1");
    const second = host.togglePin("s1");
    gate();
    await Promise.all([first, second]);
    const pinCalls = calls.filter((call) => call.url);
    assert.equal(pinCalls.length, 2);
    assert.equal(pinCalls[0].url, "/api/ai/agent/setPinned");
    assert.deepEqual(pinCalls[0].body, {id: "s1", pinned: true});
    assert.deepEqual(pinCalls[1].body, {id: "s1", pinned: false}, "串行后第二下基于新状态取消固定");
    assert.equal(session.pinnedAt, 0);
    assert.deepEqual(host.state.pins, []);

    session.pinnedAt = null;
    host.state.pins = [];
    host.requester = async () => {
        throw new Error("boom");
    };
    calls.length = 0;
    assert.equal(await host.togglePin("s1"), false);
    assert.equal(session.pinnedAt, null, "失败时本地固定状态不变");
    assert.deepEqual(host.state.pins, []);
}));

test("M5：固定失败且原生拒绝时不改本地，成功后镜像 pins", withEnv(async () => {
    const session = makeSession(1, {id: "s1", pinnedAt: 123});
    const host = makeHost({
        store: {
            sessions: [session],
            activeId: "s1",
            has(id) { return id === "s1"; },
            get(id) { return id === "s1" ? session : null; },
            markRead() {},
            isUnread() { return false; },
            takeCompleted() { return []; },
        },
        state: {pins: ["s1"]},
        requester: async () => ({ok: false}),
        refreshNow: async () => {},
    });
    stub.resetStub();
    assert.equal(await host.togglePin("s1"), false);
    assert.equal(session.pinnedAt, 123);
    assert.deepEqual(host.state.pins, ["s1"]);
    assert.equal(stub.messages.length, 1);
    assert.match(stub.messages[0], /固定/);
}));

test("O1：批量关闭是一个撤销单元，按原位置恢复且不重复", withEnv(() => {
    const sessions = [makeSession(1), makeSession(2), makeSession(3)];
    const host = makeHost({
        store: {
            sessions,
            activeId: "s2",
            has(id) { return this.sessions.some((session) => session.id === id); },
            get(id) { return this.sessions.find((session) => session.id === id) || null; },
            markRead() {},
            isUnread() { return false; },
            takeCompleted() { return []; },
        },
        state: {openTabs: ["s1", "s2", "s3"]},
        tabBar: {
            computeTabs: () => sessions.slice(),
            render() {},
        },
        queueSave(immediate) {
            this.saves = (this.saves || 0) + 1;
            this.lastImmediate = immediate;
        },
    });
    host.state.activeTabId = "s2";
    host.closeSiblings("s2", "others");
    assert.deepEqual(host.state.openTabs, ["s2"]);
    assert.equal(host.recentClosed.length, 1, "左右/其他/全部合并为一个撤销单元");
    assert.equal(host.undoClose(), true);
    assert.deepEqual(host.state.openTabs, ["s1", "s2", "s3"], "恢复原相对位置");
    assert.equal(host.state.activeTabId, "s2", "撤销不切换会话");
    assert.equal(host.undoClose(), false, "没有更多历史");

    host.closeTabById("s1");
    assert.deepEqual(host.state.openTabs, ["s2", "s3"]);
    assert.equal(host.undoClose(), true);
    assert.deepEqual(host.state.openTabs, ["s1", "s2", "s3"]);
    assert.equal(host.state.openTabs.filter((id) => id === "s1").length, 1);
    // 已不存在的会话不能恢复；已被别的批次恢复过的也不重复。
    host.state.openTabs = ["s2", "s3"];
    host.recentClosed = [{items: [{id: "missing", index: 0}, {id: "s2", index: 0}], at: 1}];
    assert.equal(host.undoClose(), false);
    assert.deepEqual(host.state.openTabs, ["s2", "s3"]);

    for (let i = 0; i < 12; i += 1) {
        host.state.openTabs = ["s1"];
        host.recordClosedBatch(["s1"]);
        host.state.openTabs = [];
    }
    assert.equal(host.recentClosed.length, 10, "撤销栈最多保留 10 个单元");
}));

test("M3：把当前显示的会话加入页签不产生重复", withEnv(() => {
    const sessions = [makeSession(1), makeSession(2)];
    const host = makeHost({
        store: {
            sessions,
            activeId: "s2",
            has(id) { return this.sessions.some((session) => session.id === id); },
            get(id) { return this.sessions.find((session) => session.id === id) || null; },
            markRead() {},
            isUnread() { return false; },
            takeCompleted() { return []; },
        },
        state: {openTabs: ["s1"]},
        tabBar: {render() {}},
    });
    assert.equal(host.joinCurrentTab(), true);
    assert.deepEqual(host.state.openTabs, ["s1", "s2"]);
    assert.equal(host.state.activeTabId, "s2");
    assert.equal(host.joinCurrentTab(), false);
    assert.deepEqual(host.state.openTabs, ["s1", "s2"]);
}));

test("M4：兼容性提示每个内核版本只出现一次，销毁后不提示", withEnv(() => {
    const writes = [];
    const host = makeHost({
        queueSave(immediate) { writes.push(immediate); },
    });
    globalThis.siyuan = {config: {system: {kernelVersion: "3.9.0"}}};
    assert.equal(host.showCompatibilityNotice("mount-failed"), true);
    assert.equal(host.state.compatNotices["3.9.0"], true);
    assert.equal(writes.length, 1);
    assert.equal(stub.messages.length, 1);
    assert.equal(host.showCompatibilityNotice("mount-failed"), false);
    assert.equal(host.showCompatibilityNotice("panel-missing"), false);
    assert.equal(stub.messages.length, 1);
    globalThis.siyuan.config.system.kernelVersion = "3.9.1";
    assert.equal(host.showCompatibilityNotice("panel-missing"), true);
    assert.equal(stub.messages.length, 2);
    assert.match(stub.messages[1], /智能体面板/);
    host.destroyed = true;
    globalThis.siyuan.config.system.kernelVersion = "3.9.2";
    assert.equal(host.showCompatibilityNotice("mount-failed"), false);
    delete globalThis.siyuan;
}));

test("M4：兼容性诊断区分面板、选择器、标签栏与接口四类", withEnv(() => {
    const panel = makePanel(document, 600);
    const host = makeHost({panelElement: () => panel});
    const header = panel.querySelector(".block__icons");
    const title = document.createElement("div");
    title.className = "agent-chat__title";
    panel.appendChild(title);
    const menu = document.createElement("span");
    menu.className = "block__icon";
    menu.setAttribute("data-type", "session-menu");
    panel.appendChild(menu);
    const fresh = document.createElement("span");
    fresh.className = "block__icon";
    fresh.setAttribute("data-type", "new-session");
    panel.appendChild(fresh);
    host.tabBar = {};
    assert.equal(host.compatibilityDiagnosis().code, "ok");

    panel.querySelector(".agent-chat__title").remove();
    assert.equal(host.compatibilityDiagnosis().code, "selector-missing");
    assert.ok(header);

    const noPanel = makeHost({panelElement: () => null});
    assert.equal(noPanel.compatibilityDiagnosis().code, "panel-missing");

    panel.appendChild(title);
    host.tabBar = null;
    assert.equal(host.compatibilityDiagnosis().code, "tab-bar");

    host.tabBar = {};
    host.store.lastFetch = {at: 1, code: 500, status: "error"};
    assert.equal(host.compatibilityDiagnosis().code, "api-error");
    host.store.lastFetch = {at: 2, code: 0, status: "partial"};
    assert.equal(host.compatibilityDiagnosis().code, "ok");
}));

test("O3：页签 aria-controls 指向对话区且提示带快捷键", withEnv(() => {
    const panel = makePanel(document, 600);
    const plugin = makePlugin();
    plugin.shortcutFor = AgentSessionTabs.prototype.shortcutFor;
    plugin.withShortcut = AgentSessionTabs.prototype.withShortcut;
    const {context} = makeContext({
        panel,
        plugin,
        sessions: [makeSession(1), makeSession(2, {pinnedAt: 123})],
    });
    context.store.activeId = "s1";
    plugin.state.openTabs = ["s1", "s2"];
    const bar = makeBar(context);
    const node = bar.buildItem(context.store.sessions[0], 200, true);
    const controls = node.getAttribute("aria-controls");
    assert.equal(controls, panel.getAttribute("id"), "aria-controls 应关联到真实存在的对话区 id");
    assert.equal(panel.getAttribute("id"), controls);
    const tip = node.getAttribute("title");
    assert.match(tip, /固定：Ctrl\+Alt\+P/);
    assert.match(tip, /关闭：Ctrl\+Alt\+W/);
    const close = node.querySelector(".agent-tabs__close");
    assert.match(close.getAttribute("aria-label"), /Ctrl\+Alt\+W/);
    assert.equal(node.querySelector(".agent-tabs__label").textContent, "会话 1");
    const pinnedNode = bar.buildItem(context.store.sessions[1], 200, false);
    assert.match(pinnedNode.getAttribute("aria-label"), /已固定/);
    assert.equal(pinnedNode.querySelector(".agent-tabs__pin") !== null, true);
}));
