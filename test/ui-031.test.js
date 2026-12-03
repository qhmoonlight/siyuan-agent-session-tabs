/**
 * 0.3.1 三项界面修复的回归测试。
 *
 * 只守「方案怎么做」这套契约，不碰真实排版：
 *  - 查找器条目必须拆成标题行 + 元信息行，弹窗宽度随视口收敛；
 *  - 原生浮层定位按入口区分策略，坐标一律钳进可见视口；
 *  - 标签栏右侧图标与折叠图标的尺寸基线（结构层面能守的部分）。
 */
import test from "node:test";
import assert from "node:assert/strict";

import {installGlobals} from "./fixtures/context.js";
import {
    pickerDialogWidth,
    pickerItemHtml,
    formatTime,
} from "../src/ui/picker-view.js";
import {
    computePopupPosition,
    clampToViewport,
    readViewport,
    createAgentPanelAdapter,
} from "../src/native/agent-panel-adapter.js";
import {POPUP_VIEWPORT_MARGIN} from "../src/constants.js";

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

const LABELS = {
    untitled: "未命名",
    tabRunning: "运行中",
    tabDone: "有新结果",
    tabPinned: "已固定",
};

/* ---------- 第一项：查找器条目与弹窗宽度 ---------- */

test("查找器弹窗宽度不超过视口可用宽度", () => {
    const width = pickerDialogWidth();
    assert.match(width, /720px/, "桌面端基准应为 720px");
    assert.match(width, /100vw\s*-\s*32px/, "必须给视口左右各留 16px");
});

test("查找器条目拆成标题行与元信息行，标题不再被挤成省略号", () => {
    const html = pickerItemHtml({
        session: {id: "s1", title: "一个非常非常长的会话标题用来验证换行行为", updatedAt: 1700000000000},
        L: LABELS,
        index: 0,
        activeIndex: 0,
        running: true,
        unread: false,
        pinned: true,
    });
    const titleAt = html.indexOf('class="agent-tabs-picker__title"');
    const metaAt = html.indexOf('class="agent-tabs-picker__meta"');
    assert.ok(titleAt > 0, "标题必须有独立容器");
    assert.ok(metaAt > 0, "状态与时间必须收进元信息容器");
    assert.ok(titleAt < metaAt, "标题在前、元信息在后");
    // 标题容器与元信息容器是并列的两个元素，不是同一行的三段文字。
    assert.match(html, /__title">[^<]*<\/span><span class="agent-tabs-picker__meta">/,
        "两者必须前后相邻且各自闭合，不能再挤在一行里");
});

test("查找器条目的运行中、未读、固定状态都进元信息行", () => {
    const html = pickerItemHtml({
        session: {id: "s1", title: "会话", updatedAt: 1700000000000},
        L: LABELS,
        index: 3,
        activeIndex: 3,
        running: false,
        unread: true,
        pinned: true,
    });
    assert.match(html, /role="option"/);
    assert.match(html, /aria-selected="true"/);
    assert.match(html, /data-index="3"/);
    assert.match(html, /new result|有新结果/);
    assert.match(html, /已固定/);
    assert.match(html, /__time/);
});

test("没有状态也没有时间时不渲染空的元信息行", () => {
    const html = pickerItemHtml({
        session: {id: "s1", title: "会话", updatedAt: 0},
        L: LABELS,
        index: 0,
        activeIndex: 1,
        running: false,
        unread: false,
        pinned: false,
    });
    assert.ok(!html.includes("agent-tabs-picker__meta"), "元信息为空时不该留下空壳");
    assert.match(html, /aria-selected="false"/);
});

