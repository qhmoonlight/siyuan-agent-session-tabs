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
import {makeEvent} from "./dom-stub.js";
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
    assert.equal(result.ok, false, "面板不存在时不能报告成功");
    assert.equal(result.fail, "no-panel", "失败码要能让调用方区分卡在哪一步");
    assert.equal(result.located, false);
    assert.equal(result.source, "picker", "入口来源要原样带回");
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
    const result = await adapter.revealInManager("s1", {source: "picker"});
    assert.equal(result.ok, false, "浮层没出现时不能报告成功");
    assert.equal(result.fail, "no-popup", "要说明是浮层没出现，而不是布局或按钮的问题");
    assert.equal(result.stage, "popup", "失败阶段要记录下来便于排查");
    assert.equal(result.source, "picker");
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

    const result = await adapter.revealInManager("s1", {source: "picker"});
    assert.equal(result.ok, false, "零尺寸布局下不能报告成功");
    assert.equal(result.fail, "no-layout", "要说明是布局没稳定，而不是浮层没出现");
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

/* ---------- 0.3.2：适配层的布局等待与打开确认 ---------- */

/** 造一个面板 + 菜单按钮；click 时由用例决定浮层怎么出现。 */
function makePanelWithButton(doc, onMenuClick) {
    const panel = doc.createElement("div");
    panel.className = "sy__agentChat";
    panel.setRect(100, 100, 320, 600);
    panel.__connected = true;
    const button = doc.createElement("span");
    button.className = "block__icon";
    button.setAttribute("data-type", "session-menu");
    button.setRect(380, 110, 24, 24);
    button.click = onMenuClick || (() => {});
    panel.appendChild(button);
    doc.body.appendChild(panel);
    return {panel, button};
}

function makePopup(doc, className, rect) {
    const popup = doc.createElement("div");
    popup.className = className || "agent-session-popup";
    popup.setRect.apply(popup, rect || [0, 0, 400, 300]);
    popup.__connected = true;
    doc.body.appendChild(popup);
    return popup;
}

test("布局从零变有效后仍能打开，只是多等几帧", withEnv(async () => {
    const doc = globalThis.document;
    const {panel, button} = makePanelWithButton(doc, () => {
        makePopup(doc);
    });
    // 头几帧是展开动画的中间态：零尺寸，随后才有效。
    panel.setRect(0, 0, 0, 0);
    button.setRect(0, 0, 0, 0);
    setTimeout(() => {
        panel.setRect(100, 100, 320, 600);
        button.setRect(380, 110, 24, 24);
    }, 25);

    const adapter = makeAdapter({getPanel: () => panel});
    const result = await adapter.revealInManager("s1", {source: "picker"});
    assert.equal(result.ok, true, "布局最终有效时应成功");
    assert.equal(result.located, false, "没有任何会话项，定位失败但打开成功");
    assert.equal(result.stage, "item", "阶段要标成卡在定位");
}));

test("按钮持续零尺寸时不点击，等满上限返回 no-layout", withEnv(async () => {
    const doc = globalThis.document;
    let clicked = 0;
    const {panel} = makePanelWithButton(doc, () => {
        clicked += 1;
    });
    panel.setRect(0, 0, 0, 0);
    panel.lastElementChild.setRect(0, 0, 0, 0);

    const adapter = makeAdapter({getPanel: () => panel});
    const result = await adapter.revealInManager("s1", {});
    assert.equal(result.fail, "no-layout");
    assert.equal(result.stage, "layout", "失败阶段要能指出是布局问题");
    assert.equal(clicked, 0, "零尺寸按钮一次都不能点");
    assert.equal(result.rect, "0,0 0x0", "要带上矩形摘要，便于区分零尺寸和离屏");
    // 只有 rect 一个矩形的话，面板为 0、按钮为 0、按钮不属于这个面板
    // 三种情况在诊断行里长得一模一样，修法却完全不同，所以逐项都要带出来。
    assert.match(result.layout, /panel:ok/, "要标明面板还在");
    assert.match(result.layout, /btn:ok/, "要标明按钮还在");
    assert.match(result.layout, /own:ok/, "要标明按钮确实属于这个面板");
    assert.match(result.layout, /prect:0,0 0x0/, "要带面板矩形");
    assert.match(result.layout, /brect:0,0 0x0/, "要带按钮矩形");
    // 只知道「矩形是 0」不够，还得知道是哪一层把它压没的。
    assert.match(result.layout, /chain:/, "要带上祖先生成链");
    assert.match(result.layout, /chain:[^<]*< /, "祖先链至少要走出两层，否则定位不到压没它的那一层");
}));

