/**
 * 0.4.0 正文搜索的测试。
 *
 * 分四组：
 *  1. 正文提取——真实 getSession 的三种形态（entries / messages / messageHistory）；
 *  2. 纯查询函数——计分层级、排序稳定性、摘要切片与越界；
 *  3. 索引——并发去重、缓存复用、LRU、单条失败隔离、销毁；
 *  4. 查找器集成——渐进结果、竞态、状态文案、摘要转义。
 *
 * 第 3、4 组里凡是"不等"的地方都用可控 promise，
 * 靠 sleep 猜时序的测试在慢机器上会随机红。
 */
import test from "node:test";
import assert from "node:assert/strict";
import module from "node:module";

import {installGlobals} from "./fixtures/context.js";
import {extractSegments, createContentRepository} from "../src/api/content-repository.js";
import {foldText, normalizeQuery, titleScore, scanSegments, buildSnippet, scoreCandidate, sortResults} from "../src/search/query.js";
import {createContentIndex} from "../src/search/content-index.js";
import {createContentIndexStorage} from "../src/state/content-index-storage.js";
import {
    CONTENT_CACHE_SESSIONS,
    DEFAULT_SETTINGS,
    SETTINGS_LIMITS,
    SCHEMA_VERSION,
    normalizeContentScanLimit,
} from "../src/constants.js";
import {parseState} from "../src/state/storage.js";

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
const {openSessionPicker} = await import("../src/ui/session-picker.js");
const {openSettingsDialog} = await import("../src/ui/settings.js");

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
    contentClearTitle: "清除正文索引",
    contentClearConfirm: "清除后需要重新扫描会话正文，确定继续？",
    contentCleared: "已清除",
    contentClearFailed: "清除失败",
    contentClearIndex: "清除正文索引",
    persistContentIndex: "保留正文索引",
    completionNotify: "其他会话完成时的提醒方式",
    completionNotifySystem: "系统通知（后台时弹出）",
    completionNotifyToast: "仅思源内提示",
    completionNotifyOff: "不提醒",
    completionNotifyDenied: "系统通知未获授权",
    completionNotifyUnsupported: "当前环境不支持系统通知",
    contentIndexUsage: "已保存的正文索引",
    contentIndexUsageValue: "已保存 ${count} 个会话，约 ${size}（${bytes} 字节）",
    contentIndexUsageNone: "未保存任何正文索引",
    contentIndexUsageFailed: "无法读取正文索引占用",
    contentIndexUsageLoading: "正在读取…",
    persistHint: "开启后正文会以明文 JSON 落盘并随思源同步",
    persistEnableTitle: "开启正文索引",
    persistEnableConfirm: "开启后正文会明文落盘，确定要开启吗？",
    persistEnableOk: "仍要开启",
    persistDisableTitle: "关闭正文索引",
    persistDisableConfirm: "关闭后仍保留 ${count} 个会话的旧索引（约 ${size}），要一并清除吗？",
    persistDisableKeep: "保留旧索引",
    persistDisableClear: "清除旧索引",
    cancel: "取消",
    confirm: "确定",
    pickerManagerOpening: "正在打开会话管理…",
    pickerManagerFailed: "没能打开会话管理，请重试",
    pickerManagerNoMenuBtn: "找不到会话管理入口",
    pickerManagerNoLayout: "面板还在展开",
    pickerManagerInvisible: "浮层不可见",
    pickerManagerNoPopup: "浮层没有出现",
    pickerManagerNotFound: "已打开，但没找到这个会话",
    panelNotOpen: "请先打开智能体面板",
    tabRunning: "运行中",
    tabDone: "有新结果",
    tabPinned: "已固定",
    contentSearching: "没有标题匹配，正文仍在检索…",
    contentScanning: "正文已扫描 ${done}/${total} 个会话",
    contentScanFailed: "${count} 个会话读取失败",
    contentScanLimited: "候选超过 ${limit} 个，其余已跳过",
    contentScanStale: "${count} 条是旧内容",
    contentStale: "内容可能已更新",
    contentRoleUser: "我：",
    contentRoleAssistant: "助手：",
    untitled: "未命名会话",
};

/* ---------- 1. 正文提取 ---------- */

test("entries 形态：只收 user 与 assistant 的文字，其余全部跳过", () => {
    const payload = {
        revision: 7,
        updatedAt: 1700000000000,
        entries: [
            {type: "user", content: "  你好   世界  "},
            {type: "thinking", duration: 3, steps: []},
            {type: "assistant", content: "在的", reasoningContent: "不该被索引", toolCalls: [{name: "x"}]},
            {type: "confirm", name: "run", args: {}},
            {type: "snapshot", snapshotID: "s1"},
            {type: "assistant"},
        ],
    };
    const result = extractSegments(payload);
    assert.deepEqual(result.segments.map((s) => [s.role, s.text]), [
        ["user", "你好 世界"],
        ["assistant", "在的"],
    ], "只保留两类正文，且空白已折叠");
    assert.equal(result.unknowns, 0, "thinking / confirm / snapshot 是已知类型，不算未知");
    assert.equal(result.revision, 7);
    assert.equal(result.updatedAt, 1700000000000);
});

test("entries 里出现没见过的类型时单独计数，供诊断用", () => {
    const result = extractSegments({
        entries: [
            {type: "user", content: "问"},
            {type: "brand-new-type", content: "未来的格式"},
        ],
    });
    assert.equal(result.segments.length, 1);
    assert.equal(result.unknowns, 1, "未知类型要能被数出来");
});

test("没有 entries 时回退 messageHistory：纯字符串按用户角色处理", () => {
    const result = extractSegments({messageHistory: ["第一问", "  ", "第二问"]});
    assert.deepEqual(result.segments.map((s) => [s.role, s.text]), [
        ["user", "第一问"],
        ["user", "第二问"],
    ], "空字符串跳过，角色统一标 user");
});

