/**
 * 会话内查找的可见标记：把命中包进 <mark>，当前那条加 is-current。
 *
 * 这层是「高亮真的看得见」的保证：不依赖 CSS Custom Highlight API，
 * 任何内核都能渲染 <mark>。
 */
import test from "node:test";
import assert from "node:assert/strict";

import {installGlobals} from "./fixtures/context.js";
import {clearMarks, markMatches, setCurrentMark, strayMarks} from "../src/ui/find-mark.js";
import {findAllMatches} from "../src/ui/find-match.js";

function withEnv(run) {
    return () => {
        const cleanup = installGlobals();
        try {
            return run();
        } finally {
            cleanup();
        }
    };
}

/** 造一段只有一个文本节点的正文，命中位置好算。 */
function makeBody(text) {
    const body = document.createElement("div");
    body.className = "agent-chat__body";
    body.appendChild(document.createTextNode(text));
    document.body.appendChild(body);
    return body;
}

function countMarks(root) {
    return root.querySelectorAll("mark").length;
}

function textOf(root) {
    return root.textContent;
}

test("每一处命中都被包进 mark，文字内容不变", withEnv(() => {
    const body = makeBody("女孩先去买票，然后带女孩回家");
    const matches = findAllMatches(body, "女孩", {});
    assert.equal(matches.length, 2);
    const marks = markMatches(matches, 0);
    assert.equal(marks.length, 2);
    assert.equal(countMarks(body), 2);
    // 包裹不能吞字、不能重复。
    assert.equal(body.textContent, "女孩先去买票，然后带女孩回家");
}));

test("当前那一条加 is-current，其它命中不加", withEnv(() => {
    const body = makeBody("女孩先去买票，然后带女孩回家");
    const matches = findAllMatches(body, "女孩", {});
    markMatches(matches, 1);
    const marks = Array.from(body.querySelectorAll("mark"));
    assert.equal(marks[0].className.includes("is-current"), false);
    assert.equal(marks[1].className.includes("is-current"), true);
    assert.ok(marks[1].className.includes("agent-tabs-find__mark"));
}));

test("setCurrentMark 只换 class，不改 DOM 结构", withEnv(() => {
    const body = makeBody("女孩先去买票，然后带女孩回家");
    const matches = findAllMatches(body, "女孩", {});
    const marks = markMatches(matches, 0);
    const before = Array.from(body.querySelectorAll("mark"));
    setCurrentMark(marks, 1);
    const after = Array.from(body.querySelectorAll("mark"));
    // 还是同样两个元素，只是 class 换了。
    assert.deepEqual(after, before);
    assert.equal(after[0].className.includes("is-current"), false);
    assert.equal(after[1].className.includes("is-current"), true);
    assert.equal(body.textContent, "女孩先去买票，然后带女孩回家");
}));

test("同一节点里多处命中倒序包裹，偏移不会错位", withEnv(() => {
    const body = makeBody("aaaa");
    const matches = findAllMatches(body, "aa", {});
    // "aaaa" 里 "aa" 命中两处：0 和 2。
    assert.equal(matches.length, 2);
    markMatches(matches, 0);
    const marks = Array.from(body.querySelectorAll("mark"));
    assert.equal(marks.length, 2);
    assert.equal(marks[0].textContent, "aa");
    assert.equal(marks[1].textContent, "aa");
    assert.equal(body.textContent, "aaaa");
}));

test("clearMarks 还原文字并合并相邻文本节点", withEnv(() => {
    const body = makeBody("女孩先去买票，然后带女孩回家");
    const matches = findAllMatches(body, "女孩", {});
    const marks = markMatches(matches, 0);
    clearMarks(marks);
    assert.equal(countMarks(body), 0);
    assert.equal(body.textContent, "女孩先去买票，然后带女孩回家");
    // 节点合并回去了，再扫一遍结果和第一次完全一致。
    const again = findAllMatches(body, "女孩", {});
    assert.equal(again.length, 2);
    assert.equal(again[0].offset, 0);
    assert.equal(again[1].offset, 10);
}));

test("还原之后再扫再包，反复多轮结果稳定", withEnv(() => {
    const body = makeBody("女孩先去买票，然后带女孩回家");
    for (let round = 0; round < 3; round++) {
        const matches = findAllMatches(body, "女孩", {});
        assert.equal(matches.length, 2, "第 " + (round + 1) + " 轮命中数应保持 2");
        const marks = markMatches(matches, round % 2);
        assert.equal(countMarks(body), 2);
        clearMarks(marks);
    }
    assert.equal(body.textContent, "女孩先去买票，然后带女孩回家");
}));

test("strayMarks 找得到页面上残留的标记", withEnv(() => {
    const body = makeBody("女孩先去买票");
    const matches = findAllMatches(body, "女孩", {});
    markMatches(matches, 0);
    assert.equal(strayMarks(document).length, 1);
    clearMarks(strayMarks(document));
    assert.equal(strayMarks(document).length, 0);
}));

test("节点已脱离文档时包裹返回 null 而不是抛错", withEnv(() => {
    const body = makeBody("女孩先去买票");
    const matches = findAllMatches(body, "女孩", {});
    body.remove();
    assert.doesNotThrow(() => markMatches(matches, 0));
}));

test("偏移越界的命中被跳过，不影响其它命中", withEnv(() => {
    const body = makeBody("女孩先去买票");
    const matches = findAllMatches(body, "女孩", {});
    matches.push({node: matches[0].node, offset: 999, length: 2, text: "xx"});
    const marks = markMatches(matches, 0);
    // 越界那条包不出来，正常那条还在。
    assert.equal(countMarks(body), 1);
    assert.equal(marks.filter(Boolean).length, 1);
}));

test("空命中列表什么都不做", withEnv(() => {
    const body = makeBody("女孩先去买票");
    assert.deepEqual(markMatches([], 0), []);
    assert.doesNotThrow(() => clearMarks([]));
    assert.doesNotThrow(() => setCurrentMark([], 0));
}));

test("children 只含元素节点，文本节点只出现在 childNodes 里", withEnv(() => {
    const body = makeBody("女孩先去买票");
    // 真实 DOM 的 children 是 HTMLCollection：只有元素，也没有 slice。
    // 桩如果让两者返回同一个数组，靠 children 找文本节点的代码就会
    // 在测试里过、到实机上静默失效（或者直接 TypeError）。
    assert.equal(body.children.length, 0);
    assert.equal(body.childNodes.length, 1);
    assert.equal(body.childNodes[0].nodeType, 3);
    assert.equal(typeof body.children.slice, "undefined");
}));

test("还原时按 childNodes 合并相邻文本，children 没有 slice 也不会炸", withEnv(() => {
    const body = makeBody("女孩先去买票，女孩说好");
    const matches = findAllMatches(body, "女孩", {});
    const marks = markMatches(matches, 0);
    assert.equal(countMarks(body), 2);
    // 关闭查找条时走的就是这条路径：拆 mark、并回相邻文本。
    // 以前这里用 parent.children.slice()，实机上 HTMLCollection 没有 slice，
    // 抛错后 destroy() 提前返回，浮层就永久留在页面上了。
    assert.doesNotThrow(() => clearMarks(marks));
    assert.equal(body.textContent, "女孩先去买票，女孩说好");
    assert.equal(countMarks(body), 0);
    // 文本必须真的并回去，不能碎成一截一截。
    assert.equal(body.childNodes.filter((node) => node.nodeType === 3).length, 1);
}));
