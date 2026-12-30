/**
 * 标签页关闭回归：关闭当前标签要切到相邻标签，关闭非当前标签不动当前会话，
 * 关闭最后一个标签要回到原生新会话空状态并清掉插件活动状态。
 */
import test from "node:test";
import assert from "node:assert/strict";
import module from "node:module";

import {installGlobals, makeSession} from "./fixtures/context.js";
import {SessionStore} from "../src/state/store.js";
import {CLOSED_WATCH_INTERVAL, DEFAULT_SETTINGS} from "../src/constants.js";
import {FALLBACK_LABELS} from "../src/utils/labels.js";
import {TabBar} from "../src/ui/tab-bar.js";

const STUB_URL = new URL("./siyuan-stub.mjs", import.meta.url).href;
module.registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") {
            return {url: STUB_URL, shortCircuit: true};
        }
        return nextResolve(specifier, context);
    },
});

const {default: AgentSessionTabs} = await import("../src/index.js");

function withEnv(fn) {
    return async () => {
        const restore = installGlobals();
        try {
            await fn();
        } finally {
            restore();
        }
    };
}

function settle() {
    return new Promise((resolve) => setImmediate(resolve));
}

function makeCloseHost(options) {
    const opts = options || {};
    const store = new SessionStore();
    store.sessions = opts.sessions || [];
    if (opts.activeId) {
        store.commitActive(opts.activeId);
    }
    const state = {
        openTabs: (opts.openTabs || []).slice(),
        pins: [],
        activeTabId: opts.activeId || "",
    };
    const calls = {switches: [], empty: 0, renders: [], saves: [], invalidated: 0};
    const host = Object.create(AgentSessionTabs.prototype);
    if (opts.pendingId) {
        store.requestSwitch(opts.pendingId);
    }
    const coordinator = opts.coordinator || {
        invalidate() {
            calls.invalidated += 1;
            store.clearPending();
        },
    };
    Object.assign(host, {
        destroyed: false,
        L: FALLBACK_LABELS,
        settings: Object.assign({}, DEFAULT_SETTINGS),
        state,
        store,
        coordinator,
        recentClosed: [],
        pinLocks: new Map(),
        queueSave(immediate) {
            calls.saves.push(immediate);
        },
        tabBar: {
            computeTabs: () => state.openTabs
                .map((id) => store.get(id))
                .filter(Boolean),
            render(force) {
                calls.renders.push(force);
            },
        },
        adapter: {
            openEmptyState: async () => {
                calls.empty += 1;
                return opts.emptyStateResult !== false;
            },
        },
        switchTo: async (id) => {
            calls.switches.push(id);
            if (opts.manualSwitch) {
                store.requestSwitch(id);
                return new Promise(() => {});
            }
            await Promise.resolve();
            if (opts.switchFails) {
                return false;
            }
            store.commitActive(id);
            state.activeTabId = id;
            return true;
        },
        warn() {},
    });
    return {host, store, calls, state};
}

/** 给关闭测试挂上真实的 TabBar 实例方法，用来模拟同步时读到迟到的原生会话。 */
function attachBar(host, native) {
    host.adapter.instanceSessionId = () => native.id;
    host.adapter.readPopupActiveId = () => "";
    host.adapter.panelTitle = () => "";
    host.adapter.findInstance = () => null;
    const bar = Object.create(TabBar.prototype);
    bar.destroyed = false;
    bar.plugin = host;
    bar.store = host.store;
    bar.panel = {isConnected: true, clientWidth: 600};
    bar.ctx = {
        adapter: host.adapter,
        warn() {},
        clearWarn() {},
    };
    bar.render = () => {};
    return bar;
}

