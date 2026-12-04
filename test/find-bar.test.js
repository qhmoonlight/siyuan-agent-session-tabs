/**
 * 会话内查找条的交互测试。
 *
 * 桩环境里没有 CSS Custom Highlight API、没有 MutationObserver，
 * 正好用来验证「能力缺失就降级、不报错」这条约定。
 */
import test from "node:test";
import assert from "node:assert/strict";
import module from "node:module";

import {installGlobals} from "./fixtures/context.js";

// 同 picker-actions：find-bar 依赖 "siyuan" 的 Dialog，先改解析目标。
const STUB_URL = new URL("./siyuan-stub.mjs", import.meta.url).href;
module.registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") {
            return {url: STUB_URL, shortCircuit: true};
        }
        return nextResolve(specifier, context);
    },
});

const {openFindBar} = await import("../src/ui/find-bar.js");
const {resetStub, dialogs} = await import("./siyuan-stub.mjs");
const {makeEvent} = await import("./dom-stub.js");

const LABELS = {
    findTitle: "在会话里查找",
    findPlaceholder: "输入要定位的文字",
    findCaseSensitive: "区分大小写",
    findWholeWord: "全词匹配",
    findPrev: "上一处",
    findNext: "下一处",
    findList: "命中列表",
    findClose: "关闭",
    findEmpty: "正文里没有找到",
    contentRoleUser: "我：",
    contentRoleAssistant: "助手：",
};

const MESSAGES = '<div class="agent-chat__messages">' +
    '<div class="agent-chat__msg agent-chat__msg--user" data-message-id="m1">' +
    '<div class="agent-chat__body">女孩先去买票</div></div>' +
    '<div class="agent-chat__msg agent-chat__msg--ai" data-message-id="m2">' +
    '<div class="agent-chat__body">然后带女孩回家</div></div>' +
    "</div>";

function withEnv(run) {
    return async () => {
        const cleanup = installGlobals();
        resetStub();
        try {
            await run();
        } finally {
            cleanup();
            resetStub();
        }
    };
}

function makePanel() {
    const panel = document.createElement("div");
    panel.className = "sy__agentChat file-tree";
    panel.innerHTML = MESSAGES;
    document.body.appendChild(panel);
    return panel;
}

function makePlugin() {
    return {L: LABELS, warn: () => {}};
}

function type(input, text) {
    input.value = text;
    input.dispatchEvent(makeEvent("input", {target: input}));
}

/** 防抖是 120ms，等它跑完再断言。 */
function settle(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms || 200));
}

test("打开后按预填关键字算出命中数，计数显示 1/N", withEnv(async () => {
    const panel = makePanel();
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    const root = bar.element;
    await settle();
    assert.equal(root.querySelector('[data-role="count"]').textContent, "1/2");
    bar.destroy();
}));

test("下一处会循环回到第一处", withEnv(async () => {
    const panel = makePanel();
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    const root = bar.element;
    await settle();
    root.querySelector('[data-action="next"]').click();
    assert.equal(root.querySelector('[data-role="count"]').textContent, "2/2");
    root.querySelector('[data-action="next"]').click();
    assert.equal(root.querySelector('[data-role="count"]').textContent, "1/2");
    bar.destroy();
}));

test("上一处从第一处跳到最后一处", withEnv(async () => {
    const panel = makePanel();
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    const root = bar.element;
    await settle();
    root.querySelector('[data-action="prev"]').click();
    assert.equal(root.querySelector('[data-role="count"]').textContent, "2/2");
    bar.destroy();
}));

test("输入框改动后会重新算命中", withEnv(async () => {
    const panel = makePanel();
    const bar = openFindBar({plugin: makePlugin(), panel});
    const root = bar.element;
    const input = root.querySelector('[data-role="query"]');
    type(input, "女孩");
    await settle();
    assert.equal(root.querySelector('[data-role="count"]').textContent, "1/2");
    type(input, "买票");
    await settle();
    assert.equal(root.querySelector('[data-role="count"]').textContent, "1/1");
    bar.destroy();
}));

test("没有命中时显示 0/0，列表里给空态文案", withEnv(async () => {
    const panel = makePanel();
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "根本没有"});
    const root = bar.element;
    await settle();
    assert.equal(root.querySelector('[data-role="count"]').textContent, "0/0");
    root.querySelector('[data-action="list"]').click();
    assert.match(root.querySelector('[data-role="list"]').textContent, /正文里没有找到/);
    bar.destroy();
}));

