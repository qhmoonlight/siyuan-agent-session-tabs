/**
 * 0.2.2 回归测试：只覆盖这次改动的数据同步链路。
 *
 * 跑法（内置 node，无需 npm）：
 *   node --test test/
 *
 * 说明：不 mount 真实的思源面板。AgentTabBar 的渲染在 el/scroller 为空时直接返回，
 * 所以这里只验证「拉数据 → 判定完整性 → 合并进 this.sessions → 清理已删页签」这条链。
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {loadAgentTabBar} = require("./loader");

/** 造一个 plugin 桩，只实现 AgentTabBar 用到的那几个成员。 */
function makePlugin(overrides) {
    const plugin = {
        L: {},
        settings: {pollInterval: 15, hotkeys: true, maxTabWidth: 168},
        state: {pins: [], openTabs: [], initialized: false},
        saveCount: 0,
        markInitialized() {
            this.state.initialized = true;
        },
        queueSave() {
            this.saveCount += 1;
        },
        isPinned(id) {
            return this.state.pins.includes(id);
        },
        openTab(id) {
            if (!this.state.openTabs.includes(id)) {
                this.state.openTabs.push(id);
            }
        },
        closeTab(id) {
            this.state.openTabs = this.state.openTabs.filter((item) => item !== id);
        },
    };
    return Object.assign(plugin, overrides || {});
}

/** 造一个面板桩：只有 clientWidth 与 querySelector，查询一律返回 null。 */
function makePanel() {
    return {
        clientWidth: 600,
        isConnected: true,
        querySelector: () => null,
    };
}

/** 生成一个符合真实 lsSessions 形状的会话对象（只有 4 个键）。 */
function makeSession(index, extra) {
    return Object.assign({
        id: "20261201" + String(index).padStart(6, "0") + "-abcdef",
        title: "会话 " + index,
        createdAt: 1796086000000 + index,
        updatedAt: 1796086400000 + index,
    }, extra || {});
}

function makeBar(options) {
    const loaded = loadAgentTabBar({fetchPost: options.fetchPost});
    const plugin = makePlugin(options.plugin);
    const bar = new loaded.AgentTabBar(plugin, makePanel());
    bar.plugin = plugin;
    if (options.sessions) {
        bar.sessions = options.sessions;
    }
    return {bar, plugin, loaded};
}

test("用例 1：101 条会话分两页完整返回时，页签能拿到全部 101 条", async () => {
    const all = Array.from({length: 101}, (_, i) => makeSession(i + 1));
    const calls = [];
    const {bar} = makeBar({
        fetchPost: (url, payload, callback) => {
            calls.push(payload.page);
            const start = (payload.page - 1) * 100;
            callback({
                code: 0,
                msg: "",
                data: {
                    sessions: all.slice(start, start + 100),
                    total: 101,
                    page: payload.page,
                    pageSize: 100,
                },
            });
        },
    });

    const result = await bar.fetchAllSessions();

    assert.deepEqual(calls, [1, 2], "应该正好翻两页，第二页拿满就停");
    assert.equal(result.sessions.length, 101);
    assert.equal(result.total, 101);
    assert.equal(result.pages, 2);
    assert.equal(result.complete, true);
    assert.equal(result.hasTotal, true);
    assert.equal(result.endedNaturally, true);
    assert.equal(result.stoppedEarly, false);
});

test("用例 2：第二页连续失败时，本地已有页签不能被丢掉", async () => {
    const firstPage = Array.from({length: 100}, (_, i) => makeSession(i + 1));
    // 本地已经存在的第 101 个会话，这一轮拿不到（在第二页）。
    const survivor = makeSession(101);
    const {bar, plugin, loaded} = makeBar({
        sessions: [survivor],
        plugin: {state: {pins: [], openTabs: [survivor.id], initialized: true}},
        fetchPost: (url, payload, callback) => {
            if (payload.page === 1) {
                callback({
                    code: 0,
                    msg: "",
                    data: {sessions: firstPage, total: 150, page: 1, pageSize: 100},
                });
                return;
            }
            callback({code: 500, msg: "boom", data: null});
        },
    });
    // 重试之间的 120ms 等待会拖慢测试，换成微任务。
    assert.ok(loaded.internals.SESSIONS_PAGE_RETRY >= 2);

    await bar.refresh();

    assert.equal(bar.lastFetch.status, "partial", "第二页失败必须判成部分结果");
    assert.equal(bar.lastFetch.complete, false);
    assert.equal(bar.lastFetch.hasTotal, true);
    assert.equal(bar.sessions.length, 101, "没拿到的那条必须靠增量合并留住");
    assert.ok(bar.sessions.some((item) => item.id === survivor.id));
    assert.deepEqual(plugin.state.openTabs, [survivor.id], "部分结果不得清理页签");
});

