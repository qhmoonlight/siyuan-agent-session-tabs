/**
 * 0.6.0 更新回归测试：
 * 1. 索引最近写入时间；
 * 2. searchScope 默认值与旧存储迁移；
 * 3. 扩展范围读取工具输出与附件名，默认范围不变；
 * 4. 扩展范围切换的二次确认；
 * 5. 查找器固定状态、时间范围与现有筛选的组合；
 * 6. 范围切换时清理旧索引；
 * 7. 中英文与回退文案键集合一致。
 */
import test from "node:test";
import assert from "node:assert/strict";
import module from "node:module";
import {readFileSync} from "node:fs";

import {installGlobals} from "./fixtures/context.js";
import {DEFAULT_SETTINGS, SCHEMA_VERSION} from "../src/constants.js";
import {parseState} from "../src/state/storage.js";
import {FALLBACK_LABELS} from "../src/utils/labels.js";
import {extractSegments, createContentRepository} from "../src/api/content-repository.js";
import {
    CONTENT_MANIFEST_NAME,
    createContentIndexStorage,
    entryPath,
} from "../src/state/content-index-storage.js";
import {createContentIndex} from "../src/search/content-index.js";

const STUB_URL = new URL("./siyuan-stub.mjs", import.meta.url).href;
module.registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") {
            return {url: STUB_URL, shortCircuit: true};
        }
        return nextResolve(specifier, context);
    },
});

const {resetStub, dialogs} = await import("./siyuan-stub.mjs");
const {openSettingsDialog} = await import("../src/ui/settings.js");
const {openSessionPicker} = await import("../src/ui/session-picker.js");

function withEnv(fn) {
    return async () => {
        const restore = installGlobals();
        resetStub();
        try {
            await fn();
        } finally {
            restore();
        }
    };
}

function tick(ms = 0) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function makePlugin(overrides) {
    return Object.assign({
        name: "siyuan-agent-session-tabs",
        L: FALLBACK_LABELS,
        settings: Object.assign({}, DEFAULT_SETTINGS),
        queueSave() {},
        isAlive: () => true,
        contentIndex: null,
    }, overrides || {});
}

function changeSelect(root, selector, value) {
    const element = root.querySelector(selector);
    assert.ok(element, "找不到控件 " + selector);
    element.value = value;
    element.dispatchEvent({type: "change"});
    return element;
}

function formatTime(timestamp) {
    const date = new Date(timestamp);
    const pad = (number) => String(number).padStart(2, "0");
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
        " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
}

/* ---------- 1. 索引最近写入时间 ---------- */

function makeStoragePlugin(seed) {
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
            if (!files.has(name)) {
                throw new Error("not found: " + name);
            }
            files.delete(name);
            return true;
        },
    };
}

function makeStorage(plugin) {
    return createContentIndexStorage({
        plugin,
        isAlive: () => true,
        warn: () => {},
        budgetChars: 1000000,
        budgetEntries: 500,
    });
}

test("写入正文索引后清单与 diskStats 的最近写入时间更新", async () => {
    const plugin = makeStoragePlugin();
    const storage = makeStorage(plugin);

    const before = await storage.diskStats();
    assert.equal(before.lastWriteAt, 0, "从未写入时时间为 0");

    await storage.upsert({id: "s1", updatedAt: 10, revision: 1, segments: [{role: "user", text: "部署检查"}]});
    const first = await storage.diskStats();
    assert.ok(first.lastWriteAt > 0, "写入后应有时间");
    const manifest = JSON.parse(plugin.files.get(CONTENT_MANIFEST_NAME));
    assert.equal(manifest.lastWriteAt, first.lastWriteAt, "时间要真正写进清单，重启后还能读回");

    await tick(15);
    await storage.upsert({id: "s2", updatedAt: 20, revision: 1, segments: [{role: "user", text: "第二段"}]});
    const second = await storage.diskStats();
    assert.ok(second.lastWriteAt > first.lastWriteAt, "再次写入后时间要前进");
});

