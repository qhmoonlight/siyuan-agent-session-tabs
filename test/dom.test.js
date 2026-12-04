/**
 * 标签栏的渲染、键盘与可访问性回归测试。
 *
 * 用 test/dom-stub.js 那套极简 DOM，不引第三方依赖：
 * 要守的是「插件输出什么结构、响应什么事件」，不是浏览器的排版引擎。
 */
import test from "node:test";
import assert from "node:assert/strict";

import {installGlobals, makeContext, makeBar, makeSession} from "./fixtures/context.js";
import {COMPACT_WIDTH} from "../src/constants.js";

/** 每个用例独立装一次环境，避免互相污染。 */
function withEnv(fn) {
    return async () => {
        const restore = installGlobals();
        try {
            await fn();
        } finally {
            restore();
        }
    };
}

function keyEvent(key, extra) {
    return Object.assign({
        type: "keydown",
        key,
        defaultPrevented: false,
        preventDefault() {
            this.defaultPrevented = true;
        },
        stopPropagation() {},
    }, extra || {});
}

test("用例 1：页签是真正的 Tab 焦点单元，关闭按钮是独立按钮", withEnv(() => {
    const {context} = makeContext({sessions: [makeSession(1), makeSession(2)]});
    context.store.activeId = "s1";
    context.plugin.state.openTabs = ["s1", "s2"];
    const bar = makeBar(context);
    bar.mount();

    const items = bar.el.querySelectorAll(".agent-tabs__item");
    assert.equal(items.length, 2);
    assert.equal(items[0].getAttribute("role"), "tab");
    assert.equal(items[0].getAttribute("aria-selected"), "true");
    assert.equal(items[1].getAttribute("aria-selected"), "false");

    // roving tabindex：只有一个页签能被 Tab 键停留。
    // querySelectorAll 在实机返回 NodeList，没有 filter，先转成数组再筛。
    const focusable = Array.from(items).filter((item) => item.getAttribute("tabindex") === "0");
    assert.equal(focusable.length, 1, "一组 tab 里只能有一个可聚焦项");

    const close = items[0].querySelector(".agent-tabs__close");
    assert.equal(close.tagName, "BUTTON", "关闭控件必须是真按钮");
    assert.equal(close.getAttribute("tabindex"), "-1", "按钮不参与 Tab 序列，避免每个页签停两次");
    assert.match(close.getAttribute("aria-label"), /关闭/, "可访问名称要说明这是关闭");

    // 运行中/未读/固定都要有文字化的辅助说明，不能只靠状态点。
    context.store.sessions = [
        makeSession(1, {agentRunning: true}),
        makeSession(2),
    ];
    context.store.sessions.forEach((session) => {
        const node = bar.buildItem(session, 200, false);
        const label = node.getAttribute("aria-label");
        if (session.agentRunning) {
            assert.match(label, /运行中/, "运行中必须进可访问名称");
        }
    });
    bar.destroy();
}));

test("用例 2：方向键、Home/End、Enter/Space、Shift+F10 都有响应", withEnv(() => {
    const {context, events} = makeContext({
        sessions: [makeSession(1), makeSession(2), makeSession(3)],
    });
    context.store.activeId = "s1";
    context.plugin.state.openTabs = ["s1", "s2", "s3"];
    const bar = makeBar(context);
    bar.mount();

    const items = bar.renderedIds.map((id) => bar.nodes.get(id));
    items[0].focus();

    bar.scroller.dispatchEvent(Object.assign(keyEvent("ArrowRight"), {target: items[0]}));
    assert.equal(bar.focusIndex, 1, "→ 应该把焦点移到下一个页签");
    assert.equal(bar.nodes.get("s2").getAttribute("tabindex"), "0");

    bar.scroller.dispatchEvent(Object.assign(keyEvent("End"), {target: bar.nodes.get("s2")}));
    assert.equal(bar.focusIndex, 2);

    bar.scroller.dispatchEvent(Object.assign(keyEvent("Home"), {target: bar.nodes.get("s3")}));
    assert.equal(bar.focusIndex, 0);

    // 首尾环绕：从左端再往左应该到最后一个。
    bar.scroller.dispatchEvent(Object.assign(keyEvent("ArrowLeft"), {target: bar.nodes.get("s1")}));
    assert.equal(bar.focusIndex, 2);

    bar.scroller.dispatchEvent(Object.assign(keyEvent("Enter"), {target: bar.nodes.get("s3")}));
    assert.equal(events.committed.length, 0, "Enter 只是发起切换，确认由协调器负责");

    bar.scroller.dispatchEvent(Object.assign(keyEvent("F10", {shiftKey: true}),
        {target: bar.nodes.get("s3")}));
    assert.equal(events.tabMenu, "s3", "Shift+F10 打开页签菜单");
    bar.destroy();
}));

