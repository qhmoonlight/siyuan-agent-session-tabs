/**
 * 会话内查找的纯函数测试。
 *
 * 这些用例只碰 DOM 桩，不需要 siyuan 环境。
 */
import {test} from "node:test";
import assert from "node:assert/strict";

import {createDocument} from "./dom-stub.js";
import {
    collectTextNodes,
    findAllMatches,
    isWordBoundary,
    matchCounterText,
    messageElementOf,
    nextMatchIndex,
    rangeOfMatch,
} from "../src/ui/find-match.js";

/** 造一个挂上文档的容器，避免 isConnected 之类的判断误判。 */
function mount(html) {
    const doc = createDocument();
    const root = doc.createElement("div");
    root.className = "agent-chat__messages";
    root.innerHTML = html;
    doc.body.appendChild(root);
    return {doc, root};
}

test("collectTextNodes 跳过脚本、样式与隐藏节点", () => {
    const {root} = mount(
        '<div class="agent-chat__msg"><p>要的句子</p></div>' +
        '<script>var a = "要的句子";</script>' +
        '<style>.x { content: "要的句子"; }</style>' +
        '<div aria-hidden="true">要的句子</div>' +
        '<div style="display: none">要的句子</div>',
    );
    const nodes = collectTextNodes(root);
    const text = nodes.map((node) => node.textContent).join("");
    assert.equal(text, "要的句子");
});

test("findAllMatches 按文档顺序返回每一处命中", () => {
    const {root} = mount(
        '<div class="agent-chat__msg"><p>女孩先去买票</p></div>' +
        '<div class="agent-chat__msg"><p>然后带女孩回家</p></div>',
    );
    const matches = findAllMatches(root, "女孩");
    assert.equal(matches.length, 2);
    assert.deepEqual(matches.map((m) => m.index), [0, 1]);
    assert.deepEqual(matches.map((m) => m.offset), [0, 3]);
});

test("findAllMatches 默认忽略大小写，开了区分大小写就只认原样", () => {
    const {root} = mount('<div class="agent-chat__msg"><p>Agent 与 agent</p></div>');
    assert.equal(findAllMatches(root, "agent").length, 2);
    assert.equal(findAllMatches(root, "agent", {caseSensitive: true}).length, 1);
    assert.equal(findAllMatches(root, "AGENT", {caseSensitive: true}).length, 0);
});

test("findAllMatches 全词匹配不会切断英文单词", () => {
    const {root} = mount('<div class="agent-chat__msg"><p>cat category cat</p></div>');
    const loose = findAllMatches(root, "cat");
    const whole = findAllMatches(root, "cat", {wholeWord: true});
    assert.equal(loose.length, 3);
    assert.equal(whole.length, 2);
    assert.deepEqual(whole.map((m) => m.offset), [0, 13]);
});

test("全词匹配对中文有效：汉字不算词字符", () => {
    const {root} = mount('<div class="agent-chat__msg"><p>女孩和女孩们</p></div>');
    const whole = findAllMatches(root, "女孩", {wholeWord: true});
    // 「女孩们」里的那次命中后面紧跟汉字，按英文规则会被判成词内而漏掉，
    // 但中文里没有词边界可言，所以两次都应当算命中。
    assert.equal(whole.length, 2);
    assert.equal(isWordBoundary("女孩们", 0, 2), true);
});

test("全词匹配的边界判断只认 ASCII 词字符", () => {
    assert.equal(isWordBoundary("abc", 0, 3), true);
    assert.equal(isWordBoundary("xabc", 1, 4), false);
    assert.equal(isWordBoundary("abc1", 0, 3), false);
    assert.equal(isWordBoundary("中文", 0, 2), true);
});

test("findAllMatches 空查询返回空数组，不把整段正文算成命中", () => {
    const {root} = mount('<div class="agent-chat__msg"><p>随便什么</p></div>');
    assert.deepEqual(findAllMatches(root, ""), []);
    assert.deepEqual(findAllMatches(root, "   "), []);
});

test("messageElementOf 沿父链找到所在消息节点", () => {
    const {root} = mount(
        '<div class="agent-chat__msg" data-message-id="m1"><p><span>命中</span></p></div>',
    );
    const [match] = findAllMatches(root, "命中");
    const message = messageElementOf(match);
    assert.ok(message);
    assert.equal(message.attributes.get("data-message-id"), "m1");
});

test("rangeOfMatch 在不支持 createRange 的环境里返回 null 而不是抛错", () => {
    const {root} = mount('<div class="agent-chat__msg"><p>命中</p></div>');
    const [match] = findAllMatches(root, "命中");
    // 显式给一个没有 createRange 的假 document：真 document 现在带这个能力了，
    // 不这么写就测不到「老内核没有 Range 时降级」这条路。
    const bare = {createElement: () => null};
    assert.equal(rangeOfMatch(match, bare), null);
});

test("rangeOfMatch 在支持 createRange 时给出覆盖命中文字的 Range", () => {
    const {doc, root} = mount('<div class="agent-chat__msg"><p>女孩先去买票</p></div>');
    const [match] = findAllMatches(root, "先去");
    const range = rangeOfMatch(match, doc);
    assert.ok(range);
    assert.equal(range.toString(), "先去");
    assert.equal(range.startOffset, 2);
    assert.equal(range.endOffset, 4);
});

test("matchCounterText 无命中时给 0/0", () => {
    assert.equal(matchCounterText(0, 0), "0/0");
    assert.equal(matchCounterText(0, 3), "1/3");
    assert.equal(matchCounterText(3, 3), "3/3");
});

test("nextMatchIndex 循环跳转，空结果停在 0", () => {
    assert.equal(nextMatchIndex(1, 3, 1), 2);
    assert.equal(nextMatchIndex(3, 3, 1), 1);
    assert.equal(nextMatchIndex(1, 3, -1), 3);
    // 还没选中时：往下是第一处，往上是最后一处。
    assert.equal(nextMatchIndex(0, 3, 1), 1);
    assert.equal(nextMatchIndex(0, 3, -1), 3);
    assert.equal(nextMatchIndex(0, 0, 1), 0);
});