test("设置页显示最近一次写入时间，并区分未写入与读取失败", withEnv(async () => {
    const timestamp = new Date(2026, 11, 30, 9, 5, 0).getTime();
    const cases = [
        {
            stats: {available: true, entries: 1, chars: 2, bytes: 3, totalBytes: 4, lastWriteAt: timestamp},
            expected: formatTime(timestamp),
        },
        {
            stats: {available: true, entries: 0, chars: 0, bytes: 0, totalBytes: 0, lastWriteAt: 0},
            expected: FALLBACK_LABELS.contentIndexUpdatedNone,
        },
        {
            stats: {available: false},
            expected: FALLBACK_LABELS.contentIndexUpdatedFailed,
        },
    ];

    for (const item of cases) {
        resetStub();
        const plugin = makePlugin({
            contentIndex: {diskStats: async () => item.stats, resetScope: async () => true},
        });
        const dialog = openSettingsDialog(plugin);
        await tick(10);
        const box = dialog.element.querySelector('[data-role="content-updated"]');
        assert.equal(box.textContent, item.expected);
        dialog.destroy();
    }
}));

/* ---------- 2. searchScope 默认值与迁移 ---------- */

test("0.5.2 存储升级后 searchScope 默认仍为正文范围", () => {
    const oldState = parseState({
        schemaVersion: SCHEMA_VERSION,
        settings: {pollInterval: 15, contentScanLimit: 60, persistContentIndex: false},
        pins: [],
        openTabs: [],
        initialized: true,
        unread: {},
    });
    assert.equal(oldState.settings.searchScope, "text", "旧存储没有该字段时保持原行为");

    const extended = parseState({
        schemaVersion: SCHEMA_VERSION,
        settings: {searchScope: "extended"},
        pins: [],
        openTabs: [],
        initialized: true,
        unread: {},
    });
    assert.equal(extended.settings.searchScope, "extended", "已保存的扩展范围要保留");

    const dirty = parseState({
        schemaVersion: SCHEMA_VERSION,
        settings: {searchScope: "everything"},
        pins: [],
        openTabs: [],
        initialized: true,
        unread: {},
    });
    assert.equal(dirty.settings.searchScope, "text", "未知值回退默认，不能意外扩大读取范围");
});

/* ---------- 3. 扩展范围读取工具输出与附件名 ---------- */

const EXTENDED_PAYLOAD = {
    revision: 3,
    updatedAt: 1700000000000,
    entries: [
        {
            type: "user",
            content: "看看这张图",
            blockHTML: '<p><img src="assets/架构 图.png?x=1"></p>',
        },
        {
            type: "assistant",
            content: "已经看完",
            toolCalls: [
                {name: "readFile", arguments: "不该索引的参数", result: "工具输出：部署完成"},
                {name: "noResult", result: {nested: true}},
            ],
        },
        {type: "thinking", content: "思考过程"},
    ],
};

test("默认范围只读正文，不读工具输出与附件名", () => {
    const result = extractSegments(EXTENDED_PAYLOAD);
    assert.deepEqual(result.segments.map((item) => [item.role, item.text]), [
        ["user", "看看这张图"],
        ["assistant", "已经看完"],
    ]);
});

test("扩展范围额外读取工具输出与附件名，但不读工具参数", () => {
    const result = extractSegments(EXTENDED_PAYLOAD, "extended");
    const texts = result.segments.map((item) => item.text);
    assert.ok(texts.includes("工具输出：部署完成"), "工具输出要进扩展索引");
    assert.ok(texts.includes("架构 图.png"), "附件名要进扩展索引");
    assert.equal(texts.some((text) => text.includes("不该索引的参数")), false, "工具参数不在范围内");
    assert.equal(texts.some((text) => text.includes("思考过程")), false, "思考过程不进索引");
});

