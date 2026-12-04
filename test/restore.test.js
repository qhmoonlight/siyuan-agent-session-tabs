/**
 * 重启后恢复页签的纯逻辑测试。
 *
 * 守的是 m05733 第三条要求：重启思源后，页签对应的会话要自动加载，
 * 不用手动点。这里的函数只负责「该切到哪个、这一轮该不该切」，
 * 真正发切换的是 tab-bar.maybeRestore()。
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
    RESTORE_MAX_ATTEMPTS,
    createRestoreState,
    pickRestoreTarget,
    restoreStateOf,
    shouldRestore,
} from "../src/state/restore.js";

test("重启恢复：优先回到上次停在的那个页签", () => {
    const target = pickRestoreTarget({
        openTabs: ["a", "b", "c"],
        activeTabId: "b",
        available: ["a", "b", "c", "d"],
        currentId: "",
    });
    assert.equal(target, "b");
});

test("重启恢复：上次那个页签已经没了就退回第一个", () => {
    const target = pickRestoreTarget({
        openTabs: ["a", "gone", "c"],
        activeTabId: "gone",
        available: ["a", "c"],
        currentId: "",
    });
    assert.equal(target, "a");
});

test("重启恢复：没有记住过页签时退回第一个", () => {
    const target = pickRestoreTarget({
        openTabs: ["x", "y"],
        activeTabId: "",
        available: ["x", "y"],
        currentId: "",
    });
    assert.equal(target, "x");
});

test("重启恢复：页签全都已经不存在就什么都不做", () => {
    const target = pickRestoreTarget({
        openTabs: ["gone1", "gone2"],
        activeTabId: "gone2",
        available: ["other"],
        currentId: "",
    });
    assert.equal(target, "");
});

test("重启恢复：没有页签就什么都不做", () => {
    assert.equal(pickRestoreTarget({openTabs: [], available: ["a"], activeTabId: ""}), "");
    assert.equal(pickRestoreTarget({openTabs: ["a"], available: []}), "");
    assert.equal(pickRestoreTarget({}), "");
    assert.equal(pickRestoreTarget(null), "");
});

test("重启恢复：原生已经停在某个真实会话上就不再插手", () => {
    // 典型场景：原生自己恢复了，或者用户在插件装好之前手动点过某条会话。
    // 这时候不管它停的是不是页签之一，都不该再切。
    assert.equal(pickRestoreTarget({
        openTabs: ["a", "b"],
        activeTabId: "b",
        available: ["a", "b"],
        currentId: "a",
    }), "");
    assert.equal(pickRestoreTarget({
        openTabs: ["a", "b"],
        activeTabId: "b",
        available: ["a", "b", "outside"],
        currentId: "outside",
    }), "");
});

test("重启恢复：原生停在一个会话列表里没有的 id 上（重启后的空会话）仍然要恢复", () => {
    // 这是本功能存在的理由：initSessions() 新建的会话不在会话列表里，
    // currentId 认不出来，但恢复不能因此放弃。
    const options = {
        openTabs: ["a", "b"],
        activeTabId: "a",
        available: ["a", "b"],
        currentId: "brand-new-empty-session",
    };
    assert.equal(pickRestoreTarget(options), "a");
    assert.equal(shouldRestore(Object.assign({}, options, {
        hasInstance: true,
    })), true);
});

test("重启恢复：数据没同步完不发切换", () => {
    assert.equal(shouldRestore({
        openTabs: ["a"],
        available: [],
        activeTabId: "a",
        currentId: "",
        hasInstance: true,
    }), false);
});

test("重启恢复：面板实例不在就不发切换", () => {
    assert.equal(shouldRestore({
        openTabs: ["a"],
        available: ["a"],
        activeTabId: "a",
        currentId: "",
        hasInstance: false,
    }), false);
});

test("重启恢复：已有切换在路上时不抢", () => {
    const base = {
        openTabs: ["a"],
        available: ["a"],
        activeTabId: "a",
        currentId: "",
        hasInstance: true,
    };
    assert.equal(shouldRestore(Object.assign({}, base, {busy: true})), false);
    assert.equal(shouldRestore(Object.assign({}, base, {pending: true})), false);
});

test("重启恢复：已经恢复过就不再发", () => {
    assert.equal(shouldRestore({
        openTabs: ["a"],
        available: ["a"],
        activeTabId: "a",
        currentId: "",
        hasInstance: true,
        done: true,
    }), false);
});

test("重启恢复：没有任何页签时不该发起", () => {
    assert.equal(shouldRestore({
        openTabs: [],
        available: ["a"],
        activeTabId: "",
        currentId: "",
        hasInstance: true,
    }), false);
});

test("重启恢复：状态挂在插件上，标签栏重建也不丢", () => {
    const plugin = {};
    const first = restoreStateOf(plugin);
    assert.deepEqual(first, {done: false, busy: false, attempts: 0});
    first.done = true;
    // 模拟标签栏被重建后再次取用：拿到的必须是同一个对象。
    assert.equal(restoreStateOf(plugin), first);
    assert.equal(restoreStateOf(plugin).done, true);
    // 不同插件互不影响
    assert.equal(restoreStateOf({}).done, false);
    assert.deepEqual(createRestoreState(), {done: false, busy: false, attempts: 0});
});

test("重启恢复：重试次数上限是个正整数", () => {
    assert.equal(Number.isInteger(RESTORE_MAX_ATTEMPTS), true);
    assert.ok(RESTORE_MAX_ATTEMPTS >= 1);
});
