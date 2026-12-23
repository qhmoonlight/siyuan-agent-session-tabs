# Agent Session Tabs 0.5.2 发布复测记录

- 版本：0.5.2（`plugin.json`；构建产物根目录 `index.js` / `index.css`）
- 日期：2026-12-23
- 环境：Linux aarch64，思源笔记 3.9.0（当前最新版）
- 前端类型：桌面端（Electron，MyNotes 工作区）
- 本轮变更：将「会话重命名后标签栏即时刷新」修复以 0.5.1 之后的语义化版本 0.5.2 发布（集市已上架版本为 0.5.1，集市校验要求更新包提高版本号）

> 记录原则：只写本机实际观察到的结果。功能代码与 0.5.1 一致，仅版本号提升并重新构建、重新打包。

## 1. 自动化检查与构建

| 项目 | 结果 |
| --- | --- |
| 单元测试 | `npm test`：17 个测试文件、260 项全部通过（260 pass / 0 fail） |
| 构建 | `node scripts/build.mjs` 通过，版本 0.5.2；`index.js` 259475 B，`index.css` 26571 B |
| 构建一致性 | `node scripts/build.mjs --check` 通过 |
| 发布包 | `python3 build_zip.py` 生成 `dist/package.zip`，118763 B，SHA-256 `957919dca92a5076da26fdfeb52a0e3f27c9e22b7afa21744c8b4fc0439249ad` |
| 发布包内容 | `plugin.json`（version 0.5.2）、`index.js`、`index.css`、`icon.png`、`README.md`、`LICENSE`、`i18n/zh_CN.json`、`i18n/en_US.json`；包内 `index.js` SHA-256 与根目录产物一致 |
| 产物校验值 | `index.js` `1ebc60b45bb18dfc73ff9fee78389ff86acb81cea764835ecaafdc7e297d13ff`；`index.css` `c4e7b8322eb3dc183546e4bb250efef00faa1cd4c097e1f6a6acf7225036799b` |

## 2. 思源 3.9.0 · 桌面端（Electron）

本地 MyNotes 插件目录已替换为本次 0.5.2 构建产物并重启思源；`/api/bazaar/getInstalledPlugin`（frontend desktop）返回 `version: "0.5.2"`。打开智能体面板后标签栏两个页签正常显示。

| 检查项 | 结果 |
| --- | --- |
| 重命名即时刷新 | 右键“记账”页签 → 重命名 → 输入“记账复测2”并回车，标签栏约 169ms 内更新为新标题 |
| 恢复原标题 | 再改回“记账”，标签栏约 161ms 内更新；测试后已恢复原标题并关闭原生会话浮层 |
| 回归测试 | 新增 3 项重命名回归测试（含回车刷新、失焦单次通知、卸载后不通知），全部通过 |

## 3. 未覆盖项说明

- 本轮只验证最新版思源 3.9.0 桌面端；旧版思源不再作为兼容性验收条件。
- 移动端布局与设置面板自 0.5.1 起未改动，本轮未重复截图验证。
