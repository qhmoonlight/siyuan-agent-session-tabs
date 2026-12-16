/**
 * 0.4.1 的回归测试：后台完成提醒与正文索引隐私默认策略。
 *
 * 分三组：
 *  1. 设置默认值与 0.4.0 的迁移；
 *  2. 标签栏在页面隐藏后只对「观察到运行中」的会话保底轮询；
 *  3. 完成后的提醒出口：后台走系统通知，前台/不支持/失败回退思源内提示。
 */
import test from "node:test";
import assert from "node:assert/strict";
import module from "node:module";

import {installGlobals, makeContext, makeBar, makeSession} from "./fixtures/context.js";
import {
    BACKGROUND_BACKOFF_STEPS,
    BACKGROUND_POLL_INTERVAL,
    DEFAULT_SETTINGS,
    POLL_BACKOFF_STEPS,
} from "../src/constants.js";
import {parseState} from "../src/state/storage.js";
import {createContentIndexStorage, entryPath, utf8Bytes} from "../src/state/content-index-storage.js";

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
const {default: AgentSessionTabs} = await import("../src/index.js");

/** 装好 DOM 桩，并在结束后还原全局 Notification（installGlobals 不碰它）。 */
function withEnv(fn) {
    return async () => {
        const restore = installGlobals();
        const hadNotification = Object.prototype.hasOwnProperty.call(globalThis, "Notification");
        const previousNotification = globalThis.Notification;
        try {
            await fn();
        } finally {
            if (hadNotification) {
                globalThis.Notification = previousNotification;
            } else {
                delete globalThis.Notification;
            }
            restore();
        }
    };
}

function makeDisk(seed) {
    const files = new Map(Object.entries(seed || {}));
    return {
        files,
        async loadData(name) {
            if (!files.has(name)) {
                throw new Error("not found: " + name);
            }
            return JSON.parse(files.get(name));
        },
        async saveData(name, value) {
            files.set(name, JSON.stringify(value));
            return true;
        },
        async removeData(name) {
            files.delete(name);
            return true;
        },
    };
}

function makeNotificationClass(permission) {
    return class FakeNotification {
        static permission = permission;

        static instances = [];

        static requests = 0;

        static async requestPermission() {
            this.requests += 1;
            this.permission = "granted";
            return "granted";
        }

        constructor(title, options) {
            this.title = title;
            this.options = options || {};
            this.closed = false;
            FakeNotification.instances.push(this);
        }

        close() {
            this.closed = true;
        }

        click() {
            if (typeof this.onclick === "function") {
                this.onclick();
            }
        }
    };
}

/** 只带 afterSync 需要的成员：store / settings / tabBar.isForeground / switchTo。 */
function makeHost(options) {
    const opts = options || {};
    const calls = {switched: [], completed: 0};
    const sessions = opts.sessions || {s1: {id: "s1", title: "会话一"}};
    return {
        calls,
        settings: Object.assign({}, DEFAULT_SETTINGS, opts.settings || {}),
        L: {completedToast: "「${title}」已运行完成", untitled: "未命名会话"},
        store: {
            activeId: opts.activeId || "",
            takeCompleted() {
                calls.completed += 1;
                return opts.completed || ["s1"];
            },
            get(id) {
                return sessions[id] || null;
            },
        },
        tabBar: {isForeground: () => opts.foreground !== false},
        switchTo(id) {
            calls.switched.push(id);
            return Promise.resolve();
        },
    };
}

/* ---------- 1. 默认值与迁移 ---------- */

test("0.4.1 默认隐私优先：正文索引默认不落盘，后台完成默认走系统通知", () => {
    assert.equal(DEFAULT_SETTINGS.persistContentIndex, false);
    assert.equal(DEFAULT_SETTINGS.completionNotify, "system");
    assert.equal(DEFAULT_SETTINGS.completionToast, true, "兼容字段要跟 completionNotify 保持一致");
});

test("旧设置迁移：completionToast 映射为 completionNotify，新装用户默认 system", () => {
    const off = parseState({settings: {completionToast: false}}).settings;
    assert.equal(off.completionNotify, "off");
    assert.equal(off.completionToast, false);

    const on = parseState({settings: {completionToast: true}}).settings;
    assert.equal(on.completionNotify, "system");
    assert.equal(on.completionToast, true);

    const explicit = parseState({settings: {completionToast: true, completionNotify: "toast"}}).settings;
    assert.equal(explicit.completionNotify, "toast", "新字段存在时以新字段为准");

    const fresh = parseState({settings: {}}).settings;
    assert.equal(fresh.completionNotify, "system");
    assert.equal(fresh.persistContentIndex, false);

    const invalid = parseState({settings: {completionNotify: "bogus"}}).settings;
    assert.equal(invalid.completionNotify, "system", "非法值回退默认");
});