test("用例 3：状态刷新后焦点还在原来那个页签上", withEnv(() => {
    const {context} = makeContext({sessions: [makeSession(1), makeSession(2)]});
    context.store.activeId = "s1";
    context.plugin.state.openTabs = ["s1", "s2"];
    const bar = makeBar(context);
    bar.mount();

    bar.nodes.get("s2").focus();
    bar.focusIndex = 1;
    assert.equal(globalThis.document.activeElement, bar.nodes.get("s2"));

    // 只改数据，触发一次 keyed 更新。
    context.store.sessions = [
        makeSession(1, {agentRunning: true}),
        makeSession(2),
    ];
    bar.render(false);

    const active = globalThis.document.activeElement;
    assert.equal(active, bar.nodes.get("s2"), "重绘后焦点不能丢");
    assert.equal(active.getAttribute("data-id"), "s2");
    bar.destroy();
}));

test("用例 4：宽度阈值决定折叠，240 以下是紧凑态", withEnv(() => {
    const cases = [
        [200, true],
        [239, true],
        [COMPACT_WIDTH, false],
        [300, false],
        [359, false],
        [360, false],
        [600, false],
    ];
    for (const [width, expected] of cases) {
        const {context, panel} = makeContext({sessions: [makeSession(1)]});
        context.plugin.state.openTabs = ["s1"];
        panel.clientWidth = width;
        const bar = makeBar(context);
        assert.equal(bar.compact, expected, width + "px 的折叠状态不对");
        bar.destroy();
    }
    assert.equal(COMPACT_WIDTH, 240, "0.3.0 把阈值从 360 降到 240");
}));

test("用例 5：横向滚到两端时，纵向滚轮要交还给页面", withEnv(() => {
    const {context} = makeContext({sessions: [makeSession(1)]});
    context.plugin.state.openTabs = ["s1"];
    const bar = makeBar(context);
    bar.mount();

    // 内容比容器宽，可以从左往右滚。
    bar.scroller.scrollWidth = 400;
    bar.scroller.clientWidth = 200;
    bar.scroller.scrollLeft = 0;

    const wheel = (deltaY) => Object.assign({type: "wheel", deltaY, deltaX: 0}, {
        preventDefault() {
            this.defaultPrevented = true;
        },
    });

    // deltaY < 0 是向上滚，对应向左滚。已经在最左，没有可滚的余量，交给页面。
    const upAtLeft = wheel(-40);
    bar.onWheel(upAtLeft);
    assert.equal(!!upAtLeft.defaultPrevented, false, "已经到最左，继续向上滚要留给页面");

    // deltaY > 0 是向下滚，对应向右滚。在最左还有余量，应该接住。
    const downAtLeft = wheel(40);
    bar.onWheel(downAtLeft);
    assert.equal(!!downAtLeft.defaultPrevented, true, "还能往右滚时接住滚轮");

    bar.scroller.scrollLeft = 200;
    const downAtRight = wheel(40);
    bar.onWheel(downAtRight);
    assert.equal(!!downAtRight.defaultPrevented, false, "已经到最右，继续向下滚要留给页面");

    bar.scroller.scrollLeft = 100;
    const downInMiddle = wheel(40);
    bar.onWheel(downInMiddle);
    assert.equal(!!downInMiddle.defaultPrevented, true, "中间位置继续接住滚轮");
    bar.destroy();
}));