test("用例 3：接口返回 total = 0 时，代表会话被删光，可以正常清理", async () => {
    const stale = makeSession(1);
    const {bar, plugin} = makeBar({
        sessions: [stale],
        plugin: {state: {pins: [stale.id], openTabs: [stale.id], initialized: true}},
        fetchPost: (url, payload, callback) => {
            callback({code: 0, msg: "", data: {sessions: [], total: 0, page: 1, pageSize: 100}});
        },
    });

    await bar.refresh();

    assert.equal(bar.lastFetch.hasTotal, true, "total = 0 必须被当成有效值");
    assert.equal(bar.lastFetch.total, 0);
    assert.equal(bar.lastFetch.complete, true);
    assert.equal(bar.sessions.length, 0);
    assert.deepEqual(plugin.state.openTabs, [], "已是完整结果，可以清理");
    assert.deepEqual(plugin.state.pins, []);
    assert.ok(plugin.saveCount > 0, "清理后应该持久化一次");
});

test("用例 4：接口不给 total 且撞上页数上限时，不得当成完整结果", async () => {
    const stale = makeSession(999);
    const {bar, plugin, loaded} = makeBar({
        sessions: [stale],
        plugin: {state: {pins: [], openTabs: [stale.id], initialized: true}},
        fetchPost: (url, payload, callback) => {
            // 每页都给满 100 条新会话，且不返回 total。
            const base = payload.page * 1000;
            callback({
                code: 0,
                msg: "",
                data: {
                    sessions: Array.from({length: 100}, (_, i) => makeSession(base + i)),
                    page: payload.page,
                    pageSize: 100,
                },
            });
        },
    });

    const result = await bar.fetchAllSessions();

    assert.equal(result.hasTotal, false, "接口确实没给 total");
    assert.equal(result.endedNaturally, false, "是被页数上限拦下的，不是自然到底");
    assert.equal(result.pages, loaded.internals.SESSIONS_MAX_PAGES);
    assert.equal(result.complete, false, "缺 total 且没翻到底，绝不能判完整");
});

test("用例 5：同名会话不误判，浮层里的新选择能盖过旧的确认值", async () => {
    const a = makeSession(1, {title: "同名会话"});
    const b = makeSession(2, {title: "同名会话"});
    let popupId = "";
    const {bar} = makeBar({});
    bar.sessions = [a, b];
    bar.lastKnownSessionId = a.id;
    // 面板标题也是「同名会话」，标题兜底会命中两条而返回空。
    bar.panel = {
        clientWidth: 600,
        isConnected: true,
        querySelector: (selector) => (selector === ".agent-chat__title"
            ? {textContent: "同名会话"}
            : null),
    };
    bar.plugin.L = {};

    // 没有浮层时：靠上次确认值，不会被同名标题带偏。
    assert.equal(bar.detectActiveId(), a.id);

    // 浮层里勾了 b：即使 lastKnownSessionId 还是 a，也必须认 b。
    const item = {
        getAttribute: (name) => (name === "data-id" ? b.id : null),
    };
    const checked = {closest: () => item};
    popupId = b.id;
    bar.readPopupActiveId = () => popupId;
    void checked;

    assert.equal(bar.detectActiveId(), b.id, "浮层勾选必须优先于上次确认值");
    assert.equal(bar.lastKnownSessionId, b.id, "命中后应把确认值更新为 b");
});

test("用例 6：销毁后不再翻页", async () => {
    const calls = [];
    const {bar} = makeBar({
        fetchPost: (url, payload, callback) => {
            calls.push(payload.page);
            // 第一页回调里就地销毁，模拟面板在请求飞行途中被关掉。
            if (payload.page === 1) {
                bar.destroyed = true;
            }
            callback({
                code: 0,
                msg: "",
                data: {
                    sessions: Array.from({length: 100}, (_, i) => makeSession(payload.page * 1000 + i)),
                    total: 500,
                    page: payload.page,
                    pageSize: 100,
                },
            });
        },
    });

    const result = await bar.fetchAllSessions();

    assert.deepEqual(calls, [1], "销毁之后不能继续 request 第二页");
    assert.equal(result.stoppedEarly, true);
    assert.equal(result.complete, false, "被销毁打断只能是部分结果");
});
