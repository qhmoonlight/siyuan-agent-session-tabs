/**
 * 原生设置入口的回归测试：
 * 覆写 openSetting 让集市齿轮出现、设置对话框单例、齿轮焦点回归。
 */
import test from "node:test";
import assert from "node:assert/strict";
import module from "node:module";
import {readFileSync} from "node:fs";

import {installGlobals, makeLabels} from "./fixtures/context.js";
import {DEFAULT_SETTINGS} from "../src/constants.js";

const STUB_URL = new URL("./siyuan-stub.mjs", import.meta.url).href;
module.registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") {
            return {url: STUB_URL, shortCircuit: true};
        }
        return nextResolve(specifier, context);
    },
});

const {resetStub, dialogs, Plugin} = await import("./siyuan-stub.mjs");
const {default: AgentSessionTabs} = await import("../src/index.js");
const {openSettingsDialog} = await import("../src/ui/settings.js");
const {FALLBACK_LABELS} = await import("../src/utils/labels.js");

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

function makePlugin(overrides) {
    return Object.assign({
        name: "siyuan-agent-session-tabs",
        L: makeLabels({settings: "智能体会话标签页设置"}),
        settings: Object.assign({}, DEFAULT_SETTINGS),
        collectDiagnostics: () => ({text: ""}),
        applyHotkeys() {},
        queueSave() {},
        isAlive: () => true,
        contentIndex: null,
    }, overrides || {});
}

function addCard(doc, name) {
    const card = doc.createElement("div");
    card.className = "b3-card";
    card.setAttribute("data-name", name || "siyuan-agent-session-tabs");
    card.innerHTML = '<span class="block__icon" data-type="setting"><svg></svg></span>';
    doc.body.appendChild(card);
    return {card, gear: card.querySelector('[data-type="setting"]')};
}

test("openSetting 覆写原生入口并复用现有 openSettings", withEnv(async () => {
    assert.equal(typeof AgentSessionTabs.prototype.openSetting, "function");
    assert.notEqual(AgentSessionTabs.prototype.openSetting, Plugin.prototype.openSetting,
        "覆写后 hasPluginSetting 才会为真，思源才会渲染齿轮");
    const plugin = new AgentSessionTabs();
    let calls = 0;
    plugin.openSettings = () => {
        calls += 1;
        return "opened";
    };
    assert.equal(plugin.openSetting(), "opened");
    assert.equal(calls, 1);
    assert.equal(plugin.baseOpenSettingCalled, undefined, "不能调用基类默认实现");
}));

test("设置对话框单例、齿轮 tabindex 与关闭后的焦点回归", withEnv(async () => {
    resetStub();
    const {gear} = addCard(document);
    const plugin = makePlugin();

    const first = openSettingsDialog(plugin);
    assert.equal(first.title, "智能体会话标签页设置");
    assert.equal(gear.getAttribute("tabindex"), "-1", "原生齿轮是 span，需要 tabindex 才能聚焦");

    const second = openSettingsDialog(plugin);
    assert.equal(second, first, "重复点击齿轮不应叠出第二个设置对话框");
    assert.equal(dialogs.length, 1);

    document.body.focus();
    first.destroy();
    assert.equal(document.activeElement, gear, "关闭后焦点应回到齿轮");

    const third = openSettingsDialog(plugin);
    assert.notEqual(third, first, "关闭后应能再次打开新对话框");
    assert.equal(dialogs.length, 2);
    third.destroy();
}));

test("隐藏的齿轮不参与单例焦点回归，也不会报错", withEnv(async () => {
    resetStub();
    const {gear} = addCard(document);
    gear.style.display = "none";
    const plugin = makePlugin();
    const dialog = openSettingsDialog(plugin);
    assert.equal(gear.hasAttribute("tabindex"), false);
    document.body.focus();
    dialog.destroy();
    assert.notEqual(document.activeElement, gear);
}));

test("正在关闭的对话框不会被复用", withEnv(async () => {
    resetStub();
    const {gear} = addCard(document);
    const plugin = makePlugin();
    const first = openSettingsDialog(plugin);
    // 真 Dialog.destroy() 会立刻打上这个标记，但元素要等下一轮事件循环才移除。
    first.element.dataset = {dialogClosing: "true"};
    const second = openSettingsDialog(plugin);
    assert.notEqual(second, first, "关闭中的旧对话框不应挡住新一次打开");
    assert.equal(dialogs.length, 2);
    document.body.focus();
    first.destroy();
    assert.notEqual(document.activeElement, gear,
        "旧对话框关闭时不能把焦点从已经打开的新对话框抢回齿轮");
    second.destroy();
    assert.equal(document.activeElement, gear, "新对话框关闭后焦点仍应回到齿轮");
}));

test("设置标题与两个菜单入口使用同一份文案", () => {
    assert.equal(FALLBACK_LABELS.settings, "智能体会话标签页设置");
    const zh = JSON.parse(readFileSync(new URL("../i18n/zh_CN.json", import.meta.url), "utf8"));
    const en = JSON.parse(readFileSync(new URL("../i18n/en_US.json", import.meta.url), "utf8"));
    assert.equal(zh.settings, "智能体会话标签页设置");
    assert.equal(en.settings, "Agent Session Tabs settings");
});
