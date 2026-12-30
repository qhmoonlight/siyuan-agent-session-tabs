/**
 * 切换协调器与原生适配层的回归测试。
 *
 * 这些用例守的是 0.3.0 里最容易出错的那条链路：
 * 「用户点了 A、又点了 B，最后到底哪个被确认」以及「点到了节点算不算切换成功」。
 */
import test from "node:test";
import assert from "node:assert/strict";

import {SwitchCoordinator} from "../src/native/switch-coordinator.js";
import {SessionStore} from "../src/state/store.js";
import {makeSession} from "./fixtures/context.js";

function makeHarness(options) {
    const opts = options || {};
    const store = new SessionStore();
    store.sessions = [
        makeSession(1),
        makeSession(2),
        makeSession(3),
    ];
    const events = {committed: [], failures: [], warned: [], refreshed: 0, pending: []};
    const adapter = Object.assign({
        findInstance: () => null,
        instanceSessionId: () => store.activeId,
        readPopupActiveId: () => "",
        panelTitle: () => "",
        clickSession: async () => ({ok: true}),
    }, opts.adapter || {});
    const coordinator = new SwitchCoordinator({
        adapter,
        store,
        isAlive: opts.isAlive || (() => true),
        onPendingChange: (id) => events.pending.push(id),
        onCommit: (id, evidence) => events.committed.push({id, evidence}),
        onFailure: (reason) => events.failures.push(reason),
        requestRefresh: () => {
            events.refreshed += 1;
        },
        warn: (key) => events.warned.push(key),
    });
    return {store, adapter, coordinator, events};
}

test("用例 1：A 还没确认时又选 B，最终只确认 B", async () => {
    let resolveA = null;
    const order = [];
    const instance = {
        switchSession: (id) => {
            order.push(id);
            if (id === "s1") {
                return new Promise((resolve) => {
                    resolveA = resolve;
                });
            }
            instance.sessionId = id;
            return Promise.resolve();
        },
        sessionId: "",
    };
    const {coordinator, events} = makeHarness({
        adapter: {findInstance: () => instance},
    });

    const first = coordinator.switchTo("s1");
    // 原生调用在当前微任务内就会发起，等一个短定时器让它跑进 await。
    await new Promise((resolve) => setTimeout(resolve, 10));
    const second = coordinator.switchTo("s2");
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(typeof resolveA, "function", "第一次切换应该已经发起");
    resolveA();
    const [a, b] = await Promise.all([first, second]);

    assert.equal(a, false, "被取代的请求不能报告成功");
    assert.equal(b, true);
    assert.deepEqual(events.committed.map((item) => item.id), ["s2"],
        "只允许提交最后一次选择的会话");
});

test("用例 1b：新请求不被尚未结束的旧原生切换阻塞", async () => {
    let resolveA = null;
    const calls = [];
    const instance = {
        switchSession: (id) => {
            calls.push(id);
            if (id === "s1") {
                return new Promise((resolve) => {
                    resolveA = resolve;
                });
            }
            instance.sessionId = id;
            return Promise.resolve();
        },
        sessionId: "",
    };
    const {coordinator, events} = makeHarness({
        adapter: {findInstance: () => instance},
    });

    const first = coordinator.switchTo("s1");
    await new Promise((resolve) => setTimeout(resolve, 10));
    const second = coordinator.switchTo("s2");
    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.deepEqual(calls, ["s1", "s2"], "新请求必须立即发起，不等旧请求完成");
    assert.equal(instance.sessionId, "s2");
    assert.deepEqual(events.committed.map((item) => item.id), ["s2"]);

    resolveA();
    const [a, b] = await Promise.all([first, second]);
    assert.equal(a, false);
    assert.equal(b, true);
});

test("用例 2：旧请求在销毁后返回，不得改动任何状态", async () => {
    let release = null;
    const instance = {
        switchSession: () => new Promise((resolve) => {
            release = resolve;
        }),
        sessionId: "",
    };
    let alive = true;
    const {coordinator, store, events} = makeHarness({
        isAlive: () => alive,
        adapter: {findInstance: () => instance},
    });

    const pending = coordinator.switchTo("s1");
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(typeof release, "function", "原生调用应该已经发起");
    alive = false;
    coordinator.invalidate();
    release();
    const result = await pending;

    assert.equal(result, false);
    assert.deepEqual(events.committed, [], "销毁后不能提交 activeId");
    assert.equal(store.activeId, "");
    assert.equal(store.pendingSwitchId, "");
});