test("正文仓库按当前范围读取，显式 scope 优先", async () => {
    let currentScope = "text";
    const calls = [];
    const repository = createContentRepository(async (url, payload) => {
        calls.push(payload.id);
        return {ok: true, data: EXTENDED_PAYLOAD};
    }, () => true, () => currentScope);

    const textResult = await repository.fetch("s1");
    assert.equal(textResult.segments.some((item) => item.text.includes("工具输出")), false);

    currentScope = "extended";
    const extendedResult = await repository.fetch("s2");
    assert.ok(extendedResult.segments.some((item) => item.text.includes("工具输出")));

    const explicitText = await repository.fetch("s3", "text");
    assert.equal(explicitText.segments.some((item) => item.text.includes("工具输出")), false);
    assert.deepEqual(calls, ["s1", "s2", "s3"]);
});

/* ---------- 4. 扩展范围切换的二次确认 ---------- */

test("切换到扩展范围时未确认不生效，确认后才生效并清理旧索引", withEnv(async () => {
    let resets = 0;
    const saves = [];
    const plugin = makePlugin({
        contentIndex: {
            diskStats: async () => ({available: true, entries: 0, chars: 0, bytes: 0, totalBytes: 0, lastWriteAt: 0}),
            resetScope: async () => {
                resets += 1;
                return true;
            },
        },
        queueSave: (immediate) => saves.push(immediate),
    });
    const dialog = openSettingsDialog(plugin);
    await tick(10);
    const root = dialog.element;
    const select = root.querySelector('[data-setting="searchScope"]');

    changeSelect(root, '[data-setting="searchScope"]', "extended");
    await tick(10);
    assert.equal(dialogs.length, 2, "切换前必须弹确认框");
    dialogs[1].element.querySelector('[data-action="cancel"]').click();
    await tick(10);
    assert.equal(plugin.settings.searchScope, "text", "取消后设置不变");
    assert.equal(select.value, "text", "取消后选择框回到原值");
    assert.equal(resets, 0);
    assert.equal(saves.length, 0);

    changeSelect(root, '[data-setting="searchScope"]', "extended");
    await tick(10);
    dialogs[2].element.querySelector('[data-action="ok"]').click();
    await tick(20);
    assert.equal(plugin.settings.searchScope, "extended", "确认后才写入设置");
    assert.equal(select.value, "extended");
    assert.equal(resets, 1, "切换范围后要清理旧索引");
    assert.deepEqual(saves, [true]);
    dialog.destroy();
}));

test("从扩展范围切回正文范围不弹确认框", withEnv(async () => {
    const plugin = makePlugin({
        settings: Object.assign({}, DEFAULT_SETTINGS, {searchScope: "extended"}),
        contentIndex: {
            diskStats: async () => ({available: true, entries: 0, chars: 0, bytes: 0, totalBytes: 0, lastWriteAt: 0}),
            resetScope: async () => true,
        },
    });
    const dialog = openSettingsDialog(plugin);
    await tick(10);
    changeSelect(dialog.element, '[data-setting="searchScope"]', "text");
    await tick(20);
    assert.equal(dialogs.length, 1, "收窄范围不需要确认");
    assert.equal(plugin.settings.searchScope, "text");
    dialog.destroy();
}));

/* ---------- 5. 固定状态与时间范围筛选 ---------- */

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

function makePickerHarness(options) {
    const opts = options || {};
    const sessions = opts.sessions || [];
    const unread = new Set(opts.unread || []);
    const pinned = new Set(opts.pinned || []);
    const store = {
        sessions,
        activeId: "",
        lastFetch: {status: "complete", complete: true},
        isUnread: (id) => unread.has(id),
        markRead: () => {},
    };
    const plugin = {
        L: FALLBACK_LABELS,
        isPinned: (id) => pinned.has(id),
        openTab: () => {},
        queueSave: () => {},
        warn: () => {},
    };
    return {
        context: {
            plugin,
            store,
            contentIndex: null,
            switchTo: async () => true,
            openManager: async () => ({ok: true, fail: "", located: true, source: "picker"}),
        },
        store,
        plugin,
    };
}

function visibleIds(root) {
    return Array.from(root.querySelectorAll(".agent-tabs-picker__item"))
        .map((item) => item.getAttribute("data-id"));
}