test("messageHistory 优先于更老的 messages 形态", () => {
    const result = extractSegments({
        messages: [{role: "user", content: "旧的"}],
        messageHistory: ["新的"],
    });
    assert.deepEqual(result.segments.map((s) => s.text), ["新的"]);
});

test("messages 形态：role 只认 user 与 assistant", () => {
    const result = extractSegments({
        messages: [
            {role: "user", content: "问"},
            {role: "system", content: "系统提示"},
            {role: "assistant", text: "答"},
        ],
    });
    assert.deepEqual(result.segments.map((s) => [s.role, s.text]), [
        ["user", "问"],
        ["assistant", "答"],
    ]);
});

test("正文不是字符串（多模态）时跳过，不把对象转成 JSON 塞进索引", () => {
    const result = extractSegments({
        entries: [
            {type: "user", content: [{type: "text", text: "图片旁边的字"}]},
            {type: "assistant", content: "正常回答"},
        ],
    });
    assert.deepEqual(result.segments.map((s) => s.text), ["正常回答"]);
});

/* ---------- 2. 纯查询函数 ---------- */

test("foldText 与 normalizeQuery 折叠空白并统一小写", () => {
    assert.equal(foldText("  a\n\n b\tc  "), "a b c");
    assert.equal(normalizeQuery("  HeLLo   世界 "), "hello 世界");
});

test("标题计分按完全相等、前缀、包含分层", () => {
    assert.equal(titleScore("部署检查", "部署检查"), 400);
    assert.equal(titleScore("部署检查清单", "部署"), 300);
    assert.equal(titleScore("关于部署的讨论", "部署"), 200);
    assert.equal(titleScore("天气", "部署"), 0);
    assert.equal(titleScore("", "部署"), 0, "空标题不能因为查询非空就算命中");
});

test("scanSegments 统计命中次数、角色与首个位置", () => {
    const segments = [
        {role: "user", text: "部署怎么做的"},
        {role: "assistant", text: "部署前先跑测试，部署后再看日志"},
    ];
    const scan = scanSegments(segments, "部署");
    assert.equal(scan.hits, 3);
    assert.deepEqual(scan.roles, {user: 1, assistant: 2});
    assert.deepEqual(scan.first, {index: 0, offset: 0, role: "user"}, "首个命中要在第一条片段上");
});

test("snippet 在命中前后各留固定字符，并标出是否被截断", () => {
    const text = "开头".repeat(30) + "目标" + "结尾".repeat(30);
    const offset = text.indexOf("目标");
    const snippet = buildSnippet({role: "assistant", text}, offset, 2);
    assert.equal(snippet.hit, "目标");
    assert.equal(snippet.ellipsisStart, true);
    assert.equal(snippet.ellipsisEnd, true);
    assert.ok(snippet.prefix.length <= 40, "前缀不超过约定的 PAD");
    assert.ok(snippet.suffix.length <= 40, "后缀不超过约定的 PAD");
});

test("短消息不产生省略号", () => {
    const snippet = buildSnippet({role: "user", text: "部署检查"}, 0, 2);
    assert.equal(snippet.ellipsisStart, false);
    assert.equal(snippet.ellipsisEnd, false);
    assert.equal(snippet.prefix, "");
    assert.equal(snippet.suffix, "检查");
});

test("正文额外命中最多加 20 分，压不过标题层级", () => {
    // 标题只包含（200 分）对上一个标题完全相等但没正文（400 分），后者必须在前。
    const byTitle = scoreCandidate({id: "a", title: "部署"}, null, "部署");
    const manyHits = Array.from({length: 20}, () => ({role: "assistant", text: "部署 部署 部署"}));
    const byContent = scoreCandidate({id: "b", title: "无关标题"}, manyHits, "部署");
    assert.equal(byTitle.score, 400);
    assert.equal(byContent.score, 100 + 20, "仅正文命中 100 分，命中再多也只加 20");
    assert.ok(byTitle.score > byContent.score, "标题完全相等必须仍然排在正文命中前面");
});

test("排序：得分降序 → 更新时间降序 → id 升序", () => {
    const results = [
        {session: {id: "c", updatedAt: 5}, score: 100},
        {session: {id: "b", updatedAt: 9}, score: 200},
        {session: {id: "a", updatedAt: 9}, score: 200},
        {session: {id: "d", updatedAt: 1}, score: 200},
    ];
    assert.deepEqual(sortResults(results).map((r) => r.session.id), ["a", "b", "d", "c"],
        "同分按时间倒序，同分同时间按 id 升序，保证顺序可复现");
});

/* ---------- 3. 正文索引 ---------- */

/**
 * 造一个假仓库。
 *
 * 默认手动模式：fetch 挂起，由测试决定何时放行，用来卡在「在途」那一瞬间断言。
 * auto 模式立即放行：让 search 自己一口气跑完，避免测试里的时序假设写死。
 */
function makeRepository(texts, options) {
    const auto = !!(options && options.auto);
    const pending = [];
    const calls = [];
    return {
        pending,
        calls,
        fetch(id) {
            calls.push(id);
            const text = texts[id];
            if (auto) {
                if (text === undefined) {
                    return Promise.resolve({ok: false, code: 500});
                }
                return Promise.resolve({
                    ok: true,
                    segments: [{role: "assistant", text}],
                    revision: 1,
                    updatedAt: 1000,
                    unknowns: 0,
                });
            }
            return new Promise((resolve) => {
                pending.push({id, resolve});
            });
        },
        /** 放行全部挂起请求。 */
        flushAll() {
            const list = pending.splice(0, pending.length);
            for (const item of list) {
                const text = texts[item.id];
                if (text === undefined) {
                    item.resolve({ok: false, code: 500});
                } else {
                    item.resolve({
                        ok: true,
                        segments: [{role: "assistant", text}],
                        revision: 1,
                        updatedAt: 1000,
                        unknowns: 0,
                    });
                }
            }
        },
    };
}

function candidate(id, title, updatedAt) {
    return {id, title, updatedAt: updatedAt || 1000};
}