test("区分大小写开关真的改变结果", withEnv(async () => {
    const panel = document.createElement("div");
    panel.className = "sy__agentChat";
    panel.innerHTML = '<div class="agent-chat__messages">' +
        '<div class="agent-chat__msg"><div class="agent-chat__body">Agent 与 agent</div></div>' +
        "</div>";
    document.body.appendChild(panel);
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "agent"});
    const root = bar.element;
    await settle();
    assert.equal(root.querySelector('[data-role="count"]').textContent, "1/2");
    root.querySelector('[data-toggle="case"]').click();
    await settle();
    assert.equal(root.querySelector('[data-role="count"]').textContent, "1/1");
    assert.ok(root.querySelector('[data-toggle="case"]').classList.contains("is-on"));
    bar.destroy();
}));

test("全词开关对英文生效，并且按钮状态可见", withEnv(async () => {
    const panel = document.createElement("div");
    panel.className = "sy__agentChat";
    panel.innerHTML = '<div class="agent-chat__messages">' +
        '<div class="agent-chat__msg"><div class="agent-chat__body">cat category cat</div></div>' +
        "</div>";
    document.body.appendChild(panel);
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "cat"});
    const root = bar.element;
    await settle();
    assert.equal(root.querySelector('[data-role="count"]').textContent, "1/3");
    root.querySelector('[data-toggle="word"]').click();
    await settle();
    assert.equal(root.querySelector('[data-role="count"]').textContent, "1/2");
    assert.ok(root.querySelector('[data-toggle="word"]').classList.contains("is-on"));
    bar.destroy();
}));

test("命中列表按序号列出每一条，点一下跳到对应位置", withEnv(async () => {
    const panel = makePanel();
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    const root = bar.element;
    await settle();
    root.querySelector('[data-action="list"]').click();
    const items = root.querySelectorAll('[data-index]');
    assert.equal(items.length, 2);
    assert.match(items[0].textContent, /我：/);
    assert.match(items[1].textContent, /助手：/);
    items[1].click();
    assert.equal(root.querySelector('[data-role="count"]').textContent, "2/2");
    bar.destroy();
}));

test("关闭后调 onClose，撤掉标记并从页面上移除浮层", withEnv(async () => {
    const panel = makePanel();
    let closed = 0;
    const bar = openFindBar({
        plugin: makePlugin(),
        panel,
        keyword: "女孩",
        onClose: () => {
            closed += 1;
        },
    });
    const root = bar.element;
    await settle();
    assert.equal(panel.querySelectorAll("mark[data-find-mark]").length, 2);
    assert.equal(root.isConnected, true, "打开时浮层在页面上");

    root.querySelector('[data-action="close"]').click();
    assert.equal(closed, 1);
    assert.equal(root.isConnected, false, "关闭后浮层应从 body 上摘掉");
    assert.equal(panel.querySelectorAll("mark[data-find-mark]").length, 0, "正文不应留下标记");
}));

test("面板不在页面上时不会报错，只是没有命中", withEnv(async () => {
    const panel = document.createElement("div");
    panel.className = "sy__agentChat";
    // 故意不挂到 body 上。
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    const root = bar.element;
    await settle();
    assert.equal(root.querySelector('[data-role="count"]').textContent, "0/0");
    bar.destroy();
}));

test("回车走下一处，Shift+回车走上一处", withEnv(async () => {
    const panel = makePanel();
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    const root = bar.element;
    await settle();
    root.dispatchEvent(makeEvent("keydown", {key: "Enter"}));
    assert.equal(root.querySelector('[data-role="count"]').textContent, "2/2");
    root.dispatchEvent(makeEvent("keydown", {key: "Enter", shiftKey: true}));
    assert.equal(root.querySelector('[data-role="count"]').textContent, "1/2");
    bar.destroy();
}));

test("Esc 关闭查找条", withEnv(async () => {
    const panel = makePanel();
    let closed = 0;
    const bar = openFindBar({
        plugin: makePlugin(),
        panel,
        keyword: "女孩",
        onClose: () => {
            closed += 1;
        },
    });
    const root = bar.element;
    await settle();
    root.dispatchEvent(makeEvent("keydown", {key: "Escape"}));
    assert.equal(closed, 1);
}));

test("重复 destroy 只回调一次", withEnv(async () => {
    const panel = makePanel();
    let closed = 0;
    const bar = openFindBar({
        plugin: makePlugin(),
        panel,
        keyword: "女孩",
        onClose: () => {
            closed += 1;
        },
    });
    bar.destroy();
    bar.destroy();
    assert.equal(closed, 1);
}));

/* ---------- 高亮主路径：DOM 包裹，重扫不滚动 ---------- */