test("固定状态筛选：已固定与未固定", withEnv(async () => {
    const harness = makePickerHarness({
        sessions: [
            session(1, {title: "原生固定"}),
            session(2, {title: "会话固定", pinnedAt: 123}),
            session(3, {title: "未固定"}),
        ],
        pinned: ["s1"],
    });
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;
    const select = root.querySelector('[data-role="pin-filter"]');

    changeSelect(root, '[data-role="pin-filter"]', "pinned");
    assert.deepEqual(visibleIds(root), ["s2", "s1"], "原生固定与本地固定都算已固定");
    assert.equal(select.value, "pinned");

    changeSelect(root, '[data-role="pin-filter"]', "unpinned");
    assert.deepEqual(visibleIds(root), ["s3"]);
    dialog.destroy();
}));

test("时间范围筛选：今天、近 7 天、近 30 天", withEnv(async () => {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const harness = makePickerHarness({
        sessions: [
            session(1, {title: "今天", updatedAt: now}),
            session(2, {title: "三天前", updatedAt: now - 3 * day}),
            session(3, {title: "二十天前", updatedAt: now - 20 * day}),
            session(4, {title: "四十天前", updatedAt: now - 40 * day}),
        ],
    });
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    changeSelect(root, '[data-role="time-filter"]', "today");
    assert.deepEqual(visibleIds(root), ["s1"]);

    changeSelect(root, '[data-role="time-filter"]', "week");
    assert.deepEqual(visibleIds(root), ["s1", "s2"]);

    changeSelect(root, '[data-role="time-filter"]', "month");
    assert.deepEqual(visibleIds(root), ["s1", "s2", "s3"]);

    changeSelect(root, '[data-role="time-filter"]', "all");
    assert.equal(visibleIds(root).length, 4);
    dialog.destroy();
}));

test("运行状态与未读筛选各自生效", withEnv(async () => {
    const harness = makePickerHarness({
        sessions: [
            session(1, {title: "运行中未读", agentRunning: true}),
            session(2, {title: "已读", agentRunning: true}),
            session(3, {title: "未读未运行", agentRunning: false}),
        ],
        unread: ["s1", "s3"],
    });
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    root.querySelector('[data-filter="running"]').click();
    assert.deepEqual(visibleIds(root), ["s2", "s1"]);

    root.querySelector('[data-filter="unread"]').click();
    assert.deepEqual(visibleIds(root), ["s3", "s1"]);
    dialog.destroy();
}));

test("运行状态、未读、固定状态、时间范围四种筛选可组合", withEnv(async () => {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const harness = makePickerHarness({
        sessions: [
            session(1, {title: "全中", agentRunning: true, updatedAt: now}),
            session(2, {title: "昨天", agentRunning: true, updatedAt: now - day}),
            session(3, {title: "已读", agentRunning: true, updatedAt: now}),
            session(4, {title: "未固定", agentRunning: true, updatedAt: now}),
            session(5, {title: "未运行", agentRunning: false, updatedAt: now}),
        ],
        unread: ["s1", "s2", "s4", "s5"],
        pinned: ["s1", "s2", "s3", "s5"],
    });
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    root.querySelector('[data-filter="running"]').click();
    changeSelect(root, '[data-role="pin-filter"]', "pinned");
    changeSelect(root, '[data-role="time-filter"]', "today");
    assert.deepEqual(visibleIds(root), ["s1", "s3"], "运行 + 固定 + 今天要同时满足");

    root.querySelector('[data-filter="unread"]').click();
    assert.deepEqual(visibleIds(root), ["s1", "s5"], "未读 + 固定 + 今天要同时满足");
    dialog.destroy();
}));

/* ---------- 6. 范围切换清理旧索引 ---------- */