/* ---------- 2. 后台保底轮询 ---------- */

test("页面隐藏后只对运行中的会话按 30 秒保底轮询，完成后停止，可见时恢复", withEnv(async () => {
    const context = makeContext({sessions: [makeSession(1, {agentRunning: true})]});
    const bar = makeBar(context);
    assert.equal(bar.isForeground(), true);
    assert.equal(bar.pollMillis(), 15000, "前台沿用用户设置的 15 秒");

    document.visibilityState = "hidden";
    assert.equal(bar.isForeground(), false);
    assert.equal(bar.pollMillis(), BACKGROUND_POLL_INTERVAL * 1000, "后台用 30 秒保底间隔");

    context.plugin.settings.pollInterval = 60;
    assert.equal(bar.pollMillis(), 60000, "用户设置比后台下限更长时尊重用户设置");

    bar.failStreak = 2;
    assert.equal(bar.pollMillis(), BACKGROUND_BACKOFF_STEPS[1] * 1000, "后台失败同样按退避拉长");

    context.plugin.settings.pollInterval = 15;
    assert.equal(bar.pollMillis(), Math.max(15000, BACKGROUND_BACKOFF_STEPS[1] * 1000));

    let refreshed = 0;
    bar.refresh = async () => {
        refreshed += 1;
        return {ok: true};
    };
    bar.failStreak = 0;
    await bar.tick();
    assert.equal(refreshed, 1, "隐藏时观察到运行中的会话要继续刷新");
    assert.notEqual(bar.timer, 0, "后台还要排下一次轮询");
    bar.stopPolling();

    context.store.sessions = [makeSession(1, {agentRunning: false})];
    assert.equal(bar.pollMillis(), null, "没有运行中的会话时不再排后台轮询");
    await bar.tick();
    assert.equal(refreshed, 1, "没有运行中的会话就不再后台刷新");
    assert.equal(bar.timer, 0);

    bar.schedule();
    assert.equal(bar.timer, 0, "后台且没有运行中的会话，schedule 不应设 timer");

    document.visibilityState = "visible";
    bar.onVisibilityChange();
    assert.notEqual(bar.timer, 0, "页面可见后恢复前台轮询");
    bar.stopPolling();
}));

test("前台退避仍沿用原有档位", withEnv(() => {
    const context = makeContext({sessions: [makeSession(1, {agentRunning: true})]});
    const bar = makeBar(context);
    bar.failStreak = 1;
    assert.equal(bar.pollMillis(), POLL_BACKOFF_STEPS[0] * 1000);
    bar.failStreak = 2;
    assert.equal(bar.pollMillis(), POLL_BACKOFF_STEPS[1] * 1000);
}));

/* ---------- 3. 提醒出口 ---------- */

test("后台完成时发系统通知，点击通知切到该会话", withEnv(() => {
    resetStub();
    const FakeNotification = makeNotificationClass("granted");
    globalThis.Notification = FakeNotification;
    const host = makeHost({foreground: false});

    AgentSessionTabs.prototype.afterSync.call(host);

    assert.equal(FakeNotification.instances.length, 1, "后台完成要发系统通知");
    const notice = FakeNotification.instances[0];
    assert.match(notice.title, /Agent Session Tabs/);
    assert.match(notice.options.body, /会话一/);
    assert.equal(messages.length, 0, "系统通知成功就不再重复弹思源内提示");

    notice.click();
    assert.deepEqual(host.calls.switched, ["s1"], "点击通知要切到完成的会话");
    assert.equal(notice.closed, true);
}));

test("系统通知被拒绝或环境不支持时回退为思源内提示", withEnv(() => {
    resetStub();
    globalThis.Notification = makeNotificationClass("denied");
    const host = makeHost({foreground: false});

    AgentSessionTabs.prototype.afterSync.call(host);
    assert.equal(globalThis.Notification.instances.length, 0, "未授权不能构造通知");
    assert.equal(messages.length, 1, "拿不到系统通知要回退思源内提示");
    assert.match(messages[0], /会话一/);

    resetStub();
    delete globalThis.Notification;
    AgentSessionTabs.prototype.afterSync.call(host);
    assert.equal(messages.length, 1, "没有 Notification 的环境同样回退");
}));