test("命中处包上 mark，当前项带 is-current", withEnv(async () => {
    const panel = makePanel();

    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    await settle();

    // 高亮走 DOM 包裹。::highlight() 那条路线在本插件的消息容器上实机
    // 画不出来（计数正常、零像素），而 <mark> 任何内核都渲染得出。
    const marks = panel.querySelectorAll("mark[data-find-mark]");
    assert.equal(marks.length, 2);
    assert.equal(marks[0].textContent, "女孩");
    assert.equal(marks[0].classList.contains("is-current"), true);
    assert.equal(marks[1].classList.contains("is-current"), false);

    // 包裹不能让命中文字消失，也不能改动原文顺序。
    const body = panel.querySelector(".agent-chat__body");
    assert.equal(body.textContent, "女孩先去买票");
    bar.destroy();
}));

test("切换上一处/下一处只挪 is-current，不重新包裹 DOM", withEnv(async () => {
    const panel = makePanel();
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    const root = bar.element;
    await settle();

    const before = panel.querySelectorAll("mark[data-find-mark]");
    assert.equal(before.length, 2);
    assert.equal(before[0].classList.contains("is-current"), true);

    root.querySelector('[data-action="next"]').click();

    // 节点必须是同一批：重包裹等于整段正文销毁重建，连点箭头就会闪。
    const after = panel.querySelectorAll("mark[data-find-mark]");
    assert.equal(after.length, 2);
    assert.equal(after[0], before[0], "第一个 mark 节点应复用");
    assert.equal(after[1], before[1], "第二个 mark 节点应复用");
    assert.equal(after[0].classList.contains("is-current"), false);
    assert.equal(after[1].classList.contains("is-current"), true);
    bar.destroy();
}));

test("重扫（面板刷新）不会滚动正文，只有主动跳转才滚", withEnv(async () => {
    const panel = makePanel();
    const scrolled = [];
    for (const msg of panel.querySelectorAll(".agent-chat__msg")) {
        msg.scrollIntoView = () => scrolled.push(msg.getAttribute("data-message-id"));
    }
    for (const body of panel.querySelectorAll(".agent-chat__body")) {
        body.scrollIntoView = () => scrolled.push(body.className);
    }

    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    await settle();
    // 首次打开要滚一次，让用户看到当前命中在哪。
    assert.equal(scrolled.length, 1, "首次打开应滚动一次");

    // 模拟面板轮询重绘：改一下正文，触发查找条自己的重扫。
    const input = bar.element.querySelector('[data-role="query"]');
    type(input, "女孩");
    await settle();
    // 重扫只更新高亮，不滚动 —— 每轮都滚就是「画面一直在动」。
    assert.equal(scrolled.length, 1, "重扫不应滚动");

    bar.element.querySelector('[data-action="next"]').click();
    assert.equal(scrolled.length, 2, "主动跳转才滚动");
    bar.destroy();
}));

test("关闭时把 mark 全部还原成普通文本", withEnv(async () => {
    const panel = makePanel();
    const body = panel.querySelector(".agent-chat__body");
    const before = body.textContent;

    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    await settle();
    assert.equal(panel.querySelectorAll("mark[data-find-mark]").length, 2);

    bar.destroy();
    assert.equal(panel.querySelectorAll("mark[data-find-mark]").length, 0);
    // 还原后文字要原样回来，一个字符都不能少。
    assert.equal(body.textContent, before);
}));

test("没有命中时正文里不留任何 mark", withEnv(async () => {
    const panel = makePanel();
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "根本没有"});
    await settle();
    assert.equal(panel.querySelectorAll("mark[data-find-mark]").length, 0);
    bar.destroy();
}));

/* ---------- 非模态浮层：不遮界面 ---------- */

test("查找条挂在 body 上，不是 Dialog，也不会盖出遮罩", withEnv(async () => {
    const panel = makePanel();
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    await settle();

    // 思源的 Dialog 会铺一层满屏 .b3-dialog 再压 .b3-dialog__scrim 遮罩，
    // 一开界面就发灰。查找条必须是自己的浮层，页面上一张 Dialog 都不能有。
    assert.equal(dialogs.length, 0, "不应创建思源 Dialog");
    assert.equal(document.querySelectorAll(".b3-dialog").length, 0);
    assert.equal(document.querySelectorAll(".b3-dialog__scrim").length, 0);
    const host = bar.element.parentElement;
    assert.equal(host, document.body, "浮层应直接挂在 body 上");
    assert.equal(bar.element.classList.contains("agent-tabs-find"), true);
    bar.destroy();
}));

test("关闭浮层后 body 上不留节点", withEnv(async () => {
    const panel = makePanel();
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    await settle();
    assert.equal(document.querySelectorAll(".agent-tabs-find").length, 1);
    bar.destroy();
    assert.equal(document.querySelectorAll(".agent-tabs-find").length, 0);
}));

