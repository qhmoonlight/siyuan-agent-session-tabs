/**
 * 构建脚本。
 *
 * 把 src/ 打成仓库根目录的单文件 index.js（CommonJS），并把 src/styles/index.css
 * 复制成根 index.css。插件发布包只需要这两个产物加清单，源码目录不进包。
 *
 * 版本号只有一个出处：plugin.json。构建时用 define 注入，
 * 这样 index.js 里不再手写版本号，也不会出现「清单改了、代码忘了改」。
 *
 * 用法：
 *   node scripts/build.mjs           构建并写盘
 *   node scripts/build.mjs --check   只比对，不写盘（CI / 发布前检查产物是否最新）
 */
import {build} from "esbuild";
import {readFile, writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "index.js");
const cssSource = path.join(root, "src", "styles", "index.css");
const cssTarget = path.join(root, "index.css");

const checkOnly = process.argv.includes("--check");

const manifest = JSON.parse(await readFile(path.join(root, "plugin.json"), "utf8"));
const version = manifest.version;
if (!version) {
    console.error("plugin.json 缺少 version 字段，构建中止");
    process.exit(1);
}

const banner = `/* 本文件由 scripts/build.mjs 从 src/ 构建生成，请勿直接编辑。版本 ${version} */`;

const result = await build({
    entryPoints: [path.join(root, "src", "index.js")],
    bundle: true,
    format: "cjs",
    platform: "browser",
    target: ["es2020"],
    // 思源在内核里注入 siyuan 模块，不能打进产物。
    external: ["siyuan"],
    define: {
        __PLUGIN_VERSION__: JSON.stringify(version),
    },
    banner: {js: banner},
    // esbuild 的 cjs 输出会把 export default 放到 exports.default 上，
    // 而思源要求 module.exports 本身就得是 Plugin 的子类。
    // 这里在末尾把 default 提到顶层，产物才能被内核直接 require。
    footer: {js: "module.exports = module.exports.default;"},
    outfile: outFile,
    write: false,
    charset: "utf8",
    legalComments: "none",
});

const code = result.outputFiles[0].text;
const css = await readFile(cssSource, "utf8");

if (checkOnly) {
    let ok = true;
    const currentJs = await readFile(outFile, "utf8").catch(() => "");
    if (currentJs !== code) {
        console.error("index.js 与源码不一致，请重新运行 node scripts/build.mjs");
        ok = false;
    }
    const currentCss = await readFile(cssTarget, "utf8").catch(() => "");
    if (currentCss !== css) {
        console.error("index.css 与 src/styles/index.css 不一致");
        ok = false;
    }
    process.exit(ok ? 0 : 1);
}

await writeFile(outFile, code, "utf8");
await writeFile(cssTarget, css, "utf8");
console.log("built index.js (" + Buffer.byteLength(code, "utf8") + " B) and index.css (" +
    Buffer.byteLength(css, "utf8") + " B) for version " + version);