test("关闭后核对使用短间隔定时器，不再依赖固定长阶梯", withEnv(async () => {
    const {host} = makeCloseHost({
        sessions: [makeSession(1), makeSession(2)],
        activeId: "s1",
        openTabs: ["s1", "s2"],
    });
    const delays = [];
    const original = globalThis.setTimeout;
    globalThis.setTimeout = (fn, ms) => {
        delays.push(ms);
        return {unref() {}};
    };
    try {
        host.watchClosedTabs();
    } finally {
        globalThis.setTimeout = original;
    }
    assert.deepEqual(delays, [CLOSED_WATCH_INTERVAL]);
    assert.equal(CLOSED_WATCH_INTERVAL < 250, true, "核对间隔必须远小于旧的 250ms 首档");
    host.destroyed = true;
    host.closedWatchTimer = 0;
}));

test("关闭当前标签页：切到右侧相邻标签并清掉旧活动状态", withEnv(async () => {
    const sessions = [makeSession(1), makeSession(2), makeSession(3)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s2",
        openTabs: ["s1", "s2", "s3"],
    });

    host.closeTabById("s2");
    assert.deepEqual(state.openTabs, ["s1", "s3"]);
    assert.equal(state.activeTabId, "s3", "关闭当前页签时立即把选中态预落到相邻目标");
    assert.equal(store.activeId, "s3", "选中态先跟上，不再等关闭监听定时器");
    await settle();

    assert.deepEqual(calls.switches, ["s3"], "优先显示右侧仍打开的标签");
    assert.equal(store.activeId, "s3");
    assert.equal(state.activeTabId, "s3");
    assert.equal(calls.empty, 0);
    assert.equal(store.has("s2"), true, "关闭标签不删除会话本身");
}));

test("关闭末尾的当前标签页：回退到左侧相邻标签", withEnv(async () => {
    const sessions = [makeSession(1), makeSession(2), makeSession(3)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s3",
        openTabs: ["s1", "s2", "s3"],
    });

    host.closeTabById("s3");
    await settle();

    assert.deepEqual(calls.switches, ["s2"]);
    assert.equal(store.activeId, "s2");
    assert.equal(state.activeTabId, "s2");
    assert.equal(calls.empty, 0);
}));

test("关闭非当前标签页：当前会话和内容不动", withEnv(async () => {
    const sessions = [makeSession(1), makeSession(2), makeSession(3)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s1",
        openTabs: ["s1", "s2", "s3"],
    });

    host.closeTabById("s2");
    await settle();

    assert.deepEqual(state.openTabs, ["s1", "s3"]);
    assert.deepEqual(calls.switches, [], "关闭非当前标签不触发会话切换");
    assert.equal(calls.empty, 0);
    assert.equal(store.activeId, "s1");
    assert.equal(state.activeTabId, "s1");
}));

test("关闭最后一个标签页：回到原生空状态并清空插件活动状态", withEnv(async () => {
    const sessions = [makeSession(1)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s1",
        openTabs: ["s1"],
    });

    host.closeTabById("s1");
    await settle();

    assert.deepEqual(state.openTabs, []);
    assert.equal(calls.empty, 1, "必须调用原生空状态入口");
    assert.equal(calls.switches.length, 0);
    assert.equal(store.activeId, "");
    assert.equal(store.lastKnownSessionId, "");
    assert.equal(store.pendingSwitchId, "");
    assert.equal(state.activeTabId, "");
    assert.ok(calls.renders.includes(true), "空状态需要重新渲染标签栏");
}));

test("切换相邻标签失败时：回退到原生空状态", withEnv(async () => {
    const sessions = [makeSession(1), makeSession(2)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s1",
        openTabs: ["s1", "s2"],
        switchFails: true,
    });

    host.closeTabById("s1");
    await settle();

    assert.deepEqual(calls.switches, ["s2"]);
    assert.equal(calls.empty, 1);
    assert.equal(store.activeId, "");
    assert.equal(state.activeTabId, "");
}));