test("同一会话的在途请求只发一次", async () => {
    const repository = makeRepository({s1: "部署检查"});
    const index = createContentIndex({repository});
    const candidates = [candidate("s1", "标题", 1000)];

    const first = index.search({candidates, query: "部署"});
    const second = index.search({candidates, query: "部署"});
    // 有了磁盘层之后，load() 会先 await 一次读盘再决定要不要发请求，
    // 所以同步阶段还没到 repository.fetch，要等一拍再断言。
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(repository.calls.length, 1, "第二次查询要复用第一次的在途请求");
    repository.flushAll();
    const [a, b] = await Promise.all([first, second]);
    assert.equal(a.progress.scanned, 1);
    assert.equal(b.progress.scanned, 1);
    assert.equal(repository.calls.length, 1, "整轮下来只会真正请求一次");
});

test("命中缓存后不再发请求", async () => {
    const repository = makeRepository({s1: "部署检查"}, {auto: true});
    const index = createContentIndex({repository});
    const candidates = [candidate("s1", "标题", 1000)];

    await index.search({candidates, query: "部署"});
    const callsAfterFirst = repository.calls.length;

    await index.search({candidates, query: "部署"});
    assert.equal(repository.calls.length, callsAfterFirst, "第二轮必须全部命中缓存");
});

test("列表里 updatedAt 变了就把缓存标陈旧，但仍先给结果", async () => {
    const repository = makeRepository({s1: "部署检查"}, {auto: true});
    const index = createContentIndex({repository});

    await index.search({candidates: [candidate("s1", "标题", 1000)], query: "部署"});

    const second = await index.search({candidates: [candidate("s1", "标题", 2000)], query: "部署"});
    assert.equal(second.progress.stale, 1, "版本不一致要计入 stale");
    assert.equal(second.results[0].stale, true, "结果带上陈旧标记");
    assert.equal(second.results[0].match.snippet.hit, "部署", "陈旧的命中照常给出");
});

test("单条读取失败不中止整轮", async () => {
    const repository = makeRepository({s1: "部署检查"}, {auto: true});
    const index = createContentIndex({repository});
    const result = await index.search({
        candidates: [candidate("s1", "标题", 1000), candidate("s9", "标题", 1000)],
        query: "部署",
    });
    assert.equal(result.progress.failed, 1, "失败数要如实统计");
    assert.equal(result.progress.scanned, 2, "失败的那条也算扫过");
    assert.equal(result.results.length, 1, "另一条正常命中");
});

test("扫描候选数超过上限时截断并标注", async () => {
    const texts = {};
    for (let i = 0; i < 10; i++) {
        texts["s" + i] = "部署 " + i;
    }
    const repository = makeRepository(texts, {auto: true});
    const index = createContentIndex({repository, scanLimit: 4, batch: 4, concurrency: 2});
    const candidates = [];
    for (let i = 0; i < 10; i++) {
        candidates.push(candidate("s" + i, "标题 " + i, 1000));
    }
    const result = await index.search({candidates, query: "部署"});
    assert.equal(result.progress.total, 4, "只扫前 4 个");
    assert.equal(result.progress.limited, true);
    assert.equal(result.progress.skipped, 6, "被跳过的数量要能报出来");
});

test("dispose 之后已发出的结果被丢弃", async () => {
    const repository = makeRepository({s1: "部署检查"});
    const index = createContentIndex({repository});
    const running = index.search({candidates: [candidate("s1", "标题", 1000)], query: "部署"});
    index.dispose();
    repository.flushAll();
    const result = await running;
    assert.equal(result.results.length, 0, "销毁后回来的结果不能算数");
    assert.equal(index.stats().disposed, true);
});

test("热缓存按 LRU 淘汰，不会无限增长", async () => {
    const texts = {};
    const candidates = [];
    const total = CONTENT_CACHE_SESSIONS + 10;
    for (let i = 0; i < total; i++) {
        texts["s" + i] = "部署";
        candidates.push(candidate("s" + i, "标题 " + i, 1000));
    }
    const repository = makeRepository(texts, {auto: true});
    const index = createContentIndex({repository, scanLimit: 200});
    // 逐个会话查，让 lastUsed 有先后，才能验证淘汰的是最久没用的。
    for (const item of candidates) {
        await index.search({candidates: [item], query: "部署"});
    }
    assert.equal(index.stats().sessions, CONTENT_CACHE_SESSIONS, "缓存会话数不超过上限");
    assert.equal(index.keys().includes("s0"), false, "最早用的被淘汰");
    assert.equal(index.keys().includes("s" + (total - 1)), true, "最近用的还在");
});

test("reconcile 只在完整列表时删缓存", async () => {
    const repository = makeRepository({s1: "部署", s2: "部署"}, {auto: true});
    const index = createContentIndex({repository});
    await index.search({candidates: [candidate("s1", "a", 1000), candidate("s2", "b", 1000)], query: "部署"});
    assert.equal(index.stats().sessions, 2);

    index.reconcile([candidate("s1", "a", 1000)], false);
    assert.equal(index.stats().sessions, 2, "部分列表不能删缓存");

    index.reconcile([candidate("s1", "a", 1000)], true);
    assert.equal(index.stats().sessions, 1, "完整列表才能确认 s2 已消失");
});

/* ---------- 4. 仓库封装 ---------- */

test("createContentRepository 把请求失败翻译成 ok:false", async () => {
    const repository = createContentRepository(async () => ({ok: false, code: 500, msg: "boom"}), () => true);
    const result = await repository.fetch("s1");
    assert.equal(result.ok, false);
    assert.equal(result.code, 500);
});

test("createContentRepository 拒绝空 id 与已卸载状态", async () => {
    let called = 0;
    const request = async () => {
        called++;
        return {ok: true, data: {entries: []}};
    };
    const alive = createContentRepository(request, () => true);
    assert.equal((await alive.fetch("")).ok, false);
    assert.equal(called, 0, "空 id 不该发请求");

    const dead = createContentRepository(request, () => false);
    assert.equal((await dead.fetch("s1")).ok, false);
    assert.equal(called, 0, "卸载后不该再发请求");
});

