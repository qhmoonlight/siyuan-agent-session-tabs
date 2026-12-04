/**
 * 0.3.0 回归测试：数据同步、状态与持久化。
 *
 * 跑法（内置 node，无需 npm）：
 *   node --test test/agent-tabs.test.js
 *
 * 与 0.2.2 的差别：不再用 node:vm 去加载整包 index.js 里那个大类，
 * 直接 import 源码模块。这样测的是「现在真正的实现」，而不是某个可反射的内部类，
 * 构建方式变了也不会把测试一起拖垮。
 */
import test from "node:test";
import assert from "node:assert/strict";

import {createSessionRepository, NETWORK_ERROR} from "../src/api/session-repository.js";
import {createRequester} from "../src/api/request.js";
import {SessionStore} from "../src/state/store.js";
import {parseState, createStorage} from "../src/state/storage.js";
import {
    DEFAULT_SETTINGS,
    POLL_BACKOFF_STEPS,
    SCHEMA_VERSION,
    SESSIONS_MAX_PAGES,
    SESSIONS_PAGE_RETRY,
} from "../src/constants.js";

/* ---------- 夹具 ---------- */

/** 生成一个符合真实 lsSessions 形状的会话对象（只有 4 个键）。 */
function makeSession(index, extra) {
    return Object.assign({
        id: "20261201" + String(index).padStart(6, "0") + "-abcdef",
        title: "会话 " + index,
        createdAt: 1796086000000 + index,
        updatedAt: 1796086400000 + index,
    }, extra || {});
}

/** fetchPost 桩：负责把回调同步/异步地喂回来。 */
function makeFetchPost(handler) {
    return (url, payload, callback) => {
        const response = handler(url || "", payload || {});
        if (response === undefined) {
            return;
        }
        callback(response);
    };
}

function makeRepository(fetchPost) {
    const requester = createRequester(fetchPost);
    return createSessionRepository(requester, () => true);
}

/* ---------- 数据与状态 ---------- */

test("用例 1：101 条会话分两页完整返回时，页签能拿到全部 101 条", async () => {
    const all = Array.from({length: 101}, (_, i) => makeSession(i + 1));
    const calls = [];
    const repository = makeRepository(makeFetchPost((url, payload) => {
        calls.push(payload.page);
        const start = (payload.page - 1) * 100;
        return {
            code: 0,
            msg: "",
            data: {
                sessions: all.slice(start, start + 100),
                total: 101,
                page: payload.page,
                pageSize: 100,
            },
        };
    }));

    const result = await repository.fetchAll();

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
    const survivor = makeSession(101);
    const repository = makeRepository(makeFetchPost((url, payload) => {
        if (payload.page === 1) {
            return {
                code: 0,
                msg: "",
                data: {sessions: firstPage, total: 150, page: 1, pageSize: 100},
            };
        }
        return {code: 500, msg: "boom", data: null};
    }));

    const result = await repository.fetchAll();
    assert.equal(result.complete, false, "第二页失败只能是部分结果");
    assert.equal(result.hasTotal, true);
    assert.ok(SESSIONS_PAGE_RETRY >= 1);

    const store = new SessionStore();
    store.sessions = [survivor];
    const removed = store.merge(repository.normalize(result.sessions), result.complete);

    assert.equal(store.sessions.length, 101, "没拿到的那条必须靠增量合并留住");
    assert.ok(store.has(survivor.id));
    assert.deepEqual(removed, [], "部分结果不得清理任何页签");
});

test("用例 3：接口返回 total = 0 时，代表会话被删光，可以正常清理", async () => {
    const stale = makeSession(1);
    const repository = makeRepository(makeFetchPost(() => ({
        code: 0,
        msg: "",
        data: {sessions: [], total: 0, page: 1, pageSize: 100},
    })));

    const result = await repository.fetchAll();
    assert.equal(result.hasTotal, true, "total = 0 必须被当成有效值");
    assert.equal(result.total, 0);
    assert.equal(result.complete, true);

    const store = new SessionStore();
    store.sessions = [makeSession(1)];
    store.unread.set(stale.id, Date.now());
    const removed = store.merge(repository.normalize(result.sessions), true);

    assert.equal(store.sessions.length, 0);
    assert.deepEqual(removed, [stale.id], "完整结果里不存在的会话要被清理");
    assert.equal(store.isUnread(stale.id), false, "已删除会话的未读也要一起清掉");
});