test("按钮离屏但尺寸有效时仍按锚点打开，不误判为布局失败", withEnv(async () => {
    const doc = globalThis.document;
    globalThis.window.innerWidth = 1000;
    globalThis.window.innerHeight = 800;
    const {panel, button} = makePanelWithButton(doc, () => {
        makePopup(doc);
    });
    // 面板在视口右侧之外，但 rect 非零：这种情况应该继续走，交给定位钳制。
    panel.setRect(1200, 100, 320, 600);
    button.setRect(1400, 110, 24, 24);

    const adapter = makeAdapter({getPanel: () => panel});
    const result = await adapter.revealInManager("", {});
    assert.equal(result.ok, true, "离屏但非零的按钮不算布局失败");
}));

test("浮层延迟创建时能等到，不提前判失败", withEnv(async () => {
    const doc = globalThis.document;
    const {panel} = makePanelWithButton(doc, () => {
        // 原生是先请求第一页再插浮层，这里故意晚 60ms。
        setTimeout(() => {
            makePopup(doc);
        }, 60);
    });

    const adapter = makeAdapter({getPanel: () => panel});
    const result = await adapter.revealInManager("", {source: "picker"});
    assert.equal(result.ok, true, "延迟创建也应该等到");
}));

test("浮层创建了但不可见时明确报 invisible，而不是报告成功", withEnv(async () => {
    const doc = globalThis.document;
    const {panel} = makePanelWithButton(doc, () => {
        const popup = makePopup(doc);
        popup.style.display = "none";
    });
    const warnings = [];

    const adapter = makeAdapter({
        getPanel: () => panel,
        warn: (key) => warnings.push(key),
    });
    const result = await adapter.revealInManager("", {source: "picker"});
    assert.equal(result.ok, false, "不可见的浮层不能算打开成功");
    assert.equal(result.fail, "invisible");
    assert.equal(result.stage, "visible");
    assert.ok(warnings.includes("popup-invisible"), "要让诊断层看到不可见");
}));

test("没有活动会话时打开即成功，located 视为完成", withEnv(async () => {
    const doc = globalThis.document;
    const {panel} = makePanelWithButton(doc, () => {
        makePopup(doc);
    });
    const adapter = makeAdapter({getPanel: () => panel});
    const result = await adapter.revealInManager("", {source: "picker"});
    assert.equal(result.ok, true);
    assert.equal(result.located, true, "没有目标就没有定位失败这回事");
}));

test("有目标但列表里没有时保留浮层，不报打开失败", withEnv(async () => {
    const doc = globalThis.document;
    const {panel} = makePanelWithButton(doc, () => {
        makePopup(doc);
    });
    const adapter = makeAdapter({getPanel: () => panel});
    const result = await adapter.revealInManager("ghost", {source: "picker"});
    assert.equal(result.ok, true, "浮层确实开了");
    assert.equal(result.located, false, "但目标没定位到");
}));

test("管理入口不复用「先隐藏再定位」策略，浮层创建后立刻可见", withEnv(async () => {
    const doc = globalThis.document;
    let hiddenDuringCreate = null;
    const {panel} = makePanelWithButton(doc, () => {
        const popup = makePopup(doc);
        // click 那一刻读一次：如果是内部操作，这里会被设成 hidden。
        hiddenDuringCreate = popup.style.visibility;
    });
    const adapter = makeAdapter({getPanel: () => panel});
    await adapter.revealInManager("", {source: "picker"});
    assert.equal(hiddenDuringCreate, undefined, "管理入口不该把浮层先藏起来");
}));