/* ---------- 5. 查找器集成 ---------- */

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
 * 可控的正文索引替身：逐批交付结果。
 *
 * 每次 search 单独记一条会话记录，测试可以指定「往第 N 次查询里塞结果」，
 * 这样才能构造「旧查询的结果晚到」这种竞态。用单一 deliver 变量的话，
 * 第二次查询会把第一次的句柄顶掉，竞态根本没法测。
 */
function makeIndexStub() {
    const calls = [];
    const sessions = [];
    return {
        calls,
        sessions,
        /** 往第 n 次查询（0 起）里交付一批结果。 */
        emitInto(n, batch, snapshot) {
            const entry = sessions[n];
            if (!entry) {
                throw new Error("第 " + n + " 次查询还没开始");
            }
            if (entry.deliver) {
                entry.deliver(batch, snapshot);
            }
        },
        /** 结束第 n 次查询。 */
        finish(n, final) {
            const entry = sessions[n];
            if (entry && entry.done) {
                entry.done(final);
            }
        },
        search(params) {
            calls.push(params);
            const entry = {params, deliver: params.onBatch, done: null};
            sessions.push(entry);
            return new Promise((resolve) => {
                entry.done = resolve;
            });
        },
        reconcile() {},
    };
}

function makeHarness(options) {
    const opts = options || {};
    const sessions = opts.sessions || [session(1), session(2)];
    const store = {
        sessions,
        activeId: opts.activeId === undefined ? "s1" : opts.activeId,
        lastFetch: {status: "complete", complete: true},
        isUnread: () => false,
        markRead: () => {},
    };
    const plugin = {
        L: LABELS,
        isPinned: () => false,
        openTab: opts.openTab || (() => {}),
        queueSave: () => {},
        warn: () => {},
        refreshNow: async () => ({status: "complete", code: 0, total: sessions.length, complete: true}),
    };
    const context = {
        plugin,
        store,
        contentIndex: opts.contentIndex === undefined ? null : opts.contentIndex,
        switchTo: async () => true,
        openManager: async () => ({ok: true, fail: "", located: true, source: "picker"}),
    };
    return {context, store, plugin};
}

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

function typeSearch(root, text) {
    const input = root.querySelector('[data-role="search"]');
    input.value = text;
    input.dispatchEvent({type: "input"});
    return input;
}

function statusText(root) {
    return root.querySelector('[data-role="status"]').textContent;
}

test("单字符不发正文请求，两个字符才启动", withEnv(async () => {
    const index = makeIndexStub();
    const harness = makeHarness({contentIndex: index});
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    typeSearch(root, "部");
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(index.calls.length, 0, "单字符只搜标题");

    typeSearch(root, "部署");
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(index.calls.length, 1, "两个字符才发正文搜索");
    dialog.destroy();
}));

test("渐进结果：正文命中逐批补进列表，状态区报告进度", withEnv(async () => {
    const index = makeIndexStub();
    const harness = makeHarness({
        sessions: [session(1, {title: "无关标题"})],
        contentIndex: index,
    });
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    typeSearch(root, "部署");
    await new Promise((resolve) => setTimeout(resolve, 300));

    // 第一批：还没有命中，但扫描过半。
    index.emitInto(0, [], {scanned: 1, total: 2, failed: 0, stale: 0, limited: false, skipped: 0});
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.match(statusText(root), /正文仍在检索/, "扫描没结束就只能说还在查，不能说没找到");
    assert.doesNotMatch(statusText(root), /没有匹配的会话/, "没扫完就下「没找到」的结论是错的");
    assert.match(statusText(root), /正文已扫描 1\/2 个会话/, "进度要报出来");

    // 第二批：找到正文命中。
    index.emitInto(0, [{
        session: session(1, {title: "无关标题"}),
        score: 100,
        match: {snippet: {prefix: "今天", hit: "部署", suffix: "之前", ellipsisStart: false, ellipsisEnd: false, role: "assistant"}, hits: 1, roles: {user: 0, assistant: 1}},
        stale: false,
    }], {scanned: 2, total: 2, failed: 0, stale: 0, limited: false, skipped: 0});

    await new Promise((resolve) => setTimeout(resolve, 0));
    const items = root.querySelectorAll(".agent-tabs-picker__item");
    assert.equal(items.length, 1, "正文命中要进列表");
    const snippet = items[0].querySelector(".agent-tabs-picker__snippet");
    assert.ok(snippet, "要有摘要行");
    assert.equal(snippet.querySelector("mark").textContent, "部署", "命中处要标出来");
    assert.match(snippet.textContent, /助手：/, "摘要要标出是谁说的");
    dialog.destroy();
}));

test("正文里的尖括号被转义，不能当 HTML 解析", withEnv(async () => {
    const index = makeIndexStub();
    const harness = makeHarness({sessions: [session(1, {title: "无关"})], contentIndex: index});
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    typeSearch(root, "部署");
    await new Promise((resolve) => setTimeout(resolve, 300));
    index.emitInto(0, [{
        session: session(1, {title: "无关"}),
        score: 100,
        match: {
            snippet: {
                prefix: "<img src=x onerror=alert(1)>",
                hit: "部署",
                suffix: "<script>",
                ellipsisStart: false,
                ellipsisEnd: false,
                role: "user",
            },
            hits: 1,
            roles: {user: 1, assistant: 0},
        },
        stale: false,
    }], {scanned: 1, total: 1, failed: 0, stale: 0, limited: false, skipped: 0});
    await new Promise((resolve) => setTimeout(resolve, 0));

    const snippet = root.querySelector(".agent-tabs-picker__snippet");
    assert.equal(snippet.querySelector("img"), null, "不能真的插进一个 img");
    assert.equal(snippet.querySelector("script"), null, "不能真的插进一个 script");
    assert.match(snippet.textContent, /<img/, "原文要原样显示成文字");
    dialog.destroy();
}));

