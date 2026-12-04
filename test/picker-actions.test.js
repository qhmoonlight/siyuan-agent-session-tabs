/**
 * 0.3.2 查找器动作的回归测试。
 *
 * 守的是 fix-picker-manager-reload.md 里那三条时序契约：
 *  1. 「打开会话管理」必须先等到 ok === true 才销毁查找器，失败就留着让人重试；
 *  2. 「重新加载」必须等真实结果，不再用固定 400ms 猜结束；
 *  3. 两个动作等待期间按钮禁用、重复点击无效，对话框已关时不再碰 DOM。
 *
 * 这里会直接 import src/ui/session-picker.js，它依赖 "siyuan" 的 Dialog，
 * 所以先用 module.registerHooks 把解析指到 test/siyuan-stub.mjs。
 */
import test from "node:test";
import assert from "node:assert/strict";
import module from "node:module";

import {installGlobals, makeContext, makeBar} from "./fixtures/context.js";

// 相对本文件定位，别用 cwd 相对路径：cwd 是插件根，解析出来会变成 test/test/…
const STUB_URL = new URL("./siyuan-stub.mjs", import.meta.url).href;
module.registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") {
            return {url: STUB_URL, shortCircuit: true};
        }
        return nextResolve(specifier, context);
    },
});

const {resetStub, messages} = await import("./siyuan-stub.mjs");
const {openSessionPicker} = await import("../src/ui/session-picker.js");

/** 查找器用到的全部文案键。用中文短句，断言时能直接看出是哪一条。 */
const LABELS = {
    pickerTitle: "查找会话",
    pickerPlaceholder: "搜索标题",
    keyboardHint: "方向键切换，Enter 打开",
    pickerAll: "全部",
    pickerRunning: "运行中",
    pickerUnread: "未读",
    pickerEmpty: "没有匹配的会话",
    pickerTotal: "共 ${count} 个结果",
    pickerLimited: "仅显示前 ${shown} 个",
    pickerIncomplete: "结果可能不完整",
    pickerRetry: "重新加载",
    pickerOpenManager: "打开会话管理",
    refreshing: "正在刷新…",
    refreshed: "已刷新",
    pickerRefreshPartial: "已更新，但列表不完整",
    pickerRefreshFailed: "刷新失败，下面是已有结果",
    pickerManagerOpening: "正在打开会话管理…",
    pickerManagerFailed: "没能打开会话管理，请重试",
    pickerManagerNoMenuBtn: "找不到会话管理入口",
    pickerManagerNoLayout: "面板还在展开",
    pickerManagerInvisible: "浮层不可见",
    pickerManagerNoPopup: "浮层没有出现",
    pickerManagerNotFound: "已打开，但没找到这个会话",
    panelNotOpen: "请先打开智能体面板",
};

function session(index, extra) {
    return Object.assign({
        id: "s" + index,
        title: "会话 " + index,
        updatedAt: 1000 + index,
        createdAt: 1,
        pinnedAt: 0,
        agentRunning: false,
    }, extra || {});
}

/**
 * 建一个能跑的最小上下文。
 *
 * refreshNow / openManager 用可控的 promise，测试自己决定什么时候 resolve，
 * 这样才能卡在「等待中」这个瞬间去断言按钮状态。
 */
function makeHarness(options) {
    const opts = options || {};
    const sessions = opts.sessions || [session(1), session(2)];
    const records = {refreshed: 0, opened: [], messages: []};
    const store = {
        sessions,
        activeId: opts.activeId === undefined ? "s1" : opts.activeId,
        lastFetch: {status: "complete"},
        isUnread: () => false,
        markRead: () => {},
    };
    const plugin = {
        L: LABELS,
        isPinned: () => false,
        openTab: () => {},
        queueSave: () => {},
        refreshNow: opts.refreshNow || (async () => {
            records.refreshed += 1;
            return {status: "complete", code: 0, total: sessions.length, complete: true};
        }),
    };
    const context = {
        plugin,
        store,
        switchTo: async () => true,
        openManager: opts.openManager || (async (id, extra) => {
            records.opened.push({id, options: extra});
            return {ok: true, fail: "", located: true, source: "picker"};
        }),
    };
    return {context, store, plugin, records};
}

/** 取两个动作按钮。 */
function actions(root) {
    return {
        retry: root.querySelector('[data-action="retry"]'),
        manager: root.querySelector('[data-action="manager"]'),
    };
}