test("矩形一直在变时不再死等，继续打开并由定位兜底", withEnv(async () => {
    const doc = globalThis.document;
    globalThis.window.innerWidth = 1000;
    globalThis.window.innerHeight = 800;
    let clicks = 0;
    const {panel, button} = makePanelWithButton(doc, () => {
        clicks += 1;
        makePopup(doc);
    });
    // 每帧都在动的按钮：尺寸始终有效，但 left 每次都不一样，
    // sameRect 永远不成立。0.3.2 首版在这里 100% 报「布局未稳定」。
    let shift = 0;
    button.getBoundingClientRect = () => {
        shift += 3;
        return {left: 380 + shift, top: 110, width: 24, height: 24,
            right: 404 + shift, bottom: 134};
    };

    const adapter = makeAdapter({getPanel: () => panel});
    const result = await adapter.revealInManager("", {source: "picker"});
    assert.equal(result.ok, true, "矩形不稳定不该导致整次打开失败");
    assert.equal(clicks, 1, "按钮量到过正尺寸，应该真的点下去");
}));

test("按钮从头到尾零尺寸时不因为「还在」就强行点击", withEnv(async () => {
    const doc = globalThis.document;
    let clicks = 0;
    const {panel, button} = makePanelWithButton(doc, () => {
        clicks += 1;
        makePopup(doc);
    });
    // 面板在，按钮也在，但从来没有正尺寸：面板其实没展开或没渲染好。
    button.setRect(0, 0, 0, 0);
    button.getBoundingClientRect = () => ({left: 0, top: 0, width: 0, height: 0,
        right: 0, bottom: 0});

    const adapter = makeAdapter({getPanel: () => panel});
    const result = await adapter.revealInManager("", {source: "picker"});
    assert.equal(result.ok, false, "一次正尺寸都没量到，不能算可用");
    assert.equal(result.fail, "no-layout");
    assert.equal(clicks, 0, "零尺寸按钮一次都不能点");
}));

test("按钮被样式隐藏（思源 .file-tree 顶栏图标悬停才显示）时照样能打开", withEnv(async () => {
    // 真实场景：.file-tree .block__icons 里的图标默认 display:none，
    // 只有 .file-tree:hover 才 display:flex。用户从查找器点「打开会话管理」时
    // 鼠标在查找器上，面板没有 :hover，按钮矩形必然是 0×0。
    // 这不是「布局没就绪」，得继续点，位置由 settlePopup 重新居中。
    const doc = globalThis.document;
    let clicks = 0;
    const {panel, button} = makePanelWithButton(doc, () => {
        clicks += 1;
        makePopup(doc);
    });
    button.style.display = "none";
    button.setRect(0, 0, 0, 0);

    const adapter = makeAdapter({getPanel: () => panel});
    const result = await adapter.revealInManager("", {source: "picker"});
    assert.equal(clicks, 1, "样式隐藏不等于不能点，仍然要发起一次点击");
    assert.equal(result.ok, true, "样式隐藏不该被当成布局失败");
    assert.equal(result.located, true, "没有目标会话时打开即算完成");
}));

test("被样式隐藏时浮层仍按查找器入口居中，不落到左上角", withEnv(async () => {
    const doc = globalThis.document;
    globalThis.innerWidth = 1000;
    globalThis.innerHeight = 800;
    const {panel, button} = makePanelWithButton(doc, () => {
        const popup = makePopup(doc);
        popup.setRect(0, 0, 320, 400);
    });
    button.style.display = "none";
    button.setRect(0, 0, 0, 0);

    const adapter = makeAdapter({getPanel: () => panel});
    const result = await adapter.revealInManager("", {source: "picker"});
    const popup = doc.querySelector(".agent-session-popup");
    assert.equal(result.ok, true);
    assert.equal(popup.style.left, "340px", "1000 宽、320 的浮层要居中到 340");
    assert.equal(popup.style.top, "200px", "800 高、400 的浮层要居中到 200");
}));