test("范围切换清理内存、磁盘与在途请求，旧范围结果不会混入", async () => {
    const plugin = makeStoragePlugin();
    const storage = makeStorage(plugin);
    await storage.upsert({
        id: "s1",
        updatedAt: 10,
        revision: 1,
        scope: "extended",
        segments: [{role: "user", text: "扩展部署"}],
    });
    assert.ok(plugin.files.has(entryPath("s1")));

    let scope = "text";
    let resolveFetch = null;
    const calls = [];
    const repository = {
        fetch: (id, requestedScope) => {
            calls.push(requestedScope);
            return new Promise((resolve) => {
                resolveFetch = resolve;
            });
        },
    };
    const index = createContentIndex({
        repository,
        storage,
        persist: () => true,
        isAlive: () => true,
        scopeSource: () => scope,
        saveDelay: 0,
    });

    const searchPromise = index.search({
        candidates: [{id: "s1", title: "会话", updatedAt: 10}],
        query: "部署",
    });
    await tick(0);
    assert.deepEqual(calls, ["text"], "搜索时按当前范围请求");

    scope = "extended";
    await index.resetScope();
    assert.equal(plugin.files.has(CONTENT_MANIFEST_NAME), false, "旧清单要清掉");
    assert.equal(plugin.files.has(entryPath("s1")), false, "旧条目要清掉");
    const stats = await storage.diskStats();
    assert.equal(stats.entries, 0);
    assert.equal(stats.lastWriteAt, 0, "清空后不再显示旧的写入时间");

    resolveFetch({
        ok: true,
        segments: [{role: "user", text: "旧范围的部署结果"}],
        revision: 1,
        updatedAt: 10,
    });
    const result = await searchPromise;
    assert.equal(result.results.length, 0, "旧范围的迟到结果不能进入新范围");
    assert.equal(index.stats().sessions, 0, "内存缓存也要清空");
});

test("扩展范围索引不会命中旧正文范围条目，反之亦然", async () => {
    const plugin = makeStoragePlugin();
    const storage = makeStorage(plugin);
    await storage.upsert({
        id: "s1",
        updatedAt: 10,
        revision: 1,
        scope: "text",
        segments: [{role: "user", text: "正文"}],
    });
    assert.equal(await storage.getEntry("s1", "text") !== null, true);
    assert.equal(await storage.getEntry("s1", "extended"), null, "范围不同不能复用");

    await storage.upsert({
        id: "s1",
        updatedAt: 10,
        revision: 1,
        scope: "extended",
        segments: [{role: "user", text: "正文"}, {role: "assistant", text: "工具输出"}],
    });
    assert.equal(await storage.getEntry("s1", "text"), null, "扩展条目不能当正文范围条目读");
    const extended = await storage.getEntry("s1", "extended");
    assert.ok(extended && extended.segments.some((item) => item.text === "工具输出"));
});

/* ---------- 7. 文案一致性 ---------- */

test("中英文与回退文案的键集合一致，且都包含 0.6.0 新增项", () => {
    const zh = JSON.parse(readFileSync(new URL("../i18n/zh_CN.json", import.meta.url), "utf8"));
    const en = JSON.parse(readFileSync(new URL("../i18n/en_US.json", import.meta.url), "utf8"));
    const fallbackKeys = Object.keys(FALLBACK_LABELS).sort();
    assert.deepEqual(Object.keys(zh).sort(), fallbackKeys, "中文文案与回退文案的键必须一致");
    assert.deepEqual(Object.keys(en).sort(), fallbackKeys, "英文文案与回退文案的键必须一致");

    const required = [
        "contentIndexUpdated", "contentIndexUpdatedValue", "contentIndexUpdatedNone",
        "contentIndexUpdatedFailed", "contentIndexUpdatedLoading",
        "contentIndexScope", "contentIndexScopeText", "contentIndexScopeExtended",
        "contentIndexScopeHint", "contentIndexScopeConfirmTitle", "contentIndexScopeConfirm",
        "contentIndexScopeConfirmOk",
        "pickerPin", "pickerPinAll", "pickerPinned", "pickerUnpinned",
        "pickerTime", "pickerTimeAll", "pickerTimeToday", "pickerTimeWeek", "pickerTimeMonth",
    ];
    for (const key of required) {
        assert.equal(typeof zh[key], "string", "中文缺少 " + key);
        assert.equal(typeof en[key], "string", "英文缺少 " + key);
        assert.equal(typeof FALLBACK_LABELS[key], "string", "回退文案缺少 " + key);
    }
});