function statusText(root) {
    return root.querySelector('[data-role="status"]').textContent;
}

/** 让挂起的 promise 链跑完。 */
function flush() {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

function withEnv(fn) {
    return async () => {
        const restore = installGlobals();
        resetStub();
        messages.length = 0;
        try {
            await fn();
        } finally {
            restore();
        }
    };
}

test("打开会话管理成功后才销毁查找器", withEnv(async () => {
    const harness = makeHarness();
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    actions(root).manager.click();
    // 还没等到结果：查找器不能消失。
    assert.equal(dialog.destroyed, false, "等待期间查找器必须还在");

    await flush();
    assert.equal(harness.records.opened.length, 1, "只调一次 openManager");
    assert.equal(harness.records.opened[0].id, "s1", "透传当前活动会话");
    assert.equal(harness.records.opened[0].options.source, "picker", "声明入口来源");
    assert.equal(dialog.destroyed, true, "成功之后才销毁");
}));

test("打开会话管理失败时保留查找器并显示原因", withEnv(async () => {
    const harness = makeHarness({
        openManager: async () => ({ok: false, fail: "no-layout", located: false, source: "picker"}),
    });
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    actions(root).manager.click();
    await flush();

    assert.equal(dialog.destroyed, false, "失败不能销毁查找器");
    assert.match(statusText(root), /面板还在展开/, "状态区说明卡在哪一步");
    assert.equal(actions(root).manager.disabled, false, "失败后按钮恢复可点");
    assert.equal(actions(root).retry.disabled, false, "另一个按钮也要恢复");
}));

test("等待期间两个动作按钮都被禁用，重复点击无效", withEnv(async () => {
    let release = null;
    const harness = makeHarness({
        openManager: () => new Promise((resolve) => {
            release = () => resolve({ok: true, fail: "", located: true, source: "picker"});
        }),
    });
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    actions(root).manager.click();
    assert.equal(actions(root).manager.disabled, true, "管理按钮禁用");
    assert.equal(actions(root).retry.disabled, true, "刷新按钮也禁用");
    assert.match(statusText(root), /正在打开会话管理/, "状态区显示进行中");

    // 再点一次：busy 拦住，不应该再调一次 openManager。
    actions(root).manager.click();
    assert.equal(harness.records.opened.length, 0, "重复点击不产生第二次调用");

    release();
    await flush();
    assert.equal(dialog.destroyed, true);
}));

test("等待期间用户关掉查找器后不再往 DOM 上写", withEnv(async () => {
    let release = null;
    const harness = makeHarness({
        openManager: () => new Promise((resolve) => {
            release = () => resolve({ok: false, fail: "no-popup", located: false, source: "picker"});
        }),
    });
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;
    const status = root.querySelector('[data-role="status"]');
    const before = status.textContent;

    actions(root).manager.click();
    await flush();
    const duringText = status.textContent;
    dialog.destroy();
    release();
    await flush();

    // 销毁后 textContent 停在进行中的那一刻，不应该出现失败文案。
    assert.equal(status.textContent, duringText);
    assert.doesNotMatch(status.textContent, /浮层没有出现/);
    assert.ok(before !== undefined);
}));

test("打开成功但没定位到目标会话时给出提示", withEnv(async () => {
    const harness = makeHarness({
        openManager: async () => ({ok: true, fail: "", located: false, source: "picker"}),
    });
    const dialog = openSessionPicker(harness.context);
    actions(dialog.element).manager.click();
    await flush();

    assert.equal(dialog.destroyed, true, "浮层开了就该关查找器");
    assert.equal(messages.length, 1, "额外提示一次");
    assert.match(messages[0], /没找到这个会话/);
}));

test("插件卸载导致的 aborted 静默处理", withEnv(async () => {
    const harness = makeHarness({
        openManager: async () => ({ok: false, fail: "aborted", located: false, source: "picker"}),
    });
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;
    actions(root).manager.click();
    await flush();

    assert.equal(dialog.destroyed, false, "不销毁");
    assert.equal(messages.length, 0, "不弹提示");
    assert.doesNotMatch(statusText(root), /没能打开/);
    assert.equal(actions(root).manager.disabled, false);
}));

test("重新加载等真实结果，超过 400ms 也不会提前重绘", withEnv(async () => {
    let release = null;
    const harness = makeHarness({
        refreshNow: () => new Promise((resolve) => {
            release = () => resolve({status: "complete", code: 0, total: 5, complete: true});
        }),
    });
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    actions(root).retry.click();
    assert.match(statusText(root), /正在刷新/, "立刻显示进行中");
    assert.equal(actions(root).retry.disabled, true);

    // 熬过 0.3.1 那个固定的 400ms 窗口，仍然必须是「正在刷新」。
    await new Promise((resolve) => setTimeout(resolve, 450));
    assert.match(statusText(root), /正在刷新/, "慢请求期间不能假装完成");

    release();
    await flush();
    assert.match(statusText(root), /已刷新/);
    assert.match(statusText(root), /共 2 个结果/, "用最新仓库重算结果数");
    assert.equal(actions(root).retry.disabled, false);
}));

test("重新加载部分成功与失败分别给不同反馈", withEnv(async () => {
    const partial = makeHarness({
        refreshNow: async () => ({status: "partial", code: 0, total: 2, complete: false}),
    });
    const dialogA = openSessionPicker(partial.context);
    actions(dialogA.element).retry.click();
    await flush();
    assert.match(statusText(dialogA.element), /列表不完整/);
    assert.equal(dialogA.destroyed, false, "部分成功不改打开状态");

    const failed = makeHarness({
        refreshNow: async () => ({status: "error", code: -1, total: 0, complete: false}),
    });
    const dialogB = openSessionPicker(failed.context);
    actions(dialogB.element).retry.click();
    await flush();
    assert.match(statusText(dialogB.element), /刷新失败/);
    // 已有结果仍然留在列表里，不是变成空列表。
    assert.ok(dialogB.element.querySelectorAll(".agent-tabs-picker__item").length > 0);
}));

test("refreshNow 抛异常时按失败处理，不冒泡成未处理拒绝", withEnv(async () => {
    const harness = makeHarness({
        refreshNow: async () => {
            throw new Error("boom");
        },
    });
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;
    actions(root).retry.click();
    await flush();

    assert.match(statusText(root), /刷新失败/);
    assert.equal(actions(root).retry.disabled, false);
}));

test("无匹配结果时也显示操作反馈，不被空态盖掉", withEnv(async () => {
    const harness = makeHarness({
        sessions: [],
        refreshNow: async () => ({status: "error", code: -1, total: 0, complete: false}),
    });
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;
    actions(root).retry.click();
    await flush();

    const text = statusText(root);
    assert.match(text, /刷新失败/, "失败信息必须保留");
    assert.match(text, /没有匹配的会话/, "空态也要说");
}));

test("并发触发刷新时只调一次 refreshNow", withEnv(async () => {
    let calls = 0;
    let release = null;
    const harness = makeHarness({
        refreshNow: () => {
            calls += 1;
            return new Promise((resolve) => {
                release = () => resolve({status: "complete", code: 0, total: 2, complete: true});
            });
        },
    });
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    actions(root).retry.click();
    actions(root).retry.click();
    actions(root).manager.click();
    assert.equal(calls, 1, "busy 期间不重复发起");
    assert.equal(harness.records.opened.length, 0, "刷新期间不打开会话管理");

    release();
    await flush();
    assert.equal(calls, 1);
}));

/* ---------- 标签栏一侧：refresh() 的结果与合并 ---------- */

/** 造一个仓库桩，每轮 fetch 交给用例控制何时 resolve。 */
function makeQueuedRepository() {
    const state = {calls: 0, pending: []};
    return {
        state,
        repository: {
            fetchAll: () => {
                state.calls += 1;
                return new Promise((resolve) => {
                    state.pending.push((payload) => resolve(Object.assign({
                        sessions: [], total: 0, pages: 1, complete: true, code: 0,
                        hasTotal: true, endedNaturally: true, stoppedEarly: false,
                    }, payload)));
                });
            },
            normalize: (list) => list,
        },
    };
}

test("refresh() 返回本轮结果，而不是 undefined", withEnv(async () => {
    const queue = makeQueuedRepository();
    const {context} = makeContext({repository: queue.repository});
    const bar = makeBar(context);

    const promise = bar.refresh();
    await flush();
    assert.equal(queue.state.calls, 1);
    queue.state.pending.shift()({sessions: [session(1)], total: 1, complete: true});

    const result = await promise;
    assert.equal(result.status, "complete", "完整成功要如实报告");
    assert.equal(result.complete, true);
    assert.equal(typeof result.at, "number", "带上本轮结束时间");
}));

test("已有刷新在跑时再调 refresh() 不另发请求，合并到同一次", withEnv(async () => {
    const queue = makeQueuedRepository();
    const {context} = makeContext({repository: queue.repository});
    const bar = makeBar(context);

    const first = bar.refresh();
    await flush();
    const second = bar.refresh();
    await flush();
    assert.equal(queue.state.calls, 1, "不能并发发两次请求");

    // 第一次结束时登记了补刷，所以还要再跑一轮，这里一起放行。
    queue.state.pending.shift()({sessions: [session(1)], total: 1, complete: true});
    await flush();
    queue.state.pending.shift()({sessions: [session(1)], total: 1, complete: true});

    const [a, b] = await Promise.all([first, second]);
    assert.equal(a.status, "complete");
    assert.equal(b.status, "complete", "后到的调用方也拿到真实结果，不是提前返回");
}));

test("失败的一轮如实返回 error，partial 与 error 分得开", withEnv(async () => {
    const queue = makeQueuedRepository();
    const {context} = makeContext({repository: queue.repository});
    const bar = makeBar(context);

    const promise = bar.refresh();
    await flush();
    queue.state.pending.shift()({sessions: [], total: 0, complete: false, code: -1, hasTotal: false});
    const failed = await promise;
    assert.equal(failed.status, "error", "一条都没拿到且接口报错，算 error");

    const second = bar.refresh();
    await flush();
    queue.state.pending.shift()({sessions: [session(1)], total: 5, complete: false, code: 0});
    const partial = await second;
    assert.equal(partial.status, "partial", "拿到一部分但没拿全，算 partial");
}));

/* ---------- 切换请求过期清理 ---------- */

test("切换请求超过一个轮询周期还没被确认时，自动收掉 pending", withEnv(async () => {
    const queue = makeQueuedRepository();
    const {context, store, plugin} = makeContext({
        repository: queue.repository,
        sessions: [session(1), session(2)],
    });
    const bar = makeBar(context);

    // 面板上确实开着会话 1，detectActiveId 能稳定读到它。
    // 不能留空：留空时 detectActiveId 会退到「用户点过的请求值」那一档，
    // 把 pending 自己当成当前会话返回，就绕过了过期判断。
    store.activeId = "s1";
    store.lastKnownSessionId = "s1";

    // 用户点了会话 2，但原生那边失败了，插件收不到任何通知。
    store.requestSwitch("s2");
    store.pendingSwitchAt = Date.now() - 60 * 1000;

    plugin.settings.pollInterval = 15;
    bar.resolveActive();

    assert.equal(store.pendingSwitchId, "", "过期的请求要清掉，页签不能一直半透明");
    assert.equal(store.pendingSwitchAt, 0);
    assert.equal(store.activeId, "s1", "当前会话还是原来那个");
}));

test("还没到一个轮询周期时先不动，避免误杀正常切换", withEnv(async () => {
    const queue = makeQueuedRepository();
    const {context, store, plugin} = makeContext({
        repository: queue.repository,
        sessions: [session(1), session(2)],
    });
    const bar = makeBar(context);

    store.activeId = "s1";
    store.lastKnownSessionId = "s1";

    store.requestSwitch("s2");
    plugin.settings.pollInterval = 60;
    bar.resolveActive();

    assert.equal(store.pendingSwitchId, "s2", "刚点下去还在路上，不能马上清掉");
}));

test("原生已经切到目标会话时，pending 不该被当成过期", withEnv(async () => {
    const queue = makeQueuedRepository();
    const {context, store, adapter} = makeContext({
        repository: queue.repository,
        sessions: [session(1), session(2)],
    });
    const bar = makeBar(context);

    store.activeId = "s1";
    store.lastKnownSessionId = "s1";
    store.requestSwitch("s2");
    store.pendingSwitchAt = Date.now() - 60 * 1000;
    adapter.instanceSessionId = () => "s2";

    bar.resolveActive();

    assert.equal(store.pendingSwitchId, "", "切换成功了，commitActive 会清掉它");
    assert.equal(store.activeId, "s2");
}));
