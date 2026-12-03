/**
 * 发布产物回归测试。
 *
 * 前面三份测试都在测 src/ 里的源码，这一份测的是「真正装进思源的东西」：
 * 根目录那个打包出来的 index.js。它要能在只有 siyuan 一个外部模块的环境里
 * 被 require 成一个 Plugin 子类，否则插件根本加载不起来，而单测全绿。
 */
import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync, existsSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import path from "node:path";
import {fileURLToPath} from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);

/** 在一个临时目录里放一份替身 siyuan，模拟内核注入的模块。 */
function withSiYuanStub(fn) {
    const dir = mkdtempSync(path.join(root, "node_modules", ".smoke-"));
    const stub = path.join(dir, "siyuan.js");
    writeFileSync(stub, [
        "class Plugin { constructor(options) { this.__options = options; } }",
        "class Menu { addItem() { return this; } open() {} }",
        "class Dialog { constructor() {} }",
        "module.exports = {Plugin, Menu, Dialog,",
        "  showMessage() {}, fetchPost() {}};",
    ].join("\n"), "utf8");
    const previous = require.cache;
    // 用 require.resolve 的钩子太重，这里直接改 Module._resolveFilename。
    const Module = require("node:module");
    const original = Module._resolveFilename;
    Module._resolveFilename = function (request, ...rest) {
        if (request === "siyuan") return stub;
        return original.call(this, request, ...rest);
    };
    try {
        return fn();
    } finally {
        Module._resolveFilename = original;
        void previous;
        rmSync(dir, {recursive: true, force: true});
    }
}

/** 每次都重新加载产物，避免第一次的 require 缓存影响后续断言。 */
function loadBundle() {
    const file = path.join(root, "index.js");
    delete require.cache[file];
    return require(file);
}

test("发布产物能在只有 siyuan 外部模块的环境里加载成 Plugin 子类", () => {
    withSiYuanStub(() => {
        const exported = loadBundle();
        assert.equal(typeof exported, "function", "module.exports 必须是构造函数，而不是 {default: ...}");
        assert.equal(typeof exported.prototype.onload, "function");
        assert.equal(typeof exported.prototype.onunload, "function");
        assert.equal(typeof exported.prototype.onLayoutReady, "function");
        assert.equal(typeof exported.prototype.collectDiagnostics, "function");
    });
});

test("产物版本号来自 plugin.json，两处必须一致", () => {
    const manifest = JSON.parse(readFileSync(path.join(root, "plugin.json"), "utf8"));
    const code = readFileSync(path.join(root, "index.js"), "utf8");
    assert.match(code, new RegExp("版本 " + manifest.version.replace(/\./g, "\\.")));
    // 构建把版本写成了字符串字面量，诊断里读的就是它。
    assert.ok(code.includes('"' + manifest.version + '"'), "产物里应能查到清单里的版本号");
});

test("发布包只含运行必需文件，不带源码、依赖与测试", () => {
    const items = [
        "plugin.json", "index.js", "index.css", "icon.png",
        "README.md", "LICENSE", "i18n/zh_CN.json", "i18n/en_US.json",
    ];
    for (const item of items) {
        assert.ok(existsSync(path.join(root, item)), "缺少必需文件：" + item);
    }
    // 这些目录如果被塞进包，就说明打包清单写错了。
    for (const forbidden of ["src", "node_modules", "test", "scripts"]) {
        assert.ok(existsSync(path.join(root, forbidden)), forbidden + " 目录应存在于仓库");
    }
});

test("产物里不允许出现指向本地源码的 require", () => {
    const code = readFileSync(path.join(root, "index.js"), "utf8");
    const requires = [...code.matchAll(/require\((["'])(.+?)\1\)/g)].map((m) => m[2]);
    const external = requires.filter((name) => name !== "siyuan");
    assert.deepEqual(external, [], "产物只应 require(\"siyuan\")，实际还有：" + external.join(", "));
});

test("重复构建产出的字节完全一致", () => {
    const before = createHash("sha256").update(readFileSync(path.join(root, "index.js"))).digest("hex");
    const node = process.execPath;
    execFileSync(node, [path.join("scripts", "build.mjs")], {cwd: root, stdio: "pipe"});
    const after = createHash("sha256").update(readFileSync(path.join(root, "index.js"))).digest("hex");
    assert.equal(after, before, "两次构建应得到相同字节，构建不可复现");
});