test("用例 6：没有横向溢出时完全不拦滚轮", withEnv(() => {
    const {context} = makeContext({sessions: [makeSession(1)]});
    context.plugin.state.openTabs = ["s1"];
    const bar = makeBar(context);
    bar.mount();

    bar.scroller.scrollWidth = 120;
    bar.scroller.clientWidth = 200;
    const event = Object.assign({type: "wheel", deltaY: 60, deltaX: 0}, {
        preventDefault() {
            this.defaultPrevented = true;
        },
    });
    bar.onWheel(event);
    assert.equal(!!event.defaultPrevented, false);
    bar.destroy();
}));

test("用例 7：空页签时给出空态而不是空白，且不残留旧节点", withEnv(() => {
    const {context} = makeContext({sessions: [makeSession(1)]});
    context.plugin.state.openTabs = ["s1"];
    const bar = makeBar(context);
    bar.mount();
    assert.equal(bar.nodes.size, 1);

    context.plugin.state.openTabs = [];
    bar.render(false);

    assert.equal(bar.nodes.size, 0);
    assert.ok(bar.scroller.querySelector(".agent-tabs__empty"), "空态要有提示文字");
    assert.equal(bar.scroller.querySelectorAll(".agent-tabs__item").length, 0);
    bar.destroy();
}));

test("用例 8：未读数量显示在折叠入口上，超过 99 截断", withEnv(() => {
    const {context, store} = makeContext({sessions: [makeSession(1)]});
    context.plugin.state.openTabs = ["s1"];
    const bar = makeBar(context);
    bar.mount();

    for (let i = 0; i < 3; i++) {
        store.unread.set("u" + i, Date.now());
    }
    bar.render(false);
    const badge = bar.el.querySelector(".agent-tabs__toggle-badge");
    assert.equal(badge.hidden, false);
    assert.equal(badge.textContent, "3");
    assert.match(badge.getAttribute("aria-label"), /3/, "徽标要有可读的辅助名称");

    store.unread.clear();
    for (let i = 0; i < 120; i++) {
        store.unread.set("x" + i, Date.now());
    }
    bar.render(false);
    assert.equal(badge.textContent, "99+");

    store.unread.clear();
    bar.render(false);
    assert.equal(badge.hidden, true, "没有未读时不能留着数字");
    bar.destroy();
}));

test("用例 9：keyed 渲染不会因为一个状态点就重建整行", withEnv(() => {
    const {context} = makeContext({
        sessions: [makeSession(1), makeSession(2), makeSession(3)],
    });
    context.plugin.state.openTabs = ["s1", "s2", "s3"];
    const bar = makeBar(context);
    bar.mount();

    const before = bar.renderedIds.map((id) => bar.nodes.get(id));
    context.store.sessions = [
        makeSession(1),
        makeSession(2, {agentRunning: true}),
        makeSession(3),
    ];
    bar.render(false);
    const after = bar.renderedIds.map((id) => bar.nodes.get(id));

    assert.equal(after[0], before[0], "没变化的页签要复用原节点");
    assert.notEqual(after[1], before[1], "变了的页签才重建");
    assert.equal(after[2], before[2]);
    bar.destroy();
}));

test("用例 10：销毁之后不再访问已删除的节点", withEnv(() => {
    const {context} = makeContext({sessions: [makeSession(1)]});
    context.plugin.state.openTabs = ["s1"];
    const bar = makeBar(context);
    bar.mount();
    bar.destroy();

    assert.equal(bar.destroyed, true);
    assert.equal(bar.el, null);
    assert.equal(bar.scroller, null);
    // 这些调用在销毁后必须是安全的空操作，而不是抛异常。
    assert.doesNotThrow(() => bar.render(false));
    assert.doesNotThrow(() => bar.schedule());
    assert.doesNotThrow(() => bar.updateUnreadBadge());
}));