test("批量关闭当前标签页：切到唯一保留的标签", withEnv(async () => {
    const sessions = [makeSession(1), makeSession(2), makeSession(3)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s2",
        openTabs: ["s1", "s2", "s3"],
    });

    host.closeSiblings("s1", "others");
    await settle();

    assert.deepEqual(state.openTabs, ["s1"]);
    assert.deepEqual(calls.switches, ["s1"]);
    assert.equal(store.activeId, "s1");
    assert.equal(calls.empty, 0);
}));

test("批量关闭全部标签页：进入原生空状态", withEnv(async () => {
    const sessions = [makeSession(1), makeSession(2)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s1",
        openTabs: ["s1", "s2"],
    });

    host.closeSiblings("s1", "all");
    await settle();

    assert.deepEqual(state.openTabs, []);
    assert.equal(calls.empty, 1);
    assert.equal(store.activeId, "");
    assert.equal(store.lastKnownSessionId, "");
    assert.equal(state.activeTabId, "");
}));

test("关闭正在切换的非当前目标：取消 pending 且不切换当前会话", withEnv(async () => {
    const sessions = [makeSession(1), makeSession(2), makeSession(3)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s1",
        openTabs: ["s1", "s2", "s3"],
        pendingId: "s2",
    });

    host.closeTabById("s2");
    await settle();

    assert.deepEqual(state.openTabs, ["s1", "s3"]);
    assert.equal(store.pendingSwitchId, "");
    assert.equal(calls.invalidated, 1, "必须作废切往已关闭目标的在飞请求");
    assert.deepEqual(calls.switches, [], "当前会话仍打开时不需要另切");
    assert.equal(store.activeId, "s1");
    assert.equal(state.activeTabId, "s1");
}));

test("关闭当前标签后切换目标又被关闭：从目标位置重选相邻标签", withEnv(async () => {
    const sessions = [makeSession(1), makeSession(2), makeSession(3)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s1",
        openTabs: ["s1", "s2", "s3"],
        manualSwitch: true,
    });

    host.closeTabById("s1");
    assert.deepEqual(calls.switches, ["s2"], "关闭当前标签先切右侧相邻标签");
    assert.equal(store.pendingSwitchId, "s2");
    assert.equal(store.activeId, "s2", "预览选中态不能清掉在飞目标");
    assert.equal(state.activeTabId, "s2");

    host.closeTabById("s2");
    await settle();

    assert.deepEqual(state.openTabs, ["s3"]);
    assert.deepEqual(calls.switches, ["s2", "s3"], "目标被关闭后从它的位置继续切到剩余相邻标签");
    assert.equal(calls.invalidated, 1);
    assert.equal(store.pendingSwitchId, "s3");
}));

test("关闭最后一个标签（正被切换）：作废切换并回到空状态", withEnv(async () => {
    const sessions = [makeSession(1)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s1",
        openTabs: ["s1"],
        pendingId: "s1",
    });

    host.closeTabById("s1");
    await settle();

    assert.deepEqual(state.openTabs, []);
    assert.equal(calls.invalidated, 2, "关闭时和进入空状态时都作废在飞切换");
    assert.equal(calls.empty, 1);
    assert.equal(store.activeId, "");
    assert.equal(store.pendingSwitchId, "");
    assert.equal(state.activeTabId, "");
}));

test("迟到的切换提交不得重开已关闭标签", withEnv(async () => {
    const sessions = [makeSession(1), makeSession(2)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "",
        openTabs: ["s2"],
    });
    store.commitActive("s1");

    assert.equal(host.onSwitchCommit("s1"), false);
    await settle();

    assert.deepEqual(state.openTabs, ["s2"], "已关闭标签不能被迟到的提交加回来");
    assert.deepEqual(calls.switches, ["s2"], "当前内容仍是被关闭会话时应切到仍打开的标签");
    assert.equal(store.activeId, "s2");
}));

test("空状态等待期间刷新解析和重启恢复不得重开旧标签", withEnv(async () => {
    const bar = Object.create(TabBar.prototype);
    let opened = 0;
    bar.destroyed = false;
    bar.plugin = {
        emptyResetting: true,
        openTab() {
            opened += 1;
        },
    };
    bar.store = new SessionStore();
    bar.ctx = {warn() {}, adapter: {findInstance: () => ({})}};

    assert.equal(bar.resolveActive(), false);
    assert.equal(bar.maybeRestore(), false);
    assert.equal(opened, 0);
}));

