/**
 * 正文索引持久化层的测试。
 *
 * 这里的假 plugin 只实现 loadData / saveData / removeData 三个方法，
 * 和思源 Plugin 的签名一致（文件名 → 内容），这样就够了：
 * 存储层不该依赖思源的其它任何东西。
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
    CONTENT_MANIFEST_NAME,
    CONTENT_STORAGE_DIR,
    createContentIndexStorage,
    encodeEntryName,
    entryPath,
    parseManifest,
} from "../src/state/content-index-storage.js";
import {CONTENT_PARSER_VERSION} from "../src/constants.js";

/** 内存文件系统版的 Plugin。 */
function makePlugin(seed) {
    const files = new Map(Object.entries(seed || {}));
    const state = {writes: 0, reads: 0, removes: 0, failWrite: null};
    return {
        files,
        state,
        async loadData(name) {
            state.reads++;
            if (!files.has(name)) {
                throw new Error("not found: " + name);
            }
            return JSON.parse(files.get(name));
        },
        async saveData(name, value) {
            if (state.failWrite && state.failWrite(name)) {
                throw new Error("write failed");
            }
            state.writes++;
            files.set(name, JSON.stringify(value));
            return true;
        },
        async removeData(name) {
            state.removes++;
            if (!files.has(name)) {
                throw new Error("not found: " + name);
            }
            files.delete(name);
            return true;
        },
    };
}

function segmentsOf(text) {
    return [{role: "user", text}];
}

function makeStorage(plugin, extra) {
    return createContentIndexStorage(Object.assign({
        plugin,
        isAlive: () => true,
        warn: () => {},
        budgetChars: 1000000,
        budgetEntries: 500,
    }, extra));
}

test("文件名编码不会漏出路径分隔符", () => {
    assert.equal(encodeEntryName("20261112161445-nkh6r6o"), "20261112161445-nkh6r6o");
    assert.equal(encodeEntryName("a/b"), "a_002fb");
    assert.equal(encodeEntryName(".."), "_002e_002e");
    assert.equal(encodeEntryName(""), "_");
    assert.equal(entryPath("a/b"), CONTENT_STORAGE_DIR + "/a_002fb.json");
});

test("清单解析遇到未知 parserVersion 时整批作废", () => {
    const raw = {
        parserVersion: CONTENT_PARSER_VERSION + 1,
        entries: [{id: "s1", chars: 10, lastUsed: 1}],
        chars: 10,
    };
    const manifest = parseManifest(raw);
    assert.equal(manifest.entries.length, 0, "提取规则变了，旧片段不能再信");
    assert.equal(manifest.chars, 0);
});

test("清单解析容忍脏数据", () => {
    const manifest = parseManifest({
        parserVersion: CONTENT_PARSER_VERSION,
        entries: [null, 5, {id: ""}, {id: "s1", chars: -3, updatedAt: "x"}],
        chars: 99,
    });
    assert.equal(manifest.entries.length, 1);
    assert.equal(manifest.entries[0].id, "s1");
    assert.equal(manifest.entries[0].chars, 0, "负数按 0 算");
    assert.equal(manifest.entries[0].updatedAt, 0, "非数字按 0 算");
    assert.equal(manifest.chars, 0, "清单总字符数按逐条重算，不信任顶层");
});

test("写入后能读回，并且清单里只有元数据", async () => {
    const plugin = makePlugin();
    const storage = makeStorage(plugin);

    const ok = await storage.upsert({id: "s1", updatedAt: 1000, revision: 2, segments: segmentsOf("部署检查")});
    assert.equal(ok, true);
    assert.ok(plugin.files.has(entryPath("s1")), "正文本体单独一个文件");
    assert.ok(plugin.files.has(CONTENT_MANIFEST_NAME), "还有一份清单");

    const manifest = JSON.parse(plugin.files.get(CONTENT_MANIFEST_NAME));
    assert.equal(manifest.entries.length, 1);
    assert.equal(manifest.entries[0].id, "s1");
    assert.equal(manifest.entries[0].chars, 4);
    assert.equal(JSON.stringify(manifest).includes("部署检查"), false, "清单里不能有正文");

    const entry = await storage.getEntry("s1");
    assert.equal(entry.segments.length, 1);
    assert.equal(entry.segments[0].text, "部署检查");
    assert.equal(entry.revision, 2);
});

test("同一个 id 的并发写不会交错", async () => {
    const plugin = makePlugin();
    const storage = makeStorage(plugin);
    await Promise.all([
        storage.upsert({id: "s1", updatedAt: 1, revision: 1, segments: segmentsOf("第一次")}),
        storage.upsert({id: "s1", updatedAt: 2, revision: 2, segments: segmentsOf("第二次")}),
    ]);
    const manifest = JSON.parse(plugin.files.get(CONTENT_MANIFEST_NAME));
    assert.equal(manifest.entries.length, 1, "同一个 id 只该有一条元数据");
    const entry = await storage.getEntry("s1");
    assert.equal(entry.updatedAt, 2, "后写的那次生效");
});