test("浮层贴在正文容器右上角，不被标签栏和右侧停靠栏挡住", withEnv(async () => {
    const panel = makePanel();
    const root = panel.querySelector(".agent-chat__messages");
    // 正文容器：左边 300、上边 74（工具栏 28 + 面板顶栏 + 标签栏之下）、右边 1180
    root.setRect(300, 74, 880, 700);
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    await settle();
    // top 取正文容器上边界 + 8，天然落在标签栏下面。
    assert.equal(bar.element.style.top, "82px");
    // 宽度不超过 460，也不超过正文容器宽度减去两侧留白。
    assert.equal(bar.element.style.width, "460px");
    bar.destroy();
}));

test("正文容器很窄时浮层跟着收窄，不溢出到停靠栏上", withEnv(async () => {
    const panel = makePanel();
    panel.querySelector(".agent-chat__messages").setRect(300, 74, 360, 700);
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    await settle();
    assert.equal(bar.element.style.width, "344px");
    bar.destroy();
}));

test("面板被换掉后仍能扫到新正文，不会因为旧引用失效而卡死", withEnv(async () => {
    const first = makePanel();
    const bar = openFindBar({plugin: makePlugin(), panel: first, keyword: "女孩"});
    await settle();
    assert.equal(bar.element.querySelector('[data-role="count"]').textContent, "1/2");
    // 模拟思源停靠面板重建：旧面板整块脱离文档，新面板接管。
    first.remove();
    const second = document.createElement("div");
    second.className = "sy__agentChat file-tree";
    second.innerHTML = MESSAGES;
    document.body.appendChild(second);
    // 兜底定时器 500ms 一轮核对观察目标，等它换过来再断言。
    await settle(700);
    assert.equal(bar.element.querySelector('[data-role="count"]').textContent, "1/2");
    bar.destroy();
}));

test("思考过程默认不参与查找：计数只算正文命中，翻页也不会落到思考块上", withEnv(async () => {
    const panel = document.createElement("div");
    panel.className = "sy__agentChat file-tree";
    panel.innerHTML = '<div class="agent-chat__messages">' +
        '<div class="agent-chat__msg agent-chat__msg--user" data-message-id="m1">' +
        '<div class="agent-chat__body">女孩先去买票</div></div>' +
        '<div class="agent-chat__msg agent-chat__msg--thinking agent-chat__msg--thinking-done"' +
        ' data-message-id="m2">' +
        '<div class="agent-chat__thinking-card">' +
        '<div class="agent-chat__thinking-header">' +
        '<span class="agent-chat__thinking-text">已思考 153s</span>' +
        '<span class="agent-chat__thinking-latest">女孩可能会拒绝</span></div>' +
        '<div class="agent-chat__thinking-body">' +
        '<div class="agent-chat__thinking-reasoning-text">女孩可能会拒绝</div>' +
        "</div></div></div>" +
        '<div class="agent-chat__msg agent-chat__msg--ai" data-message-id="m3">' +
        '<div class="agent-chat__body">然后带女孩回家</div></div>' +
        "</div>";
    document.body.appendChild(panel);

    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    await settle();
    const count = () => bar.element.querySelector('[data-role="count"]').textContent;
    // 正文两处；思考块里那两处（摘要 + 推理正文）不算。
    assert.equal(count(), "1/2");

    // 走一圈下一处，只会在两个正文命中之间循环，不会冒出第 3 处。
    bar.element.querySelector('[data-action="next"]').dispatchEvent(makeEvent("click", {target: bar.element.querySelector('[data-action="next"]')}));
    assert.equal(count(), "2/2");
    bar.element.querySelector('[data-action="next"]').dispatchEvent(makeEvent("click", {target: bar.element.querySelector('[data-action="next"]')}));
    assert.equal(count(), "1/2");

    // 高亮也只落在正文上。
    assert.equal(panel.querySelectorAll("mark[data-find-mark]").length, 2);
    const thinking = panel.querySelector(".agent-chat__msg--thinking");
    assert.equal(thinking.querySelectorAll("mark[data-find-mark]").length, 0);
    bar.destroy();
}));

test("没有 getBoundingClientRect 的环境里不报错，交给 CSS 兜底", withEnv(async () => {
    const panel = makePanel();
    const root = panel.querySelector(".agent-chat__messages");
    root.getBoundingClientRect = undefined;
    const bar = openFindBar({plugin: makePlugin(), panel, keyword: "女孩"});
    await settle();
    assert.equal(bar.element.querySelector('[data-role="count"]').textContent, "1/2");
    assert.equal(bar.element.style.top, undefined);
    bar.destroy();
}));