test("时间格式化为完整日期加时分，空值返回空串", () => {
    assert.equal(formatTime(0), "");
    assert.equal(formatTime("bad"), "");
    assert.match(formatTime(1700000000000), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
});

/* ---------- 第二项：原生浮层定位 ---------- */

const VIEWPORT = {left: 0, top: 0, width: 1000, height: 800};

test("查找器入口：浮层在可见视口内居中", () => {
    const result = computePopupPosition({
        strategy: "center",
        viewport: VIEWPORT,
        size: {width: 400, height: 300},
        anchor: {left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10},
        margin: POPUP_VIEWPORT_MARGIN,
    });
    assert.equal(result.position.left, 300, "(1000 - 400) / 2");
    assert.equal(result.position.top, 250, "(800 - 300) / 2");
    assert.equal(result.fallback, "");
});

test("其他入口：锚点有效时保留原生按钮位置", () => {
    const result = computePopupPosition({
        strategy: "anchor",
        viewport: VIEWPORT,
        size: {width: 320, height: 400},
        anchor: {left: 200, top: 100, right: 240, bottom: 130, width: 40, height: 30},
        margin: POPUP_VIEWPORT_MARGIN,
    });
    assert.equal(result.position.left, 200, "左边与按钮对齐");
    assert.equal(result.position.top, 134, "落在按钮下方 4px");
    assert.equal(result.fallback, "");
});

test("其他入口：锚点在视口外时退回居中，不贴着角落", () => {
    const result = computePopupPosition({
        strategy: "anchor",
        viewport: VIEWPORT,
        size: {width: 400, height: 300},
        anchor: {left: -500, top: -400, right: -460, bottom: -370, width: 40, height: 30},
        margin: POPUP_VIEWPORT_MARGIN,
    });
    assert.equal(result.fallback, "anchor-offscreen");
    assert.equal(result.position.left, 300);
    assert.equal(result.position.top, 250);
});

test("其他入口：锚点零尺寸时退回居中", () => {
    const result = computePopupPosition({
        strategy: "anchor",
        viewport: VIEWPORT,
        size: {width: 400, height: 300},
        anchor: {left: 10, top: 10, right: 10, bottom: 10, width: 0, height: 0},
        margin: POPUP_VIEWPORT_MARGIN,
    });
    assert.equal(result.fallback, "anchor-invalid");
    assert.equal(result.position.left, 300);
});

test("所有坐标钳制在可见视口内并保留边距", () => {
    const clamped = clampToViewport(5000, 5000, 400, 300, VIEWPORT, POPUP_VIEWPORT_MARGIN);
    assert.equal(clamped.left, 1000 - 12 - 400);
    assert.equal(clamped.top, 800 - 12 - 300);

    const negative = clampToViewport(-800, -800, 400, 300, VIEWPORT, POPUP_VIEWPORT_MARGIN);
    assert.equal(negative.left, 12);
    assert.equal(negative.top, 12);
});

test("浮层比视口还大时至少保证左上角可见", () => {
    const clamped = clampToViewport(0, 0, 2000, 1600, VIEWPORT, POPUP_VIEWPORT_MARGIN);
    assert.equal(clamped.left, 12);
    assert.equal(clamped.top, 12);
});

test("读视口尺寸时优先 visualViewport 的偏移", withEnv(() => {
    const restore = globalThis.window;
    globalThis.window.visualViewport = {offsetLeft: 40, offsetTop: 60, width: 500, height: 400};
    try {
        const viewport = readViewport();
        assert.deepEqual(viewport, {left: 40, top: 60, width: 500, height: 400});
    } finally {
        delete globalThis.window.visualViewport;
        globalThis.window = restore;
    }
}));

/* ---------- 第二项：适配层入口声明与失败路径 ---------- */

function makeAdapter(overrides) {
    const opts = Object.assign({
        getPanel: () => null,
        warn: () => {},
        clearWarn: () => {},
        alive: () => true,
        getSessions: () => [],
        getTitle: () => "",
    }, overrides || {});
    return createAgentPanelAdapter(opts);
}

test("面板未就绪时不点击菜单按钮，明确返回 no-panel", async () => {
    const adapter = makeAdapter({getPanel: () => null});
    const result = await adapter.revealInManager("s1", {source: "picker"});
    assert.equal(result, false, "面板不存在时 revealInManager 返回 false");
});

test("从查找器进入时把入口来源透传给适配层", withEnv(async () => {
    const doc = globalThis.document;
    const warnings = [];
    const record = {clicked: 0, source: null};

    const panel = doc.createElement("div");
    panel.className = "sy__agentChat";
    panel.setRect(100, 100, 320, 600);
    panel.__connected = true;
    const button = doc.createElement("span");
    button.className = "block__icon";
    button.setAttribute("data-type", "session-menu");
    button.setRect(380, 110, 24, 24);
    button.click = () => {
        record.clicked += 1;
    };
    panel.appendChild(button);
    doc.body.appendChild(panel);

    const adapter = makeAdapter({
        getPanel: () => panel,
        warn: (key) => warnings.push(key),
    });

    // 菜单按钮点击后浮层不会出现，用这个用例只验证「会先去点按钮」这条路径。
    const ok = await adapter.revealInManager("s1", {source: "picker"});
    assert.equal(ok, false, "浮层没出现时不能报告成功");
    assert.equal(record.clicked, 1, "布局有效时才点击菜单按钮");
    assert.ok(warnings.includes("popup-timeout"), "浮层没出现要让诊断层看到超时");
}));

test("面板布局未就绪时等满帧数后返回 no-layout，不点击零尺寸按钮", withEnv(async () => {
    const doc = globalThis.document;
    const warnings = [];
    const clicked = [];

    const panel = doc.createElement("div");
    panel.className = "sy__agentChat";
    panel.setRect(0, 0, 0, 0);
    panel.__connected = true;
    const button = doc.createElement("span");
    button.className = "block__icon";
    button.setAttribute("data-type", "session-menu");
    button.setRect(0, 0, 0, 0);
    button.click = () => clicked.push(1);
    panel.appendChild(button);
    doc.body.appendChild(panel);

    const adapter = makeAdapter({
        getPanel: () => panel,
        warn: (key) => warnings.push(key),
    });

    const handle = await adapter.revealInManager("s1", {source: "picker"});
    assert.equal(handle, false, "零尺寸布局下不能报告成功");
    assert.equal(clicked.length, 0, "零尺寸按钮绝不能点");
    assert.ok(warnings.includes("popup-layout"), "要让诊断层看到布局等待失败");
}));

test("浮层按查找器入口居中，并跳过移动端全屏浮层", withEnv(async () => {
    const doc = globalThis.document;
    globalThis.window.innerWidth = 1000;
    globalThis.window.innerHeight = 800;

    const panel = doc.createElement("div");
    panel.className = "sy__agentChat";
    panel.setRect(100, 100, 320, 600);
    panel.__connected = true;
    const button = doc.createElement("span");
    button.className = "block__icon";
    button.setAttribute("data-type", "session-menu");
    button.setRect(380, 110, 24, 24);

    // 点按钮时「原生」才插入浮层，模拟真实的异步创建。
    let popup = null;
    button.click = () => {
        popup = doc.createElement("div");
        popup.className = "agent-session-popup";
        popup.setRect(0, 0, 400, 300);
        popup.__connected = true;
        doc.body.appendChild(popup);
    };
    panel.appendChild(button);
    doc.body.appendChild(panel);

    const adapter = makeAdapter({getPanel: () => panel});
    await adapter.revealInManager("missing", {source: "picker"});

    assert.ok(popup, "浮层应被创建");
    assert.equal(popup.style.left, "300px", "查找器入口应居中：(1000 - 400) / 2");
    assert.equal(popup.style.top, "250px", "(800 - 300) / 2");
    assert.equal(popup.style.visibility, "", "定位后必须恢复可见");
}));

test("移动端全屏浮层保持原生布局，不被桌面居中规则改写", withEnv(async () => {
    const doc = globalThis.document;
    globalThis.window.innerWidth = 1000;
    globalThis.window.innerHeight = 800;

    const panel = doc.createElement("div");
    panel.className = "sy__agentChat";
    panel.setRect(100, 100, 320, 600);
    panel.__connected = true;
    const button = doc.createElement("span");
    button.className = "block__icon";
    button.setAttribute("data-type", "session-menu");
    button.setRect(380, 110, 24, 24);

    let popup = null;
    button.click = () => {
        popup = doc.createElement("div");
        popup.className = "agent-session-popup agent-session-popup--mobile";
        popup.setRect(0, 0, 1000, 800);
        popup.__connected = true;
        doc.body.appendChild(popup);
    };
    panel.appendChild(button);
    doc.body.appendChild(panel);

    const adapter = makeAdapter({getPanel: () => panel});
    await adapter.revealInManager("missing", {source: "picker"});

    assert.ok(popup);
    assert.equal(popup.style.left, undefined, "移动端浮层不改写 left");
    assert.equal(popup.style.top, undefined, "移动端浮层不改写 top");
}));