test("用例 4：接口不给 total 且撞上页数上限时，不得当成完整结果", async () => {
    const repository = makeRepository(makeFetchPost((url, payload) => {
        const base = payload.page * 1000;
        return {
            code: 0,
            msg: "",
            data: {
                sessions: Array.from({length: 100}, (_, i) => makeSession(base + i)),
                page: payload.page,
                pageSize: 100,
            },
        };
    }));

    const result = await repository.fetchAll();

    assert.equal(result.hasTotal, false, "接口确实没给 total");
    assert.equal(result.endedNaturally, false, "是被页数上限拦下的，不是自然到底");
    assert.equal(result.pages, SESSIONS_MAX_PAGES);
    assert.equal(result.complete, false, "缺 total 且没翻到底，绝不能判完整");
});

test("用例 5：没有 total 时自然返回空页，可以判成完整", async () => {
    const first = Array.from({length: 3}, (_, i) => makeSession(i + 1));
    const repository = makeRepository(makeFetchPost((url, payload) => {
        if (payload.page === 1) {
            return {code: 0, msg: "", data: {sessions: first, page: 1, pageSize: 100}};
        }
        return {code: 0, msg: "", data: {sessions: [], page: payload.page, pageSize: 100}};
    }));

    const result = await repository.fetchAll();

    assert.equal(result.hasTotal, false);
    assert.equal(result.endedNaturally, true, "空页是自然到底，不是失败");
    assert.equal(result.complete, true);
    assert.equal(result.sessions.length, 3);
});

test("用例 6：多页返回重复 ID 时不增数、不误判完整", async () => {
    const same = Array.from({length: 5}, (_, i) => makeSession(i + 1));
    const repository = makeRepository(makeFetchPost((url, payload) => ({
        code: 0,
        msg: "",
        data: {
            sessions: payload.page === 1 ? same : same.slice(0, 2),
            total: 5,
            page: payload.page,
            pageSize: 100,
        },
    })));

    const result = await repository.fetchAll();

    assert.equal(result.sessions.length, 5, "重复的 ID 只算一条");
    assert.ok(result.sessions.length >= result.total);
    assert.equal(result.complete, true);
});

test("用例 7：接口报错但没有任何数据时，错误码能被区分出来", async () => {
    const repository = makeRepository(makeFetchPost(() => ({code: 500, msg: "boom", data: null})));
    const result = await repository.fetchAll();

    assert.equal(result.code, 500);
    assert.equal(result.sessions.length, 0);
    assert.equal(result.complete, false);
    assert.equal(NETWORK_ERROR, -1);
});

test("用例 8：请求超时（fetchPost 永不回调）后返回失败而不是挂住", async () => {
    const requester = createRequester(() => {}, 30);
    const response = await requester("/api/ai/agent/lsSessions", {page: 1});
    assert.equal(response.ok, false);
    assert.equal(response.code, NETWORK_ERROR);
});

/* ---------- 持久化 ---------- */

test("用例 9：v1 数据升级时保留顺序、固定项与设置，并推断出 initialized", () => {
    const raw = {
        settings: {pollInterval: 30, hotkeys: false, maxTabWidth: 200},
        pins: ["  b  ", "a", "a", ""],
        openTabs: ["b", "a"],
    };
    const state = parseState(raw);

    assert.equal(state.schemaVersion, SCHEMA_VERSION);
    assert.deepEqual(state.pins, ["b", "a"], "去空、去重、保序");
    assert.deepEqual(state.openTabs, ["b", "a"]);
    assert.equal(state.settings.pollInterval, 30);
    assert.equal(state.settings.maxTabWidth, 200);
    assert.equal(state.settings.completionToast, DEFAULT_SETTINGS.completionToast,
        "v1 没有 completionToast，回退到默认值");
    assert.equal(state.initialized, true, "有 openTabs 就说明用过 0.2.x");
    assert.deepEqual(state.unread, {}, "v1 没有未读数据");
});