test("样式不可见但仍是 display:none 的按钮不会被判成布局就绪后又当缺点", withEnv(async () => {
    // 反向确认：isHiddenByStyle 只认 display/visibility，
    // 不会把「正常显示但尺寸为 0」也算成可用 —— 那种情况仍然要判 no-layout。
    const doc = globalThis.document;
    let clicks = 0;
    const {panel, button} = makePanelWithButton(doc, () => {
        clicks += 1;
    });
    button.style.display = "flex";
    button.setRect(0, 0, 0, 0);
    button.getBoundingClientRect = () => ({left: 0, top: 0, width: 0, height: 0,
        right: 0, bottom: 0});

    const adapter = makeAdapter({getPanel: () => panel});
    const result = await adapter.revealInManager("", {});
    assert.equal(result.fail, "no-layout", "显示着但尺寸为 0，才算真的布局没就绪");
    assert.equal(clicks, 0, "这种按钮一次都不能点");
}));

/* ---------- 原生重命名完成后立即刷新 ---------- */

function makeRenameFixture(doc, hooks) {
    const panel = doc.createElement("div");
    panel.className = "sy__agentChat";
    panel.__connected = true;
    doc.body.appendChild(panel);

    const popup = doc.createElement("div");
    popup.className = "agent-session-popup";
    popup.__connected = true;
    doc.body.appendChild(popup);

    const item = doc.createElement("div");
    item.className = "b3-list-item";
    item.setAttribute("data-id", "s1");
    popup.appendChild(item);

    const renameBtn = doc.createElement("span");
    renameBtn.className = "b3-list-item__action";
    renameBtn.setAttribute("aria-label", "重命名");
    let input = null;
    renameBtn.addEventListener("click", () => {
        input = doc.createElement("input");
        item.appendChild(input);
    });
    item.appendChild(renameBtn);
    return {panel, popup, item, renameBtn, getInput: () => input};
}

test("原生重命名回车后通知上层刷新，不等下一轮轮询", withEnv(async () => {
    const doc = globalThis.document;
    const fixture = makeRenameFixture(doc);
    const done = [];
    const adapter = makeAdapter({
        getPanel: () => fixture.panel,
        onRenameDone: (id) => done.push(id),
    });

    const result = await adapter.nativeAction("s1", "rename");
    assert.equal(result.ok, true);
    await new Promise((resolve) => setTimeout(resolve, 70));
    const input = fixture.getInput();
    assert.ok(input, "点击重命名后原生输入框应出现并接管编辑");
    assert.equal(doc.activeElement, input, "输入框应获得焦点，用户可直接输入");

    input.dispatchEvent(makeEvent("keydown", {key: "Enter"}));
    assert.equal(done.length, 0, "刚按下回车时先不刷新，等原生保存一拍");
    await new Promise((resolve) => setTimeout(resolve, 220));
    assert.deepEqual(done, ["s1"], "回车结束编辑后应主动通知上层刷新");
}));

test("原生重命名失焦也会通知且只通知一次", withEnv(async () => {
    const doc = globalThis.document;
    const fixture = makeRenameFixture(doc);
    const done = [];
    const adapter = makeAdapter({
        getPanel: () => fixture.panel,
        onRenameDone: (id) => done.push(id),
    });

    await adapter.nativeAction("s1", "rename");
    await new Promise((resolve) => setTimeout(resolve, 70));
    const input = fixture.getInput();
    assert.ok(input);

    input.dispatchEvent(makeEvent("blur"));
    input.dispatchEvent(makeEvent("change", {target: input}));
    input.dispatchEvent(makeEvent("keydown", {key: "Enter"}));
    await new Promise((resolve) => setTimeout(resolve, 220));
    assert.deepEqual(done, ["s1"], "失焦、change、回车叠加只触发一次刷新");
}));

test("重命名结束前插件已卸载时不再通知", withEnv(async () => {
    const doc = globalThis.document;
    const fixture = makeRenameFixture(doc);
    let alive = true;
    const done = [];
    const adapter = makeAdapter({
        getPanel: () => fixture.panel,
        alive: () => alive,
        onRenameDone: (id) => done.push(id),
    });

    await adapter.nativeAction("s1", "rename");
    await new Promise((resolve) => setTimeout(resolve, 70));
    fixture.getInput().dispatchEvent(makeEvent("keydown", {key: "Enter"}));
    alive = false;
    await new Promise((resolve) => setTimeout(resolve, 220));
    assert.deepEqual(done, [], "卸载后回调不得再触发刷新");
}));