test("查询代号：旧查询回来的结果不覆盖新查询", withEnv(async () => {
    const first = makeIndexStub();
    const harness = makeHarness({sessions: [session(1, {title: "甲"})], contentIndex: first});
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    typeSearch(root, "甲甲");
    await new Promise((resolve) => setTimeout(resolve, 300));
    // 改词，旧的那轮应当作废。
    typeSearch(root, "部署");
    await new Promise((resolve) => setTimeout(resolve, 300));

    // 旧查询的结果此时才回来。
    first.emitInto(0, [{
        session: session(1, {title: "甲"}),
        score: 400,
        match: {snippet: {prefix: "", hit: "甲甲", suffix: "", ellipsisStart: false, ellipsisEnd: false, role: "user"}, hits: 1, roles: {user: 1, assistant: 0}},
        stale: false,
    }], {scanned: 1, total: 1, failed: 0, stale: 0, limited: false, skipped: 0});
    await new Promise((resolve) => setTimeout(resolve, 0));

    const snippet = root.querySelector(".agent-tabs-picker__snippet");
    assert.equal(snippet, null, "旧查询的摘要不能出现在新查询的结果里");
    dialog.destroy();
}));

test("关闭查找器后异步结果不再写 DOM", withEnv(async () => {
    const index = makeIndexStub();
    const harness = makeHarness({sessions: [session(1, {title: "无关"})], contentIndex: index});
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    typeSearch(root, "部署");
    await new Promise((resolve) => setTimeout(resolve, 300));
    dialog.destroy();

    index.emitInto(0, [{
        session: session(1, {title: "无关"}),
        score: 100,
        match: {snippet: {prefix: "", hit: "部署", suffix: "", ellipsisStart: false, ellipsisEnd: false, role: "assistant"}, hits: 1, roles: {user: 0, assistant: 1}},
        stale: false,
    }], {scanned: 1, total: 1, failed: 0, stale: 0, limited: false, skipped: 0});
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(root.querySelector(".agent-tabs-picker__snippet"), null, "销毁后不能再插摘要");
}));

test("没有正文索引时退化成只搜标题，不报错", withEnv(async () => {
    const harness = makeHarness({sessions: [session(1, {title: "部署检查"})], contentIndex: null});
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    typeSearch(root, "部署");
    await new Promise((resolve) => setTimeout(resolve, 300));
    const items = root.querySelectorAll(".agent-tabs-picker__item");
    assert.equal(items.length, 1, "标题命中照常工作");
    dialog.destroy();
}));

test("扫描中没有命中时不能显示成「没有匹配」的结论", withEnv(async () => {
    const index = makeIndexStub();
    const harness = makeHarness({sessions: [session(1, {title: "无关"})], contentIndex: index});
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    typeSearch(root, "部署");
    await new Promise((resolve) => setTimeout(resolve, 300));
    index.emitInto(0, [], {scanned: 1, total: 5, failed: 0, stale: 0, limited: false, skipped: 0});
    await new Promise((resolve) => setTimeout(resolve, 0));

    const empty = root.querySelector(".agent-tabs-picker__empty");
    assert.ok(empty, "空态要显示");
    assert.match(empty.textContent, /正文仍在检索/, "空态要说清还在查");
    dialog.destroy();
}));

/* ---------- 第五组：候选上限是设置项，不是写死的常量 ---------- */

test("候选上限非法时回退默认值，不让正文搜索静默失效", () => {
    const fallback = DEFAULT_SETTINGS.contentScanLimit;
    assert.equal(normalizeContentScanLimit(undefined), fallback);
    assert.equal(normalizeContentScanLimit(null), fallback);
    assert.equal(normalizeContentScanLimit(""), fallback);
    assert.equal(normalizeContentScanLimit("abc"), fallback);
    assert.equal(normalizeContentScanLimit(NaN), fallback);
    assert.equal(normalizeContentScanLimit(0), fallback, "0 会让搜索一条都不扫");
    assert.equal(normalizeContentScanLimit(-5), fallback, "负数同样没有意义");
    assert.equal(normalizeContentScanLimit(3.5), fallback, "小数不是合法候选数");
    assert.equal(
        normalizeContentScanLimit(SETTINGS_LIMITS.contentScanLimit[1] + 1),
        fallback,
        "超出上限回退默认而不是钳到边界，免得用户以为自己的值生效了",
    );
});

test("候选上限合法值原样生效，字符串数字也认", () => {
    assert.equal(normalizeContentScanLimit(1), 1);
    assert.equal(normalizeContentScanLimit(60), 60);
    assert.equal(normalizeContentScanLimit("120"), 120, "输入框回传的是字符串");
    assert.equal(normalizeContentScanLimit(" 45 "), 45, "首尾空格不该让它失效");
    assert.equal(normalizeContentScanLimit(SETTINGS_LIMITS.contentScanLimit[1]),
        SETTINGS_LIMITS.contentScanLimit[1], "边界值本身合法");
});

test("磁盘上的脏候选上限在读入时被规整，不会带进运行期", () => {
    const dirty = parseState({
        schemaVersion: SCHEMA_VERSION,
        settings: {contentScanLimit: 0},
        pins: [],
        openTabs: [],
        initialized: true,
        unread: {},
    });
    assert.equal(dirty.settings.contentScanLimit, DEFAULT_SETTINGS.contentScanLimit);

    const ok = parseState({
        schemaVersion: SCHEMA_VERSION,
        settings: {contentScanLimit: 120},
        pins: [],
        openTabs: [],
        initialized: true,
        unread: {},
    });
    assert.equal(ok.settings.contentScanLimit, 120, "合法值不能被清成默认");

    const legacy = parseState({settings: {pollInterval: 30}, openTabs: ["a"]});
    assert.equal(legacy.settings.contentScanLimit, DEFAULT_SETTINGS.contentScanLimit,
        "0.3.x 的老数据里没有这个键，要补上默认值");
});

