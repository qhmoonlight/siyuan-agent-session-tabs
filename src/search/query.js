/**
 * 正文匹配、计分与摘要。
 *
 * 全是纯函数，不碰 DOM 也不发请求，所以大小写、空正文、多个命中、
 * 长消息排序这些行为都能在 Node 里直接验，不用起思源。
 *
 * 排序是固定层级，不是相关度模型：
 *   标题完全等于关键词 400 / 标题前缀 300 / 标题包含 200 / 仅正文命中 100，
 *   正文额外命中最多 +20，永远越不过标题层级。
 * 目的是让标题仍是最强的导航信号，正文只用来找回"标题想不起但内容记得"的会话。
 */
import {CONTENT_SNIPPET_PAD} from "../constants.js";

/** 折叠连续空白。正文里的换行、缩进、连续空格对搜索没有意义。 */
export function foldText(value) {
    return String(value === undefined || value === null ? "" : value).replace(/\s+/g, " ").trim();
}

/** 查询词规整。空串表示不搜。 */
export function normalizeQuery(value) {
    return foldText(value).toLowerCase();
}

/**
 * 标题命中得分。0 表示没有标题命中。
 *
 * 完全等于是 400，前缀是 300，包含是 200。标题为空的一律 0 分，
 * 不能因为关键词也是空就误判成"完全等于"——调用方已经保证查询非空。
 */
export function titleScore(title, query) {
    if (!query) {
        return 0;
    }
    const text = foldText(title).toLowerCase();
    if (!text) {
        return 0;
    }
    if (text === query) {
        return 400;
    }
    if (text.startsWith(query)) {
        return 300;
    }
    if (text.includes(query)) {
        return 200;
    }
    return 0;
}

/**
 * 在一个会话的正文片段里找查询。
 *
 * 返回 {hits, first, roles, hitSegments}：
 * - hits 命中总次数（用于 +20 的额外加分，封顶）
 * - first 首个命中所在的片段下标与偏移，找不到为 null
 * - roles 命中的角色集合
 * 只做连续子串匹配，不分词，不做模糊匹配。
 */
export function scanSegments(segments, query) {
    const result = {hits: 0, first: null, roles: {user: 0, assistant: 0}};
    if (!query || !Array.isArray(segments)) {
        return result;
    }
    for (let index = 0; index < segments.length; index++) {
        const segment = segments[index];
        if (!segment || typeof segment.text !== "string") {
            continue;
        }
        const haystack = segment.text.toLowerCase();
        let from = 0;
        let found = haystack.indexOf(query, from);
        while (found !== -1) {
            result.hits++;
            if (segment.role === "user" || segment.role === "assistant") {
                result.roles[segment.role]++;
            }
            if (!result.first) {
                result.first = {index, offset: found, role: segment.role};
            }
            from = found + query.length;
            found = haystack.indexOf(query, from);
            // 单条片段里命中太多时不必数到尽头：+20 的封顶在 3 次以后就没差别，
            // 但"命中在哪一段"必须准确，所以只提前退出计数，不提前退出首命中。
            if (result.hits > 64) {
                break;
            }
        }
    }
    return result;
}

/**
 * 摘要：命中处前后各留 CONTENT_SNIPPET_PAD 个字符。
 *
 * 返回 {prefix, hit, suffix, ellipsisStart, ellipsisEnd}，三段都是原始大小写的
 * 纯文本，由调用方分段转义——绝不能把正文直接拼进 HTML。
 * 找不到（理论上不会发生）时返回 null。
 */
export function buildSnippet(segment, offset, queryLength) {
    if (!segment || typeof segment.text !== "string" || !queryLength) {
        return null;
    }
    const text = segment.text;
    const start = Math.max(0, offset - CONTENT_SNIPPET_PAD);
    const end = Math.min(text.length, offset + queryLength + CONTENT_SNIPPET_PAD);
    return {
        // 命中位置可能和前后文相邻，前缀里已含命中前的文字
        prefix: text.slice(start, offset),
        hit: text.slice(offset, offset + queryLength),
        suffix: text.slice(offset + queryLength, end),
        ellipsisStart: start > 0,
        ellipsisEnd: end < text.length,
        role: segment.role,
    };
}

/**
 * 给一个候选打分并附带摘要。
 *
 * candidate: {id, title, updatedAt}
 * segments: [{role, text}]，没读到正文时传 null（表示"还没扫"）
 *
 * 返回 {score, match}，match 为 null 表示这条没有正文命中（可能只靠标题入选）。
 */
export function scoreCandidate(candidate, segments, query) {
    const base = titleScore(candidate && candidate.title, query);
    const scan = scanSegments(segments, query);
    if (scan.hits === 0) {
        return {score: base, match: null};
    }
    // 正文额外命中只加 20 分封顶：命中三次以上不再涨，避免长会话靠"字数多"压过标题命中。
    const bonus = Math.min(20, scan.hits * 5);
    let snippet = null;
    if (scan.first) {
        const segment = segments[scan.first.index];
        snippet = buildSnippet(segment, scan.first.offset, query.length);
    }
    return {
        score: base + (base > 0 ? 0 : 100) + bonus,
        match: {
            snippet,
            hits: scan.hits,
            roles: scan.roles,
        },
    };
}

/**
 * 稳定排序：得分降序 → 更新时间降序 → id 升序。
 *
 * id 兜底是为了让同分同时间的顺序可复现，否则不同引擎下每次刷新列表都会跳。
 */
export function sortResults(results) {
    return results.slice().sort((a, b) => {
        if (b.score !== a.score) {
            return b.score - a.score;
        }
        const at = (a.session && a.session.updatedAt) || 0;
        const bt = (b.session && b.session.updatedAt) || 0;
        if (bt !== at) {
            return bt - at;
        }
        const aid = (a.session && a.session.id) || "";
        const bid = (b.session && b.session.id) || "";
        return aid < bid ? -1 : (aid > bid ? 1 : 0);
    });
}
