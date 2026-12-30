# Agent Session Tabs 0.6.0 开发记录

- 日期：2026-12-30
- 基线版本：0.5.2
- 计划来源：「检查更新计划」会话中的 0.6.0 修订计划
- 环境：Linux aarch64，思源笔记 3.9.1，Node v24.24.0，pnpm 12.29.0，Google Chrome 159.0.8154.58（浏览器桌面端复测）

## 阶段 0：准备与数据采集

### 0.1 基线

- `git log`：`3266d56 Release 0.5.2`
- 标签：`0.5.2` 指向 `3266d56`
- 未新建发布分支（计划不强制）；回退使用标签 `0.5.2` 或提交 `3266d56`。

### 0.2 环境自检

- `pnpm install` 完成（提示忽略 `esbuild@0.28.2` 的构建脚本，属环境提示，不影响构建与测试）。
- `pnpm run check` 通过。
- `npm test`：17 个测试文件、260 项全部通过（260 pass / 0 fail），符合 0.5.2 基线。

### 0.3 使用规模记录

- 常用会话数量：5 个（问问天南海北、记账、《计量法》学习、根据《计量法》闪卡样式制作第4题闪卡、将计量法实施细则内容复制到法律法规文件夹的新文档）。
- 单个会话大致长度（正文范围，entries / 字符 / 段）：`20261221144334-x503byx` 129 / 5273 / 23；`20261223105519-7cjfkvs` 36 / 1842 / 8；`20261223161628-vyhuucy` 1604 / 21173 / 205；`20261225154433-5xsjw10` 99 / 1754 / 15；`20261229085820-u3b2tjc` 166 / 2970 / 53。
- 设置页正文索引显示：5 个会话、87898 字节（约 85.8 KB），目录内 5 个条目文件 + 1 份清单。
- 扩展范围实测字符规模（同一批会话）：约 663850 / 51194 / 2085044 / 1006349 / 908708，合计约 2.8M 字符，明显大于正文范围的 70K 字符左右。

### 0.4 多窗口频率

- 数据来源：思源日志 `app.log`，覆盖 2026-12-22 至 2026-12-30（约一周）。
- 观察结果：26 条 `preparing startup window`、20 条 `exited ui`；`second-instance` 被单实例锁拒绝的记录仅 4 次（12-23 3 次、12-29 1 次）；未见同时打开两个窗口的持续使用记录；检查时仅 1 个 renderer 进程。
- 结论：一周内同时打开多个思源窗口的天数为 0，多窗口使用频率低。

## 阶段 1：索引观测补全与性能基准（S2）

### 1.1 索引最近更新时间

- `src/state/content-index-storage.js`：清单读写增加 `lastWriteAt`；`writeManifest()` 每次成功写入清单时记录 `Date.now()`，写失败回滚；`parseManifest()` 兼容缺少字段的旧清单（默认 0）；`diskStats()` 返回 `lastWriteAt`。
- `src/ui/settings.js`：正文索引分类新增「最近一次写入正文索引」显示（`contentIndexUpdated` / `contentIndexUpdatedValue` / `contentIndexUpdatedNone`），与诊断里的「最近一次完整同步」分开；无写入时显示「尚未写入」。
- 单元测试覆盖写入后时间更新、旧数据缺字段迁移、设置页显示。
- 部署实测：设置页显示「最近一次写入正文索引：2026-12-30 09:18」，搜索落盘后更新为 09:23。

### 1.2 新增文案

- `i18n/zh_CN.json`、`i18n/en_US.json` 同步增加 `contentIndexUpdated*`、`contentIndexScope*`、`pickerPin*`、`pickerTime*` 等键；`src/utils/labels.js` 回退文案同步。
- `test/upgrade-060.test.js` 断言中英文与回退文案键集合一致。

### 1.3 性能基准

- 脚本：`scripts/benchmark-060.mjs`（用法：`node --expose-gc scripts/benchmark-060.mjs <思源工作区路径>`，或设置 `SIYUAN_WORKSPACE`）；数据源为本机 5 个真实会话，复制成 500 个候选；查询「计量法」，范围 `text`，内存 Map 模拟存储（budgetChars=1,000,000、budgetEntries=500）。

