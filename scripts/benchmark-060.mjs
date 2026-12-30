/**
 * 0.6.0 性能基准（计划任务 1.3）。
 *
 * 用法：
 *   node --expose-gc scripts/benchmark-060.mjs [工作区路径]
 *
 * 默认读取本机工作区的 data/storage/ai/agent/sessions。
 * 本机工作区只有 5 个真实会话，不足以覆盖 60 / 500 的上限；
 * 基准把 5 个真实会话的正文循环复制成 500 个候选，会话规模会如实打印。
 * 只做正文范围（默认 text），不写真实插件存储，存储层用内存 Map 模拟。
 */
import fs from "node:fs";
import path from "node:path";
import {performance} from "node:perf_hooks";

import {extractSegments, createContentRepository} from "../src/api/content-repository.js";
import {createContentIndex} from "../src/search/content-index.js";
import {createContentIndexStorage} from "../src/state/content-index-storage.js";

globalThis.window = globalThis;

const workspace = process.argv[2] || process.env.SIYUAN_WORKSPACE || "";
if (!workspace) {
    console.error("请传入思源工作区路径，或设置 SIYUAN_WORKSPACE 环境变量。");
    process.exit(1);
}
const sessionsDir = path.join(workspace, "data/storage/ai/agent/sessions");

function loadRealSessions() {
    const sessions = [];
    for (const name of fs.readdirSync(sessionsDir)) {
        const file = path.join(sessionsDir, name, "session.json");
        if (!fs.existsSync(file)) {
            continue;
        }
        const payload = JSON.parse(fs.readFileSync(file, "utf8"));
        const extracted = extractSegments(payload, "text");
        sessions.push({
            id: payload.id || name,
            title: payload.title || name,
            updatedAt: Number(payload.updatedAt) || 0,
            payload,
            chars: extracted.segments.reduce((sum, segment) => sum + segment.text.length, 0),
            segments: extracted.segments.length,
        });
    }
    sessions.sort((a, b) => a.id.localeCompare(b.id));
    return sessions;
}

function makeStorage() {
    const files = new Map();
    const plugin = {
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
    return createContentIndexStorage({
        plugin,
        isAlive: () => true,
        warn: () => {},
        budgetChars: 1000000,
        budgetEntries: 500,
    });
}

function makeCandidates(realSessions, count) {
    const candidates = [];
    const payloadById = new Map();
    for (let index = 0; index < count; index++) {
        const source = realSessions[index % realSessions.length];
        const id = "bench-" + String(index).padStart(3, "0");
        candidates.push({id, title: source.title, updatedAt: source.updatedAt});
        payloadById.set(id, source.payload);
    }
    return {candidates, payloadById};
}

function heapUsed() {
    if (typeof globalThis.gc === "function") {
        globalThis.gc();
    }
    return process.memoryUsage().heapUsed;
}

async function run(realSessions, limit) {
    const {candidates, payloadById} = makeCandidates(realSessions, 500);
    const repository = createContentRepository(async (url, payload) => ({
        ok: true,
        data: payloadById.get(payload.id),
    }), () => true, () => "text");
    const storage = makeStorage();
    const index = createContentIndex({
        repository,
        storage,
        persist: () => true,
        isAlive: () => true,
        scanLimit: limit,
        saveDelay: 0,
    });

    const heapBefore = heapUsed();
    const started = performance.now();
    const result = await index.search({candidates, query: "计量法"});
    const elapsed = performance.now() - started;
    const heapAfter = heapUsed();

    await index.flush();
    const disk = await storage.diskStats();
    const memory = index.stats();

    // 第二次搜索：验证重复查询的耗时（热缓存最多 12 个会话，其余仍需重读）。
    const startedWarm = performance.now();
    const warm = await index.search({candidates, query: "计量法"});
    const warmElapsed = performance.now() - startedWarm;

    index.dispose();
    return {
        limit,
        candidates: candidates.length,
        scanned: result.progress.scanned,
        hits: result.results.length,
        elapsedMs: Number(elapsed.toFixed(2)),
        warmElapsedMs: Number(warmElapsed.toFixed(2)),
        warmHits: warm.results.length,
        heapDeltaMB: Number(((heapAfter - heapBefore) / 1024 / 1024).toFixed(2)),
        cacheSessions: memory.sessions,
        cacheChars: memory.chars,
        diskEntries: disk.entries,
        diskChars: disk.chars,
        diskBytes: disk.bytes,
        diskTotalBytes: disk.totalBytes,
    };
}

const realSessions = loadRealSessions();
console.log("会话规模：工作区真实会话 " + realSessions.length + " 个");
for (const session of realSessions) {
    console.log("  " + session.id + "\t" + session.title + "\t" +
        session.payload.entries.length + " entries\t" + session.chars + " 正文字符\t" +
        session.segments + " 段");
}
console.log("基准候选：500 个（真实会话正文循环复制），查询词：计量法，范围：text");
const results = [];
for (const limit of [60, 500]) {
    results.push(await run(realSessions, limit));
}
console.log(JSON.stringify(results, null, 2));