test("索引按设置实时读上限：改完设置下一次搜索立刻生效", async () => {
    const texts = {};
    for (let i = 0; i < 10; i++) {
        texts["s" + i] = "部署 " + i;
    }
    const repository = makeRepository(texts, {auto: true});
    // 传函数而不是值，模拟插件的做法：设置改了不用重建索引。
    let limit = 3;
    const index = createContentIndex({repository, scanLimit: () => limit, batch: 10, concurrency: 2});
    const candidates = [];
    for (let i = 0; i < 10; i++) {
        candidates.push(candidate("s" + i, "标题 " + i, 1000));
    }

    const first = await index.search({candidates, query: "部署"});
    assert.equal(first.progress.total, 3, "第一次按 3 个上限");
    assert.equal(first.progress.limit, 3, "生效的上限要能被界面读到");
    assert.equal(first.progress.skipped, 7);

    limit = 8;
    const second = await index.search({candidates, query: "部署"});
    assert.equal(second.progress.total, 8, "改完设置第二次立刻按 8 个上限");
    assert.equal(second.progress.limit, 8);
    assert.equal(second.progress.skipped, 2);
});

test("设置值非法时索引退回默认上限，而不是一条都不扫", async () => {
    const texts = {};
    for (let i = 0; i < 80; i++) {
        texts["s" + i] = "部署 " + i;
    }
    const repository = makeRepository(texts, {auto: true});
    const index = createContentIndex({repository, scanLimit: () => 0, batch: 20, concurrency: 2});
    const candidates = [];
    for (let i = 0; i < 80; i++) {
        candidates.push(candidate("s" + i, "标题 " + i, 1000));
    }
    const result = await index.search({candidates, query: "部署"});
    assert.equal(result.progress.limit, DEFAULT_SETTINGS.contentScanLimit,
        "0 是脏值，回退到 60 而不是把搜索关掉");
    assert.equal(result.progress.total, DEFAULT_SETTINGS.contentScanLimit);
});

test("状态区按实际生效的上限渲染提示，不写死 60", withEnv(async () => {
    const texts = {};
    const sessions = [];
    for (let i = 0; i < 6; i++) {
        texts["s" + i] = "部署 " + i;
        sessions.push(session(i));
    }
    const repository = makeRepository(texts, {auto: true});
    const index = createContentIndex({repository, scanLimit: () => 4, batch: 6, concurrency: 2});
    const harness = makeHarness({contentIndex: index, sessions});
    const dialog = openSessionPicker(harness.context);
    const root = dialog.element;

    typeSearch(root, "部署");
    await new Promise((resolve) => setTimeout(resolve, 900));

    const status = statusText(root);
    assert.match(status, /候选超过 4 个/, "提示里要出现设置值 4，而不是默认的 60");
    assert.doesNotMatch(status, /候选超过 60 个/);
    dialog.destroy();
}));

test("设置面板的候选上限：非法输入当场回退默认值并写回输入框", withEnv(async () => {
    const settings = Object.assign({}, DEFAULT_SETTINGS, {contentScanLimit: 60});
    const saved = [];
    const plugin = {
        L: LABELS,
        settings,
        collectDiagnostics: () => ({text: ""}),
        applyHotkeys: () => {},
        queueSave: (immediate) => {
            saved.push(immediate);
        },
    };
    const dialog = openSettingsDialog(plugin);
    const input = dialog.element.querySelector('[data-setting="contentScanLimit"]');
    assert.ok(input, "设置面板里要有候选上限输入框");
    assert.equal(input.value, "60", "初始值来自设置");

    // 清空再失焦：留空等于没有上限，必须回退。
    input.value = "";
    input.dispatchEvent({type: "change"});
    assert.equal(settings.contentScanLimit, DEFAULT_SETTINGS.contentScanLimit);
    assert.equal(input.value, String(DEFAULT_SETTINGS.contentScanLimit),
        "输入框要跟着改成默认值，否则用户以为留空生效了");

    // 0 会让正文搜索一条都不扫，同样按非法处理。
    input.value = "0";
    input.dispatchEvent({type: "change"});
    assert.equal(settings.contentScanLimit, DEFAULT_SETTINGS.contentScanLimit);

    // 合法值原样接受，且不钳到边界。
    input.value = "150";
    input.dispatchEvent({type: "change"});
    assert.equal(settings.contentScanLimit, 150);
    assert.equal(input.value, "150");

    // 超出范围的巨大数字回退默认，而不是悄悄钳成 500。
    input.value = "99999";
    input.dispatchEvent({type: "change"});
    assert.equal(settings.contentScanLimit, DEFAULT_SETTINGS.contentScanLimit);

    assert.ok(saved.length >= 4, "每次改动都要落盘");
    dialog.destroy();
}));

/* ---------- 磁盘索引与热缓存联动 ---------- */

/**
 * 内存文件系统版的假 storage，行为与 test/content-storage.test.js 里那个一致。
 */
function makeDisk(seed) {
    const files = new Map(Object.entries(seed || {}));
    const state = {writes: 0, fails: 0};
    return {
        files,
        state,
        async loadData(name) {
            if (!files.has(name)) {
                throw new Error("not found: " + name);
            }
            return JSON.parse(files.get(name));
        },
        async saveData(name, value) {
            state.writes++;
            files.set(name, JSON.stringify(value));
            return true;
        },
        async removeData(name) {
            files.delete(name);
            return true;
        },
    };
}