| 候选上限 | 实际扫描 | 命中 | 首次耗时 | 二次（暖）耗时 | 内存增量 | 内存缓存 | 磁盘索引 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 60 | 60 | 36 | 16.31 ms | 12.32 ms | 0.29 MB | 12 会话 / 70748 字符 | 12 条 / 188853 B |
| 500 | 500 | 300 | 99.6 ms | 83.22 ms | 0.34 MB | 12 会话 / 70748 字符 | 12 条 / 188853 B |

- 规模说明：本机只有 5 个真实会话，基准通过复制扩展候选数；内存与磁盘数据为脚本内的索引统计。

### 1.4 部署实测

- 构建后复制到思源工作空间的 `data/plugins/siyuan-agent-session-tabs` 目录，重启思源加载；桌面端确认 1.1 的显示正确（详见 `SMOKE-TEST-0.6.0.md`）。

## 自检点 1：范围定案

- **扩展模式是否默认启用：否。** 默认保持 `searchScope=text`（用户与助手正文）。依据：正文范围约 70K 字符，扩展范围约 2.8M 字符；扩展会额外读取工具输出与附件名，默认启用会把更多明文带入内存索引，并在开启「保留正文索引」时进入磁盘、备份与云同步；性能基准显示两组上限耗时均可接受，但扩展的隐私与存储代价更高。扩展模式改为需用户主动切换并二次确认。
- **多窗口协同是否实施：否。** 依据：一周日志未观察到同时使用多窗口（0 天），`second-instance` 仅 4 次被拒绝；按计划低频不实施，阶段 3 跳过，保留现有「窗口重新可见时立即刷新」行为。

## 阶段 2：正文搜索扩展与筛选（S1）

### 2.1 搜索范围设置项

- `src/constants.js`：`SEARCH_SCOPES`（`text` / `extended`）、`DEFAULT_SETTINGS.searchScope = "text"`、`normalizeSearchScope`。
- `src/state/storage.js`：读取旧存储时缺 `searchScope` 自动补默认值；未知值回落 `text`。
- 迁移测试覆盖 0.5.2 存储文件升级后默认范围不变。

### 2.2 扩展模式二次确认

- `src/ui/settings.js`：切换 `searchScope` 到 `extended` 时弹出确认对话框，说明会读取工具输出与附件文件名，以及开启正文索引时的明文落盘/备份同步方式；取消则保持原范围，确认后才保存并清空旧范围索引。
- 实测：取消后 `agent-tabs.json` 仍为 `text`、旧索引保留；确认后为 `extended`、索引占用清零。

### 2.3 扩展读取范围

- `src/api/content-repository.js`：新增 `extractSegments(payload, scope)`、`extendedSegmentsFromEntries`、`attachmentNamesFromHtml`；`text` 范围保持原有用户/助手文字提取，`extended` 额外读取工具输出（`toolCalls[].result`）与附件文件名（HTML 中的 `assets/` 链接等）；思考过程、工具调用参数、确认/提问载荷不读。
- `src/search/content-index.js`：缓存、索引条目与在途请求按 `scope` 隔离；切换范围调用 `resetScope` 清空内存缓存、磁盘索引与在途结果，旧范围结果不会混入。

### 2.4 新增筛选

- `src/ui/session-picker.js`：新增 `pin-filter`（全部/已固定/未固定）与 `time-filter`（全部/今天/近 7 天/近 30 天）两个下拉框；与现有运行状态、未读筛选组合（AND）。
- 实测（桌面端与浏览器桌面端）：全部 5、已固定 0、未固定 5、今天 0、近 7 天+未固定 5、近 7 天+已固定 0，重置后 5。

### 2.5 测试

- 新增 `test/upgrade-060.test.js`：15 项，覆盖默认范围迁移、二次确认取消/确认、扩展读取工具输出与附件名、范围隔离与清理、固定状态/时间范围筛选及四种筛选组合、索引写入时间、文案键一致等。
- `npm test` 最终：19 个测试文件、293 项全部通过；其中 `test/tab-close.test.js` 16 项、`test/switch.test.js` 10 项（含本次关闭缺陷与切换延迟回归）。

### 2.6 部署实测

- 思源 3.9.1 桌面端：默认范围搜索、扩展模式确认（取消/确认）、扩展搜索命中、两种新筛选、切回默认范围、索引写入时间，均通过；结果见 `SMOKE-TEST-0.6.0.md`。
- 浏览器桌面端（Chrome 159 无头）：同样通过。

## 阶段 3：多窗口协同

