/**
 * 会话内查找「思考过程默认不参与」的测试。
 *
 * 思源把助手回复里的思考过程渲染成一条独立消息：
 *   .agent-chat__msg.agent-chat__msg--thinking[data-message-id]
 *     .agent-chat__thinking-card
 *       .agent-chat__thinking-header（箭头 / 「已思考 153s」/ 一行摘要）
 *       .agent-chat__thinking-body > .agent-chat__thinking-reasoning-text
 * 这里验证七个点：扫描（collectTextNodes）、命中（findAllMatches）、
 * 计数、<mark> 包裹、跳转定位，以及「思考消息不是最后一个节点」这种
 * 容易漏掉的顺序场景。
 */
import {test} from "node:test";
import assert from "node:assert/strict";

import {createDocument} from "./dom-stub.js";
import {collectTextNodes, findAllMatches, messageElementOf} from "../src/ui/find-match.js";
import {clearMarks, markMatches} from "../src/ui/find-mark.js";

/** 造一版贴近思源真实结构的会话正文。 */
function mount(html) {
    const doc = createDocument();
    const root = doc.createElement("div");
    root.className = "agent-chat__messages";
    root.innerHTML = html;
    doc.body.appendChild(root);
    return {doc, root};
}

/** 一条思考过程消息，正文里带关键词「女孩」。 */
function thinkingMessage(id, text) {
    return '<div class="agent-chat__msg agent-chat__msg--thinking agent-chat__msg--thinking-done"' +
        ' data-message-id="' + id + '">' +
        '<div class="agent-chat__thinking-card">' +
        '<div class="agent-chat__thinking-header">' +
        '<span class="agent-chat__thinking-arrow"></span>' +
        '<span class="agent-chat__thinking-text">已思考 153s</span>' +
        '<span class="agent-chat__thinking-latest">' + text + '</span>' +
        "</div>" +
        '<div class="agent-chat__thinking-body">' +
        '<div class="agent-chat__thinking-reasoning-text">' + text + "</div>" +
        "</div></div></div>";
}

function userMessage(id, text) {
    return '<div class="agent-chat__msg agent-chat__msg--user" data-message-id="' + id + '">' +
        '<div class="agent-chat__body">' + text + "</div></div>";
}

function aiMessage(id, text) {
    return '<div class="agent-chat__msg agent-chat__msg--ai" data-message-id="' + id + '">' +
        '<div class="agent-chat__body">' + text + "</div></div>";
}

test("思考过程整块不进入扫描结果", () => {
    const {root} = mount(
        userMessage("m1", "先去问女孩") +
        thinkingMessage("m2", "女孩可能会拒绝") +
        aiMessage("m3", "女孩答应了"),
    );
    const text = collectTextNodes(root).map((node) => node.textContent).join("|");
    assert.equal(text, "先去问女孩|女孩答应了");
    // 「已思考 153s」这类标题文字也不该混进来。
    assert.equal(text.includes("已思考"), false);
});

test("默认搜不到思考过程里的关键词", () => {
    const {root} = mount(
        userMessage("m1", "先去问女孩") +
        thinkingMessage("m2", "女孩可能会拒绝，因为女孩家里不同意") +
        aiMessage("m3", "女孩答应了"),
    );
    const matches = findAllMatches(root, "女孩");
    // 只有用户消息与助手正文那两处，思考块里的两处不出现。
    assert.equal(matches.length, 2);
    assert.deepEqual(matches.map((m) => m.nodeText), ["先去问女孩", "女孩答应了"]);
});

test("思考消息夹在中间时，命中顺序仍然按文档顺序、索引连续", () => {
    const {root} = mount(
        userMessage("m1", "女孩甲") +
        thinkingMessage("m2", "女孩乙") +
        aiMessage("m3", "女孩丙"),
    );
    const matches = findAllMatches(root, "女孩");
    assert.equal(matches.length, 2);
    assert.deepEqual(matches.map((m) => m.nodeText), ["女孩甲", "女孩丙"]);
    assert.deepEqual(matches.map((m) => m.index), [0, 1]);
});

test("只有思考过程命中时结果是 0 条，不会出现 1/N 却跳不到的情况", () => {
    const {root} = mount(
        userMessage("m1", "你好") +
        thinkingMessage("m2", "女孩可能会拒绝") +
        aiMessage("m3", "收到"),
    );
    assert.equal(findAllMatches(root, "女孩").length, 0);
});

test("高亮只包正文命中，思考过程里一个 mark 都没有", () => {
    const {root} = mount(
        userMessage("m1", "先去问女孩") +
        thinkingMessage("m2", "女孩可能会拒绝") +
        aiMessage("m3", "女孩答应了"),
    );
    const matches = findAllMatches(root, "女孩");
    const marks = markMatches(matches, 0);
    assert.equal(marks.length, 2);
    assert.equal(root.querySelectorAll("mark[data-find-mark]").length, 2);

    const thinking = root.querySelector(".agent-chat__msg--thinking");
    assert.equal(thinking.querySelectorAll("mark[data-find-mark]").length, 0);
    assert.equal(thinking.textContent.includes("女孩可能会拒绝"), true);
    clearMarks(marks);
});

test("跳转定位永远落在非思考消息上", () => {
    const {root} = mount(
        userMessage("m1", "先去问女孩") +
        thinkingMessage("m2", "女孩可能会拒绝") +
        aiMessage("m3", "女孩答应了"),
    );
    const matches = findAllMatches(root, "女孩");
    for (const match of matches) {
        const message = messageElementOf(match);
        assert.ok(message, "每个命中都要能定位到消息块");
        assert.equal(message.classList.contains("agent-chat__msg--thinking"), false);
    }
});

test("思考过程后面的正文照常能被搜到（不是「遇到思考就停」）", () => {
    const {root} = mount(
        thinkingMessage("m1", "想想怎么问") +
        aiMessage("m2", "问到了女孩") +
        thinkingMessage("m3", "再想想"),
    );
    const matches = findAllMatches(root, "女孩");
    assert.equal(matches.length, 1);
    assert.equal(matches[0].nodeText, "问到了女孩");
    assert.equal(matches[0].index, 0);
});

test("没有思考类名的普通消息不受影响", () => {
    const {root} = mount(
        userMessage("m1", "女孩先去买票") +
        aiMessage("m2", "然后带女孩回家"),
    );
    assert.equal(findAllMatches(root, "女孩").length, 2);
    assert.equal(collectTextNodes(root).length, 2);
});

test("大小写与全词开关在排除思考过程后依然生效", () => {
    const {root} = mount(
        '<div class="agent-chat__msg agent-chat__msg--ai" data-message-id="m1">' +
        '<div class="agent-chat__body">Girl 与 girl</div></div>' +
        thinkingMessage("m2", "girl 在思考里"),
    );
    assert.equal(findAllMatches(root, "girl").length, 2);
    assert.equal(findAllMatches(root, "girl", {caseSensitive: true}).length, 1);
});