test("配了 storage 时，读过的正文会写盘；换一个索引实例仍能从磁盘拿到", withEnv(async () => {
    const disk = makeDisk();
    const storage = createContentIndexStorage({
        plugin: disk,
        isAlive: () => true,
        warn: () => {},
        budgetChars: 1000000,
        budgetEntries: 100,
    });
    const first = createContentIndex({
        repository: makeRepository({s1: "女孩先去买票"}, {auto: true}),
        storage,
        persist: true,
        isAlive: () => true,
        warn: () => {},
        saveDelay: 0,
    });
    await first.search({candidates: [candidate("s1", "会话一", 1000)], query: "女孩"});
    await first.flush();
    assert.equal(disk.state.writes > 0, true, "命中过的正文应当被写进磁盘");

    // 全新实例、全新仓储：这次不该再发请求。
    const repository = makeRepository({}, {auto: true});
    const second = createContentIndex({
        repository,
        storage,
        persist: true,
        isAlive: () => true,
        warn: () => {},
        saveDelay: 0,
    });
    const result = await second.search({
        candidates: [candidate("s1", "会话一", 1000)],
        query: "女孩",
    });
    assert.equal(result.results.length, 1);
    assert.equal(repository.calls.length, 0, "磁盘命中就不该再走接口");
    first.dispose();
    second.dispose();
}));

test("关掉持久化开关后不再写盘，但已经写过的仍可读", withEnv(async () => {
    const disk = makeDisk();
    const shared = {on: true};
    const storage = createContentIndexStorage({
        plugin: disk,
        isAlive: () => true,
        warn: () => {},
        budgetChars: 1000000,
        budgetEntries: 100,
    });
    const index = createContentIndex({
        repository: makeRepository({s1: "女孩先去买票", s2: "带女孩回家"}, {auto: true}),
        storage,
        persist: () => shared.on,
        isAlive: () => true,
        warn: () => {},
        saveDelay: 0,
    });
    await index.search({candidates: [candidate("s1", "一", 1000)], query: "女孩"});
    await index.flush();
    const writesAfterOn = disk.state.writes;
    assert.equal(writesAfterOn > 0, true);

    shared.on = false;
    await index.search({candidates: [candidate("s2", "二", 1)], query: "女孩"});
    await index.flush();
    assert.equal(disk.state.writes, writesAfterOn, "开关关掉后不该再写盘");

    // 之前那条文件还在，新的索引用同一个 storage 仍能读到它。
    const repository = makeRepository({}, {auto: true});
    const fresh = createContentIndex({
        repository,
        storage,
        persist: false,
        isAlive: () => true,
        warn: () => {},
        saveDelay: 0,
    });
    const result = await fresh.search({
        candidates: [candidate("s1", "一", 1000)],
        query: "女孩",
    });
    assert.equal(result.results.length, 1);
    assert.equal(repository.calls.length, 0);
    index.dispose();
    fresh.dispose();
}));

test("clearDisk 之后下一次搜索要重新走接口", withEnv(async () => {
    const disk = makeDisk();
    const storage = createContentIndexStorage({
        plugin: disk,
        isAlive: () => true,
        warn: () => {},
        budgetChars: 1000000,
        budgetEntries: 100,
    });
    const index = createContentIndex({
        repository: makeRepository({s1: "女孩先去买票"}, {auto: true}),
        storage,
        persist: true,
        isAlive: () => true,
        warn: () => {},
        saveDelay: 0,
    });
    await index.search({candidates: [candidate("s1", "一", 1000)], query: "女孩"});
    await index.flush();
    await index.clearDisk();
    assert.equal(disk.files.size, 0, "清除后磁盘上不该还有正文文件");

    const repository = makeRepository({s1: "女孩先去买票"}, {auto: true});
    const fresh = createContentIndex({
        repository,
        storage,
        persist: true,
        isAlive: () => true,
        warn: () => {},
        saveDelay: 0,
    });
    await fresh.search({candidates: [candidate("s1", "一", 1000)], query: "女孩"});
    assert.equal(repository.calls.length, 1, "磁盘被清空后必须重新读一次");
    index.dispose();
    fresh.dispose();
}));

test("磁盘上的内容版本比会话旧时，先返回旧结果再后台补读", withEnv(async () => {
    const disk = makeDisk();
    const storage = createContentIndexStorage({
        plugin: disk,
        isAlive: () => true,
        warn: () => {},
        budgetChars: 1000000,
        budgetEntries: 100,
    });
    const old = createContentIndex({
        repository: makeRepository({s1: "女孩先去买票"}, {auto: true}),
        storage,
        persist: true,
        isAlive: () => true,
        warn: () => {},
        saveDelay: 0,
    });
    await old.search({candidates: [candidate("s1", "一", 1)], query: "女孩"});
    await old.flush();
    old.dispose();

    const repository = makeRepository({s1: "换了新内容，女孩还在"}, {auto: true});
    const fresh = createContentIndex({
        repository,
        storage,
        persist: true,
        isAlive: () => true,
        warn: () => {},
        saveDelay: 0,
    });
    const result = await fresh.search({
        candidates: [candidate("s1", "一", 2)],
        query: "女孩",
    });
    // 陈旧内容照样能命中，但状态要标成可能过时。
    assert.equal(result.results.length, 1);
    assert.equal(result.results[0].stale, true, "版本对不上要标过时");
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(repository.calls.length, 1, "后台应当补读一次");
    fresh.dispose();
}));

