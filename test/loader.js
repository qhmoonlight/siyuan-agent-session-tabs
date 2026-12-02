/**
 * 极简加载适配层：把 index.js 原样读进 node:vm 里跑。
 *
 * 为什么不改源码：index.js 顶部 require("siyuan") 必须拿到真实的思源运行时，
 * 顶部还有 window / document。测试只需要拿到 AgentTabBar 这个类，
 * 所以桩掉 require 与浏览器全局，再在内存里追加一行导出语句即可。
 * 源码一个字节都不改，打包出去的 index.js 与测试跑的完全一致。
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SOURCE_PATH = path.join(__dirname, "..", "index.js");

/** 让悬挂的定时器不阻塞进程退出。 */
function unrefable(handle) {
    if (handle && typeof handle.unref === "function") {
        handle.unref();
    }
    return handle;
}

function createWindow() {
    return {
        setTimeout: (fn, ms) => unrefable(setTimeout(fn, ms)),
        clearTimeout: (handle) => clearTimeout(handle),
        setInterval: (fn, ms) => unrefable(setInterval(fn, ms)),
        clearInterval: (handle) => clearInterval(handle),
        siyuan: undefined,
        CSS: undefined,
    };
}

function createDocument() {
    return {
        visibilityState: "visible",
        querySelector: () => null,
        addEventListener: () => {},
        removeEventListener: () => {},
    };
}

/**
 * 在沙箱里加载 index.js，返回其中的 AgentTabBar 与常用常量。
 *
 * @param {{fetchPost?: Function, window?: object, document?: object}} options
 */
function loadAgentTabBar(options) {
    const opts = options || {};
    const source = fs.readFileSync(SOURCE_PATH, "utf8");
    const fetchPost = opts.fetchPost || (() => {});
    const win = opts.window || createWindow();
    const doc = opts.document || createDocument();

    const logs = [];
    const fakeConsole = {
        log: (...args) => logs.push({level: "log", args}),
        warn: (...args) => logs.push({level: "warn", args}),
        error: (...args) => logs.push({level: "error", args}),
    };

    class Plugin {
        constructor(options_) {
            this.options = options_;
        }
    }

    const sandbox = {
        window: win,
        document: doc,
        console: fakeConsole,
        navigator: {clipboard: {writeText: async () => {}}},
        module: {exports: {}},
        exports: {},
        require: (name) => {
            if (name === "siyuan") {
                return {
                    Plugin,
                    Menu: class {},
                    Dialog: class {},
                    showMessage: () => {},
                    fetchPost,
                };
            }
            throw new Error("测试桩里没有实现 require(" + name + ")");
        },
    };
    sandbox.globalThis = sandbox;

    const tail = [
        "",
        ";module.exports.AgentTabBar = AgentTabBar;",
        ";module.exports.internals = {",
        "    SESSIONS_PAGE_SIZE, SESSIONS_MAX_PAGES, SESSIONS_PAGE_RETRY,",
        "    POLL_BACKOFF_STEPS, SWITCH_TIMEOUT, COMPACT_WIDTH, PLUGIN_VERSION,",
        "};",
        "",
    ].join("\n");

    const script = new vm.Script(source + tail, {filename: SOURCE_PATH});
    script.runInContext(vm.createContext(sandbox));

    const exported = sandbox.module.exports;
    if (typeof exported.AgentTabBar !== "function") {
        throw new Error("没能从 index.js 里取到 AgentTabBar");
    }
    return {
        AgentTabBar: exported.AgentTabBar,
        PluginType: exported,
        internals: exported.internals,
        logs,
        window: win,
        document: doc,
    };
}

module.exports = {loadAgentTabBar, createWindow, createDocument, SOURCE_PATH};