test("依次打开三个会话后关闭第二个：迟到的原生会话不得重开已关闭标签", withEnv(async () => {
    const sessions = [makeSession(1), makeSession(2), makeSession(3)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s1",
        openTabs: ["s1", "s2", "s3"],
        pendingId: "s3",
    });
    state.activeTabId = "s3";
    const native = {id: "s1"};
    const bar = attachBar(host, native);

    host.closeTabById("s2");
    await settle();
    assert.deepEqual(state.openTabs, ["s1", "s3"]);
    assert.deepEqual(calls.switches, [], "关闭非当前标签时不主动切换");
    assert.equal(host.isClosedTab("s2"), true);

    // 用户点 C 后立即关 B；原生串行切换此时才迟到落到 B。
    native.id = "s2";
    bar.resolveActive();
    await settle();

    assert.deepEqual(state.openTabs, ["s1", "s3"], "第二个标签不得被同步重新加回来");
    assert.deepEqual(calls.switches, ["s3"], "原生落到已关闭会话时切到仍打开的当前标签");
    assert.equal(store.activeId, "s3");
    assert.equal(state.activeTabId, "s3");
    assert.equal(host.isClosedTab("s2"), true, "关闭守卫不能因一次同步被清掉");
}));

test("关闭第二个标签时原生正显示它：立即切到仍打开的当前标签", withEnv(async () => {
    const sessions = [makeSession(1), makeSession(2), makeSession(3)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s1",
        openTabs: ["s1", "s2", "s3"],
        pendingId: "s3",
    });
    state.activeTabId = "s3";
    const native = {id: "s2"};
    attachBar(host, native);

    host.closeTabById("s2");
    await settle();

    assert.deepEqual(state.openTabs, ["s1", "s3"]);
    assert.deepEqual(calls.switches, ["s3"], "已关闭的 B 内容不能继续显示");
    assert.equal(store.activeId, "s3");
    assert.equal(state.activeTabId, "s3");
    assert.equal(host.isClosedTab("s2"), true);
}));

test("关闭最后一个标签后原生迟到落在已关闭会话：保持空状态", withEnv(async () => {
    const sessions = [makeSession(1)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s1",
        openTabs: ["s1"],
    });
    const native = {id: "s1"};
    const bar = attachBar(host, native);

    host.closeTabById("s1");
    await settle();
    assert.deepEqual(state.openTabs, []);
    assert.equal(calls.empty, 1);

    bar.resolveActive();
    await settle();
    assert.deepEqual(state.openTabs, [], "最后一个标签也不能被同步加回来");
    assert.equal(calls.empty, 2, "原生仍落在已关闭会话时继续回到空状态");
    assert.equal(store.activeId, "");
    assert.equal(store.lastKnownSessionId, "");
    assert.equal(store.pendingSwitchId, "");
    assert.equal(state.activeTabId, "");
}));

test("用户显式重新打开已关闭标签：允许回流并清除关闭守卫", withEnv(async () => {
    const sessions = [makeSession(1), makeSession(2), makeSession(3)];
    const {host, store, calls, state} = makeCloseHost({
        sessions,
        activeId: "s1",
        openTabs: ["s1", "s2", "s3"],
    });

    host.closeTabById("s2");
    assert.equal(host.isClosedTab("s2"), true);

    host.openTab("s2", true);
    assert.deepEqual(state.openTabs, ["s1", "s3", "s2"]);
    assert.equal(host.isClosedTab("s2"), false);
    assert.equal(state.activeTabId, "s2");
    assert.equal(store.activeId, "s1", "显式打开只恢复页签，不伪造原生已切换");
    assert.deepEqual(calls.switches, []);
}));