test("持久化开关默认关闭，开启要先确认，关闭后立刻落盘", withEnv(async () => {
    const saved = [];
    let statsCalls = 0;
    const plugin = {
        L: LABELS,
        settings: Object.assign({}, DEFAULT_SETTINGS),
        store: {sessions: [], openTabs: [], pins: [], unread: {}},
        queueSave() {
            saved.push(JSON.parse(JSON.stringify(plugin.settings)));
        },
        contentIndex: {
            clearDisk: async () => {},
            diskStats: async () => {
                statsCalls += 1;
                return {available: true, entries: 0, chars: 0, bytes: 0, totalBytes: 0};
            },
        },
    };
    const dialog = openSettingsDialog(plugin);
    const toggle = dialog.element.querySelector('[data-setting="persistContentIndex"]');
    assert.ok(toggle, "设置面板里要有「保留正文索引」开关");
    assert.equal(toggle.checked, false, "默认关闭");
    assert.equal(plugin.settings.persistContentIndex, false);
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.ok(statsCalls >= 1, "设置页打开时要读取占用");

    // 勾选后先弹出确认框；点取消不能打开，开关要恢复未勾选。
    toggle.checked = true;
    toggle.dispatchEvent({type: "change"});
    const first = dialogs[dialogs.length - 1];
    assert.ok(first && first.element.querySelector('[data-action="ok"]'), "开启前要明确确认");
    first.element.querySelector('[data-action="cancel"]').click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(plugin.settings.persistContentIndex, false, "取消后不能开启");
    assert.equal(toggle.checked, false, "取消后开关要恢复");
    assert.equal(saved.length, 0, "取消时不应保存");

    // 再勾选并确认，才真正打开并落盘。
    toggle.checked = true;
    toggle.dispatchEvent({type: "change"});
    const second = dialogs[dialogs.length - 1];
    second.element.querySelector('[data-action="ok"]').click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(plugin.settings.persistContentIndex, true);
    assert.ok(saved.length >= 1, "开启后要落盘");
    assert.equal(saved[saved.length - 1].persistContentIndex, true);

    // 关闭：磁盘没有旧索引，不弹清除确认，立即落盘。
    toggle.checked = false;
    toggle.dispatchEvent({type: "change"});
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(plugin.settings.persistContentIndex, false);
    assert.equal(saved[saved.length - 1].persistContentIndex, false);
    dialog.destroy();
}));

test("设置页显示正文索引的条数与占用空间", withEnv(async () => {
    const plugin = {
        L: LABELS,
        settings: Object.assign({}, DEFAULT_SETTINGS),
        queueSave() {},
        contentIndex: {
            clearDisk: async () => {},
            diskStats: async () => ({available: true, entries: 3, chars: 4000, bytes: 2048, totalBytes: 2560}),
        },
    };
    const dialog = openSettingsDialog(plugin);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const usage = dialog.element.querySelector('[data-role="content-usage"]');
    assert.ok(usage, "设置页要有占用显示");
    assert.match(usage.textContent, /3/);
    assert.match(usage.textContent, /2\.5 KB/);
    assert.match(usage.textContent, /2560 字节/);
    dialog.destroy();
}));

test("关闭持久化时提示旧索引的条数与占用，并可一并清除", withEnv(async () => {
    let cleared = 0;
    let entries = 2;
    const saved = [];
    const plugin = {
        L: LABELS,
        settings: Object.assign({}, DEFAULT_SETTINGS, {persistContentIndex: true}),
        queueSave() {
            saved.push(1);
        },
        contentIndex: {
            clearDisk: async () => {
                cleared += 1;
                entries = 0;
            },
            diskStats: async () => ({available: true, entries, chars: 1000, bytes: 1500, totalBytes: 1500}),
        },
    };
    const dialog = openSettingsDialog(plugin);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const toggle = dialog.element.querySelector('[data-setting="persistContentIndex"]');
    toggle.checked = false;
    toggle.dispatchEvent({type: "change"});
    await new Promise((resolve) => setTimeout(resolve, 10));
    const confirm = dialogs[dialogs.length - 1];
    assert.ok(confirm, "有关闭确认框");
    assert.match(confirm.element.innerHTML, /2 个会话/);
    assert.match(confirm.element.innerHTML, /1\.5 KB/);
    assert.match(confirm.element.innerHTML, /保留旧索引/);
    assert.equal(cleared, 0, "确认之前不能清除");
    confirm.element.querySelector('[data-action="ok"]').click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(cleared, 1, "确认后要一并清除旧索引");
    const usage = dialog.element.querySelector('[data-role="content-usage"]');
    assert.equal(usage.textContent, LABELS.contentIndexUsageNone);
    assert.ok(saved.length >= 1);
    dialog.destroy();
}));

test("提醒方式可在设置面板切换，默认系统通知", withEnv(async () => {
    const saved = [];
    const plugin = {
        L: LABELS,
        settings: Object.assign({}, DEFAULT_SETTINGS),
        queueSave() {
            saved.push(JSON.parse(JSON.stringify(plugin.settings)));
        },
        contentIndex: {
            clearDisk: async () => {},
            diskStats: async () => ({available: true, entries: 0, chars: 0, bytes: 0, totalBytes: 0}),
        },
    };
    const dialog = openSettingsDialog(plugin);
    const select = dialog.element.querySelector('[data-setting="completionNotify"]');
    assert.ok(select, "设置面板里要有提醒方式选择");
    assert.equal(select.querySelector("option[selected]").value, "system", "默认系统通知");
    assert.equal(plugin.settings.completionToast, true);

    select.value = "toast";
    select.dispatchEvent({type: "change"});
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(plugin.settings.completionNotify, "toast");
    assert.equal(plugin.settings.completionToast, true, "非关闭即视为开启提醒");
    assert.equal(saved[saved.length - 1].completionNotify, "toast");

    select.value = "off";
    select.dispatchEvent({type: "change"});
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(plugin.settings.completionNotify, "off");
    assert.equal(plugin.settings.completionToast, false);
    assert.equal(saved[saved.length - 1].completionToast, false);
    dialog.destroy();
}));

test("「清除正文索引」按钮会调用 clearDisk 并关掉持久化", withEnv(async () => {
    const saved = [];
    let cleared = 0;
    const plugin = {
        L: LABELS,
        settings: Object.assign({}, DEFAULT_SETTINGS),
        store: {sessions: [], openTabs: [], pins: [], unread: {}},
        queueSave() {
            saved.push(1);
        },
        contentIndex: {
            clearDisk: async () => {
                cleared += 1;
            },
        },
    };
    const dialog = openSettingsDialog(plugin);
    const button = dialog.element.querySelector('[data-action="clear-content"]');
    assert.ok(button, "设置面板里要有清除按钮");
    button.click();
    // 确认框也是 Dialog，取最后一个。
    const confirm = dialogs[dialogs.length - 1];
    confirm.element.querySelector('[data-action="ok"]').click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(cleared, 1);
    assert.equal(plugin.settings.persistContentIndex, false);
    assert.ok(saved.length >= 1);
    dialog.destroy();
}));