- 按自检点 1 结论跳过，未实施；未做双窗口实测。现有「窗口重新可见时立即刷新」未改动，README 中「不能接管其他窗口会话」保持不变。

## 阶段 4：移动客户端实测或收窄声明（S4）

- **4.1 实测：未执行。** 没有可用的真实移动客户端设备。
- **4.2 收窄声明：已执行。** `plugin.json` 的 `frontends` 从 `desktop`、`desktop-window`、`browser-desktop`、`mobile`、`browser-mobile` 改为 `desktop`、`desktop-window`、`browser-desktop`、`browser-mobile`，不再声明 `mobile`。
- **4.3 同步文档：已执行。** README 已知限制、兼容性、更新日志均说明：真实移动客户端未实测、已移除 `mobile` 声明；`browser-mobile` 仅保留窄屏布局适配声明，未在本次发布复测，不作为已验证支持。

## 自检点 2：移动端结论

- 结论：无设备实测，按任务 4.2 移除 `mobile` 声明。
- 一致性：`plugin.json` 已无 `mobile`；README 已同步；本记录结论一致。`browser-mobile` 仍在声明中，但文档明确未复测。

## 阶段 5：集成验证、文档与发布

| 任务 | 结果 |
| --- | --- |
| 5.1 全量测试 | `npm test`：19 文件、293 项全部通过 |
| 5.2 构建一致性 | `pnpm run check` 通过 |
| 5.3 版本号 | `plugin.json` 为 `0.6.0`，高于集市已上架版本 0.5.2 |
| 5.4 桌面端冒烟 | 思源 3.9.1 桌面端复测通过（含搜索范围、索引、筛选、关闭与切换延迟）；浏览器桌面端（无头 Chrome）通过搜索范围、索引与筛选，未复测关闭/切换；无未解释的控制台错误；详见 `SMOKE-TEST-0.6.0.md` |
| 5.5 更新日志 | README 新增 0.6.0 四段式条目（新增 / 变更 / 兼容 / 验证），并补充「修复」「界面文案」；未将多窗口协同写成已完成 |
| 5.6 文档同步 | 设置表、隐私边界、兼容性、关闭行为、查找器筛选、测试数量同步更新 |
| 5.7 打包 | `python3 build_zip.py` 生成 `dist/package.zip`，127087 B，SHA-256 `487f98f20313c17dd36cc8f8764f05aa5d5abd5a85d163e477eecf2af27c47b9`；包校验通过 |
| 5.8 上架 | **未完成（阻塞）**：本地已提交 Release 0.6.0、标签 `0.6.0`；`git push origin main` 重试后已能连接 GitHub，但因本机缺少 GitHub 凭据（`credential.helper` 指向不存在的 `/tmp/gh_2.108.0_linux_arm64/bin/gh`）认证失败；未推送、未创建 Release、集市未触发更新 |

## 阶段 6：0.6.0 发布前追加的缺陷修复（2026-12-30）

### 6.1 标签关闭残留缺陷

- 根因：`closeTab` 只从 `openTabs` 删除并清空活动标签，未记录关闭意图；原生面板随后落到已关闭会话时，`resolveActive`/`detectActiveId` 仍把原生会话当作当前会话，`openTab` 将其重新加回标签栏，`SwitchCoordinator` 的迟到提交也会重开已关闭标签；`resetToEmptyState` 等待原生新会话期间同样缺少恢复守卫。
- 修复：`src/index.js` 增加仅内存的 `closedTabIds` 关闭守卫、`openTab(id, explicit)`（只有用户从选择器/原生浮层显式打开才清除守卫）、`settleClosedTabs` 关闭后核对目标与原生状态、`handleClosedActive` 清理已关闭活动态并切到仍打开标签或空状态、`watchClosedTabs` 关闭后 50ms 间隔最多 5 秒核对；`onSwitchCommit` 拒绝已关闭目标；`src/ui/tab-bar.js` 的 `resolveActive`/`maybeRestore` 在空状态重置期间停止恢复；`src/native/agent-panel-adapter.js` 的 `openEmptyState` 在新会话超时/失败时强制清空原生视图；`src/state/store.js` 增加 `resetActive`。
- 实测：依次打开 A、B、C 后关闭 B，标签保持 `[A,C]`，1.3s 内 B 未回流，活动标签与原生内容保持 C；关闭当前、非当前、最后一个标签的行为见 `SMOKE-TEST-0.6.0.md` 2.1。关闭当前标签时原生正文在思源完成异步切换前仍显示旧会话约 0.5～1.1s，切换完成后旧内容、滚动与交互被替换；插件活动标签与选中态立即预落目标。