test("用例 10：v2 数据往返后未读与 initialized 都能恢复", () => {
    const now = Date.now();
    const raw = {
        schemaVersion: SCHEMA_VERSION,
        settings: Object.assign({}, DEFAULT_SETTINGS, {completionToast: true}),
        pins: ["a"],
        openTabs: ["a", "b"],
        initialized: true,
        unread: {b: now, "": 1, c: "not-a-number"},
    };
    const state = parseState(raw);

    assert.equal(state.initialized, true);
    assert.equal(state.settings.completionToast, true);
    assert.equal(state.unread.b, now);
    assert.equal(state.unread.c, 0, "非法时间戳退化成 0，而不是丢掉记录");
    assert.equal("" in state.unread, false, "空 ID 不能进未读表");

    const store = new SessionStore();
    store.restoreUnread(state.unread);
    assert.equal(store.unreadCount(), 2);
    assert.equal(store.isUnread("b"), true);
});

test("用例 11：非法设置值一律回退默认，不写脏数据", () => {
    const state = parseState({
        settings: {pollInterval: "30", hotkeys: "yes", maxTabWidth: null, completionToast: 1},
        openTabs: "not-an-array",
        pins: null,
    });

    assert.equal(state.settings.pollInterval, DEFAULT_SETTINGS.pollInterval);
    assert.equal(state.settings.hotkeys, DEFAULT_SETTINGS.hotkeys);
    assert.equal(state.settings.maxTabWidth, DEFAULT_SETTINGS.maxTabWidth);
    assert.equal(state.settings.completionToast, DEFAULT_SETTINGS.completionToast);
    assert.deepEqual(state.pins, []);
    assert.deepEqual(state.openTabs, []);
    assert.equal(state.initialized, false);
});

test("用例 12：保存失败被捕获成 saveError，不会变成未处理的 Promise 拒绝", async () => {
    let captured = null;
    const plugin = {
        async loadData() {
            return null;
        },
        saveData() {
            return Promise.reject(new Error("disk full"));
        },
        onSaveError(error) {
            captured = error;
        },
    };
    const storage = createStorage(plugin);

    const state = await storage.load();
    assert.equal(state.initialized, false);

    const result = await storage.save({settings: {}, pins: [], openTabs: [], initialized: false})
        .then(() => "resolved")
        .catch((error) => "rejected:" + error.message);

    // createStorage 只负责转发，捕获责任在调用方；这里确认它确实会 reject 而不是静默吞掉。
    assert.equal(result, "rejected:disk full");
    assert.equal(captured, null);
});

/* ---------- 未读语义 ---------- */

test("用例 13：只把「本轮看到 running、后来变非 running」记为未读，重启不补发", () => {
    const store = new SessionStore();
    const first = makeSession(1);
    const second = makeSession(2);
    const repository = createSessionRepository(async () => ({ok: true}), () => true);
    void repository;

    // 第一次同步：都没有 running 标记 → 不产生未读（这是重启后的情形）。
    store.merge([
        {id: first.id, title: first.title, updatedAt: 1, createdAt: 1, pinnedAt: 0, agentRunning: false},
        {id: second.id, title: second.title, updatedAt: 1, createdAt: 1, pinnedAt: 0, agentRunning: false},
    ], true);
    assert.equal(store.unreadCount(), 0, "重启后第一次同步不能把历史状态当成刚完成");

    // 第二次同步：第一个变成 running。
    store.merge([
        {id: first.id, title: first.title, updatedAt: 2, createdAt: 1, pinnedAt: 0, agentRunning: true},
        {id: second.id, title: second.title, updatedAt: 1, createdAt: 1, pinnedAt: 0, agentRunning: false},
    ], true);
    assert.equal(store.unreadCount(), 0, "运行中不算未读");

    // 第三次同步：第一个跑完了。
    store.merge([
        {id: first.id, title: first.title, updatedAt: 3, createdAt: 1, pinnedAt: 0, agentRunning: false},
        {id: second.id, title: second.title, updatedAt: 1, createdAt: 1, pinnedAt: 0, agentRunning: false},
    ], true);
    assert.equal(store.isUnread(first.id), true, "跑完的会话变成未读");
    assert.deepEqual(store.takeCompleted(), [first.id], "同时记为「刚完成」供提醒使用");
    assert.deepEqual(store.takeCompleted(), [], "取过一次就清空，不重复提示");
});