test("前台或 toast 模式只用思源内提示，不发系统通知", withEnv(() => {
    resetStub();
    const FakeNotification = makeNotificationClass("granted");
    globalThis.Notification = FakeNotification;

    AgentSessionTabs.prototype.afterSync.call(makeHost({foreground: true}));
    assert.equal(FakeNotification.instances.length, 0, "前台不弹系统通知");
    assert.equal(messages.length, 1);

    resetStub();
    AgentSessionTabs.prototype.afterSync.call(makeHost({foreground: false, settings: {completionNotify: "toast"}}));
    assert.equal(FakeNotification.instances.length, 0, "toast 模式不弹系统通知");
    assert.equal(messages.length, 1);
}));

test("关闭提醒时不弹任何提示，但仍取走完成记录，当前会话完成不提醒", withEnv(() => {
    resetStub();
    const FakeNotification = makeNotificationClass("granted");
    globalThis.Notification = FakeNotification;

    const offHost = makeHost({foreground: false, settings: {completionNotify: "off"}});
    AgentSessionTabs.prototype.afterSync.call(offHost);
    assert.equal(offHost.calls.completed, 1, "关掉提醒也要取走完成记录，避免以后一次性补弹");
    assert.equal(FakeNotification.instances.length, 0);
    assert.equal(messages.length, 0);

    const activeHost = makeHost({foreground: false, activeId: "s1"});
    AgentSessionTabs.prototype.afterSync.call(activeHost);
    assert.equal(FakeNotification.instances.length, 0, "当前正在看的会话不需要提醒");
    assert.equal(messages.length, 0);
}));

/* ---------- 4. 磁盘占用统计 ---------- */

test("磁盘占用按实际 UTF-8 字节统计，清除后归零", async () => {
    const disk = makeDisk();
    const storage = createContentIndexStorage({
        plugin: disk,
        isAlive: () => true,
        warn: () => {},
        budgetChars: 1000000,
        budgetEntries: 100,
    });

    const empty = await storage.diskStats();
    assert.deepEqual(
        {entries: empty.entries, chars: empty.chars, bytes: empty.bytes},
        {entries: 0, chars: 0, bytes: 0},
    );

    const segments = [{role: "user", text: "你好，女孩"}, {role: "assistant", text: "我在这里"}];
    assert.equal(await storage.upsert({id: "s1", updatedAt: 2000, revision: 1, segments}), true);

    const stats = await storage.diskStats();
    assert.equal(stats.entries, 1);
    assert.equal(stats.chars, "你好，女孩".length + "我在这里".length);
    assert.ok(stats.bytes > 0, "要统计条目文件的字节数");
    assert.ok(stats.totalBytes > stats.bytes, "总占用要含清单文件");
    assert.equal(stats.bytes, utf8Bytes(disk.files.get(entryPath("s1"))), "条目字节数按实际写入的 UTF-8 内容计算");

    assert.equal(await storage.clear(), true);
    const after = await storage.diskStats();
    assert.deepEqual(
        {entries: after.entries, chars: after.chars, bytes: after.bytes},
        {entries: 0, chars: 0, bytes: 0},
    );
    assert.equal(disk.files.size, 0, "清除后磁盘上不应留下索引文件");
});

test("0.4.0 旧清单缺少 bytes 时按条目文件补算占用", async () => {
    const record = {
        schemaVersion: 1,
        parserVersion: 1,
        id: "s1",
        updatedAt: 1000,
        revision: 1,
        chars: 4,
        segments: [{role: "user", text: "女孩买票"}],
    };
    const raw = JSON.stringify(record);
    const manifest = {
        schemaVersion: 1,
        parserVersion: 1,
        chars: 4,
        entries: [{id: "s1", updatedAt: 1000, revision: 1, chars: 4, segments: 1, lastUsed: 1000}],
    };
    const disk = makeDisk({
        "agent-session-content-v1/manifest.json": JSON.stringify(manifest),
        [entryPath("s1")]: raw,
    });
    const storage = createContentIndexStorage({
        plugin: disk,
        isAlive: () => true,
        warn: () => {},
        budgetChars: 1000000,
        budgetEntries: 100,
    });

    const stats = await storage.diskStats();
    assert.equal(stats.entries, 1);
    assert.equal(stats.bytes, utf8Bytes(raw), "旧条目要补算真实字节数");
    assert.ok(stats.totalBytes > stats.bytes);

    const repaired = JSON.parse(disk.files.get("agent-session-content-v1/manifest.json"));
    assert.equal(repaired.bytes, utf8Bytes(raw), "补算结果写回清单，下次不用再读条目");
    assert.equal(repaired.entries[0].bytes, utf8Bytes(raw));

    const again = await storage.diskStats();
    assert.equal(again.bytes, stats.bytes);
});