test("用例 3：switchSession 永不返回时，超时后释放并允许走点击兜底", async () => {
    let clicks = 0;
    const instance = {
        switchSession: () => new Promise(() => {}),
        sessionId: "",
    };
    const {coordinator, events} = makeHarness({
        adapter: {
            findInstance: () => instance,
            clickSession: async () => {
                clicks += 1;
                return {ok: true};
            },
            readPopupActiveId: () => "s1",
        },
    });

    const started = Date.now();
    const result = await coordinator.switchTo("s1");
    const elapsed = Date.now() - started;

    assert.equal(result, true, "超时后应该靠点击 + 浮层勾选确认成功");
    assert.equal(clicks, 1);
    assert.ok(elapsed >= 1000, "必须真的等过超时窗口，不能立即放弃");
    assert.equal(events.committed.length, 1);
});

test("用例 4：点到了节点但拿不到任何确认信号时，不提交 activeId", async () => {
    const {coordinator, store, events} = makeHarness({
        adapter: {
            findInstance: () => null,
            clickSession: async () => ({ok: true}),
            readPopupActiveId: () => "",
            panelTitle: () => "",
        },
    });

    const result = await coordinator.switchTo("s1");

    assert.equal(result, false);
    assert.deepEqual(events.committed, [], "没有证据就不许改高亮");
    assert.equal(store.activeId, "");
    assert.deepEqual(events.failures, ["unconfirmed"]);
    assert.ok(events.warned.includes("switch-unconfirmed"));
});

test("用例 5：确认成功后立刻请求一次刷新，形成一次闭环而不是无限循环", async () => {
    const instance = {
        switchSession: (id) => {
            instance.sessionId = id;
            return Promise.resolve();
        },
        sessionId: "",
    };
    const {coordinator, events} = makeHarness({
        adapter: {findInstance: () => instance},
    });

    await coordinator.switchTo("s1");

    assert.equal(events.committed.length, 1);
    assert.equal(events.refreshed, 1, "确认后只触发一次刷新");
    assert.deepEqual(events.pending, ["s1", ""], "先标 pending，确认后清空");
});

test("用例 6：点击失败时报告失败并清掉 pending", async () => {
    const {coordinator, store, events} = makeHarness({
        adapter: {
            findInstance: () => null,
            clickSession: async () => ({ok: false, fail: "NO_ITEM"}),
        },
    });

    const result = await coordinator.switchTo("s1");

    assert.equal(result, false);
    assert.deepEqual(events.failures, ["NO_ITEM"]);
    assert.equal(store.pendingSwitchId, "");
});

test("用例 7：同名会话仍按 ID 点击，不会被标题带偏", async () => {
    const clicked = [];
    const store = new SessionStore();
    store.sessions = [
        makeSession(1, {title: "同名"}),
        makeSession(2, {title: "同名"}),
    ];
    const coordinator = new SwitchCoordinator({
        adapter: {
            findInstance: () => null,
            clickSession: async (id) => {
                clicked.push(id);
                return {ok: true};
            },
            readPopupActiveId: () => "s2",
            panelTitle: () => "同名",
        },
        store,
        isAlive: () => true,
        onPendingChange: () => {},
        onCommit: () => {},
        onFailure: () => {},
        requestRefresh: () => {},
        warn: () => {},
    });

    const ok = await coordinator.switchTo("s2");

    assert.equal(ok, true);
    assert.deepEqual(clicked, ["s2"], "点击按 id 精确匹配");
});

test("用例 8：没有切换请求时不产生副作用", async () => {
    const {coordinator, events} = makeHarness({});
    const result = await coordinator.switchTo("");
    assert.equal(result, false);
    assert.deepEqual(events.committed, []);
    assert.equal(coordinator.busy, false);
});

test("用例 9：并发点击后 busy 归零，不会永久锁死", async () => {
    const instance = {
        switchSession: (id) => {
            instance.sessionId = id;
            return Promise.resolve();
        },
        sessionId: "",
    };
    const {coordinator} = makeHarness({adapter: {findInstance: () => instance}});

    await Promise.all([
        coordinator.switchTo("s1"),
        coordinator.switchTo("s2"),
        coordinator.switchTo("s3"),
    ]);

    assert.equal(coordinator.busy, false, "最后一个请求结束后必须解锁");
    assert.equal(coordinator.current, null);
});