### 6.2 标签切换延迟优化

- 根因：旧实现用 250/750/1500/3000ms 固定定时器核对关闭后的原生状态，活动标签与插件选中态最多等待约 0.75s；`SwitchCoordinator.switchTo` 对新请求无条件 `await` 上一条切换链，旧切换未完成时新切换被串行阻塞。
- 修复：关闭当前标签时 `previewClosingTarget` 立即把活动标签/插件选中态/待切换目标预落到相邻标签并刷新标签栏；`SwitchCoordinator.switchTo` 不再等待旧链，新请求立即开始，`enqueueClick` 只对原生浮层点击兜底串行；`watchClosedTabs` 改为 50ms 间隔核对原生状态。
- 实测（思源 3.9.1 桌面端，无节流参数）：关闭当前 C→B 时 0ms 活动态/选中态为 B，500ms 原生 sessionId 为 B，1061ms 正文切到 B；关闭当前 C→A 时 0ms 活动态为 A，500ms 原生为 A，1105ms 正文切到 A；关闭非当前 B 时 0～1300ms 标签与内容保持 C；关闭最后一个 A 时 500ms 回到空状态（原生新会话、0 条消息、DOM 0 条）。旧实现活动态约 0.76s、正文约 1.56s；新实现插件活动态立即切换，正文约 0.5～1.1s 为原生保存/加载/250ms 过渡耗时，插件不再额外叠加等待。

### 6.3 回归测试

- 新增 `test/tab-close.test.js` 16 项：关闭当前/非当前/最后、迟到提交不重开、空状态重置期间不恢复、关闭第二个标签、显式重新打开、立即预落相邻标签等。
- `test/switch.test.js` 增至 10 项：新切换请求不再等待被阻塞的旧请求、原生浮层点击仍串行等。
- `npm test` 最终 19 个测试文件、293 项全部通过；`npm run check` 通过。

### 6.4 文档与发布收尾

- README 同步：关闭行为、查找器固定状态/时间范围、设置页搜索范围与索引写入时间、界面文案、更新日志、兼容性与测试数量；`SMOKE-TEST-0.6.0.md` 新增 2.1 关闭与切换延迟实测；本记录补充阶段 6。
- 最终构建 `index.js` 285821 B、`index.css` 26758 B；`dist/package.zip` 127087 B，SHA-256 `487f98f20313c17dd36cc8f8764f05aa5d5abd5a85d163e477eecf2af27c47b9`。
- 发布提交：本地 `main` 已提交 Release 0.6.0，标签 `0.6.0`；推送与 Release/集市更新受阻，详见 5.8 与偏差说明。

## 计划偏差与未完成项

1. 计划 5.4 写思源 3.9.0，本机实际安装 3.9.1；已以 3.9.1 复测并在冒烟记录中注明。
2. 计划 4.1 需要真实移动客户端，本机无设备，改走 4.2 移除 `mobile` 声明。
3. 阶段 3 多窗口协同按自检点 1 的低频结论跳过。
4. 任务 5.8 集市上架按思源集市流程改为「GitHub Release 附件 `package.zip` + 集市自动拉取」；本次本地提交/标签已完成，GitHub 网络可达，但缺少 GitHub 凭据导致推送认证失败，未完成 Release 与集市更新，未将未完成发布写成成功。
5. 浏览器桌面端使用无头 Chrome 做 DOM 交互验证，未做人工视觉截图对比；关闭/切换延迟修复仅在本机思源 3.9.1 桌面端实测，浏览器桌面端未复测该修复。
6. 性能基准基于本机 5 个真实会话复制扩展，规模有限，已在基准记录注明。
7. 0.6.0 发布收尾在原计划 5.8 基础上补充了关闭缺陷与切换延迟修复，以及对应的 README、冒烟与开发记录更新；未新增计划外功能。

## 回退方式

```bash
git checkout 0.5.2
pnpm run build
```

然后把根目录 `index.js`、`index.css`、`plugin.json`、`README.md`、`i18n/` 部署到 MyNotes 插件目录并重启思源。0.5.2 的原有设置项不丢失；0.6.0 新增的 `searchScope` 在旧版本中不识别，旧版本按既有设置逻辑处理。