test("条目文件损坏时按没有处理，并清掉元数据", async () => {
    const plugin = makePlugin();
    const storage = makeStorage(plugin);
    await storage.upsert({id: "s1", updatedAt: 1, revision: 1, segments: segmentsOf("正文")});

    plugin.files.set(entryPath("s1"), "{不是 JSON");
    const entry = await storage.getEntry("s1");
    assert.equal(entry, null);

    const manifest = JSON.parse(plugin.files.get(CONTENT_MANIFEST_NAME));
    assert.equal(manifest.entries.length, 0, "坏条目要从清单里摘掉");
});

test("parserVersion 不一致的旧条目按没有处理", async () => {
    const plugin = makePlugin();
    const storage = makeStorage(plugin);
    await storage.upsert({id: "s1", updatedAt: 1, revision: 1, segments: segmentsOf("正文")});
    const raw = JSON.parse(plugin.files.get(entryPath("s1")));
    raw.parserVersion = CONTENT_PARSER_VERSION + 1;
    plugin.files.set(entryPath("s1"), JSON.stringify(raw));

    assert.equal(await storage.getEntry("s1"), null);
});

test("预算超了按 lastUsed 淘汰最旧的条目", async () => {
    const plugin = makePlugin();
    const storage = makeStorage(plugin, {budgetEntries: 2});

    await storage.upsert({id: "s1", updatedAt: 1, revision: 1, segments: segmentsOf("一")});
    await new Promise((resolve) => setTimeout(resolve, 2));
    await storage.upsert({id: "s2", updatedAt: 1, revision: 1, segments: segmentsOf("二")});
    await new Promise((resolve) => setTimeout(resolve, 2));
    await storage.upsert({id: "s3", updatedAt: 1, revision: 1, segments: segmentsOf("三")});

    const manifest = JSON.parse(plugin.files.get(CONTENT_MANIFEST_NAME));
    assert.equal(manifest.entries.length, 2, "条目数压回预算内");
    assert.equal(manifest.entries.some((item) => item.id === "s1"), false, "最久没用的被淘汰");
    assert.equal(plugin.files.has(entryPath("s1")), false, "条目文件也删掉，否则只是清单瘦身");
});

test("字符预算超了同样会淘汰", async () => {
    const plugin = makePlugin();
    const storage = makeStorage(plugin, {budgetChars: 6, budgetEntries: 100});
    await storage.upsert({id: "s1", updatedAt: 1, revision: 1, segments: segmentsOf("四个字符")});
    await new Promise((resolve) => setTimeout(resolve, 2));
    await storage.upsert({id: "s2", updatedAt: 1, revision: 1, segments: segmentsOf("又是四字")});

    const manifest = JSON.parse(plugin.files.get(CONTENT_MANIFEST_NAME));
    assert.equal(manifest.chars <= 6, true, "总字符数压回预算内");
    assert.equal(manifest.entries.length, 1);
});

test("写失败时不抛异常，只是没写进去", async () => {
    const plugin = makePlugin();
    plugin.state.failWrite = () => true;
    const storage = makeStorage(plugin);

    const ok = await storage.upsert({id: "s1", updatedAt: 1, revision: 1, segments: segmentsOf("正文")});
    assert.equal(ok, false);
    assert.equal(await storage.getEntry("s1"), null);
});

test("remove 会同时删文件和元数据", async () => {
    const plugin = makePlugin();
    const storage = makeStorage(plugin);
    await storage.upsert({id: "s1", updatedAt: 1, revision: 1, segments: segmentsOf("正文")});

    assert.equal(await storage.remove("s1"), true);
    assert.equal(plugin.files.has(entryPath("s1")), false);
    assert.equal(await storage.getEntry("s1"), null);
    assert.equal(await storage.remove("s1"), false, "再删一次返回 false，不报错");
});

test("clear 把目录里的东西清干净", async () => {
    const plugin = makePlugin();
    const storage = makeStorage(plugin);
    await storage.upsert({id: "s1", updatedAt: 1, revision: 1, segments: segmentsOf("甲")});
    await storage.upsert({id: "s2", updatedAt: 1, revision: 1, segments: segmentsOf("乙")});

    await storage.clear();
    const left = [...plugin.files.keys()].filter((name) => name.startsWith(CONTENT_STORAGE_DIR));
    assert.deepEqual(left, [], "条目与清单都不该留下");
});

test("listMeta 只返回元数据，不触发正文读取", async () => {
    const plugin = makePlugin();
    const storage = makeStorage(plugin);
    await storage.upsert({id: "s1", updatedAt: 1, revision: 1, segments: segmentsOf("正文")});
    const before = plugin.state.reads;

    const meta = await storage.listMeta();
    assert.equal(meta.length, 1);
    assert.equal(JSON.stringify(meta).includes("正文"), false);
    assert.equal(plugin.state.reads, before, "列清单不该再读正文文件");
});

test("dispose 之后不再读写", async () => {
    const plugin = makePlugin();
    const storage = makeStorage(plugin);
    await storage.upsert({id: "s1", updatedAt: 1, revision: 1, segments: segmentsOf("正文")});
    storage.dispose();

    assert.equal(await storage.upsert({id: "s2", updatedAt: 1, revision: 1, segments: segmentsOf("后")}), false);
    assert.equal(await storage.getEntry("s1"), null);
});

test("没有清单时 listMeta 返回空数组而不是抛错", async () => {
    const plugin = makePlugin();
    const storage = makeStorage(plugin);
    assert.deepEqual(await storage.listMeta(), []);
});