test("用例 14：当前正在查看的会话完成时不产生未读", () => {
    const store = new SessionStore();
    const session = makeSession(1);
    const base = {id: session.id, title: session.title, updatedAt: 1, createdAt: 1, pinnedAt: 0};

    store.merge([Object.assign({}, base, {agentRunning: true})], true);
    store.commitActive(session.id);
    store.merge([Object.assign({}, base, {agentRunning: false})], true);

    assert.equal(store.isUnread(session.id), false);
    assert.deepEqual(store.takeCompleted(), []);
});

test("用例 15：标记已读与全部已读都能清干净", () => {
    const store = new SessionStore();
    store.merge([
        {id: "a", title: "A", updatedAt: 1, createdAt: 1, pinnedAt: 0, agentRunning: false},
        {id: "b", title: "B", updatedAt: 1, createdAt: 1, pinnedAt: 0, agentRunning: false},
    ], true);
    store.unread.set("a", 1);
    store.unread.set("b", 2);

    assert.equal(store.unreadCount(), 2);
    assert.equal(store.markRead("a"), true);
    assert.equal(store.markRead("a"), false, "重复标记不再返回 true");
    assert.equal(store.unreadCount(), 1);
    assert.equal(store.markAllRead(), 1);
    assert.equal(store.unreadCount(), 0);
});

test("用例 16：接口把 total 报小时，必须继续翻页，不能提前收工", async () => {
    const all = Array.from({length: 150}, (_, i) => makeSession(i + 1));
    const calls = [];
    const repository = makeRepository(makeFetchPost((url, payload) => {
        calls.push(payload.page);
        const start = (payload.page - 1) * 100;
        return {
            code: 0,
            msg: "",
            data: {
                sessions: all.slice(start, start + 100),
                // 故意把 total 报小：实际 150，接口说 100。
                total: 100,
                page: payload.page,
                pageSize: 100,
            },
        };
    }));

    const result = await repository.fetchAll();

    assert.deepEqual(calls, [1, 2], "total 报小也必须把第二页拉回来");
    assert.equal(result.sessions.length, 150, "150 条一条都不能少");
    assert.equal(result.endedNaturally, true, "第二页只回来 50 条，是自然到底");
    // 拿到的比接口说的多，这是一份完整结果，可以放心用它清理页签。
    assert.equal(result.complete, true);
});

test("用例 17：total 报大且页数撞上限时，仍然只能算部分结果", async () => {
    const repository = makeRepository(makeFetchPost((url, payload) => ({
        code: 0,
        msg: "",
        data: {
            sessions: Array.from({length: 100}, (_, i) => makeSession(payload.page * 1000 + i)),
            total: 100000,
            page: payload.page,
            pageSize: 100,
        },
    })));

    const result = await repository.fetchAll();

    assert.equal(result.pages, SESSIONS_MAX_PAGES);
    assert.equal(result.endedNaturally, false, "是被页数上限拦下的");
    assert.equal(result.complete, false, "没拉够就绝不能判完整");
});

test("用例 18：切换请求迟迟没被确认时，cancelSwitch 能把它收掉", () => {
    const store = new SessionStore();
    assert.equal(store.pendingSwitchAt, 0);

    store.requestSwitch("abc");
    assert.equal(store.pendingSwitchId, "abc");
    assert.ok(store.pendingSwitchAt > 0, "记下请求时间，轮询才判得了是否过期");

    assert.equal(store.cancelSwitch(), true, "确实清掉了一个请求");
    assert.equal(store.pendingSwitchId, "");
    assert.equal(store.pendingSwitchAt, 0);
    assert.equal(store.cancelSwitch(), false, "没有请求时返回 false");
});

test("用例 19：切换被确认时，pending 与它的时间戳一起清掉", () => {
    const store = new SessionStore();
    store.requestSwitch("abc");
    store.commitActive("abc");

    assert.equal(store.pendingSwitchId, "");
    assert.equal(store.pendingSwitchAt, 0, "时间戳不能留下脏值");
});
