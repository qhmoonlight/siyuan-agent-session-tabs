/**
 * 常量、选择器与默认设置。
 *
 * 这里是插件所有"魔法数字"的唯一出处，测试与诊断都从这里取值，
 * 避免出现代码改了、文档和诊断还停在旧值的情况。
 */

export const API = "/api/ai/agent";
export const STORAGE_NAME = "agent-tabs.json";

import {
    DEFAULT_HOTKEY_BINDINGS,
    DEFAULT_HOTKEY_SCOPE,
} from "./utils/hotkeys.js";

/* ---------- 原生 DOM 选择器 ---------- */

export const PANEL_SELECTOR = ".sy__agentChat";
export const HEADER_SELECTOR = ".block__icons";
export const TITLE_SELECTOR = ".agent-chat__title";
export const POPUP_SELECTOR = ".agent-session-popup";
export const SEARCH_SELECTOR = ".agent-session-popup__search";
export const NEW_BTN_SELECTOR = '.block__icon[data-type="new-session"]';
export const MENU_BTN_SELECTOR = '.block__icon[data-type="session-menu"]';
export const ITEM_SELECTOR = ".b3-list-item";
export const ITEM_ACTION_SELECTOR = ".b3-list-item__action";
export const ITEM_MORE_SELECTOR = ".agent-session-more";
export const CHECKED_SELECTOR = ".b3-menu__checked";

/* ---------- 尺寸与超时 ---------- */

// 标签栏窄于此宽度才折叠成下拉菜单。0.2.x 的 360px 在常见的窄侧栏里
// 会让页签还没试过横向滚动就直接消失，这里降到 240px：
// 240~360px 之间仍然保留可横向滚动的页签，只有真的塞不下才折叠。
export const COMPACT_WIDTH = 240;

export const MAX_RETRY = 20;
export const OBSERVE_THROTTLE = 300;
export const REQUEST_TIMEOUT = 12000;

/* ---------- 分页拉取 ---------- */

// 单页条数、最多翻多少页（防止 total 异常时死循环）。
export const SESSIONS_PAGE_SIZE = 100;
export const SESSIONS_MAX_PAGES = 50;
// 单页拉取失败时的重试次数，避免一轮刷新耗时失控。
export const SESSIONS_PAGE_RETRY = 2;

/* ---------- 调度 ---------- */

// 连续刷新失败时的退避阶梯（秒）。取 max(pollInterval, 阶梯值)，
// 这样把刷新间隔调到 60 秒时不会被"退避"成更快的 15 秒。
export const POLL_BACKOFF_STEPS = [15, 30, 60];
// 页面在后台（窗口最小化、切走或面板隐藏）时，不能按前台频率刷，
// 但也不能完全不轮询：只有「已经看到运行中」的会话才需要保底检测完成。
// 后台间隔不低于这个值，失败后再按下面的阶梯退避。
export const BACKGROUND_POLL_INTERVAL = 30;
export const BACKGROUND_BACKOFF_STEPS = [60, 120, 240];
// 页面重新可见后，到这个时间差才补一次刷新，避免频繁切窗口就狂刷。
export const VISIBLE_REFRESH_GAP = 2000;

/* ---------- 切换 ---------- */

// 程序化切换的兜底超时：原生 switchSession 不 resolve 时不能永久锁死切换。
export const SWITCH_TIMEOUT = 8000;
// 点击兜底后等待原生确认当前会话的窗口。点击事件发出 ≠ 会话已切换。
export const SWITCH_CONFIRM_TIMEOUT = 1600;
// 关闭页签后的短时核对：原生切换可能排队迟到，用短间隔快速发现原生落地，
// 不再等 250/750/1500/3000ms 的固定阶梯；窗口结束后仍由常规轮询兜底。
export const CLOSED_WATCH_INTERVAL = 50;
export const CLOSED_WATCH_WINDOW = 5000;

/* ---------- 存储 ---------- */

// 存储结构版本。0.2.x 没有这个字段，按 v1 迁移。
export const SCHEMA_VERSION = 2;

// 正文搜索一次最多扫描多少个候选会话的默认值。
// 方案只按字符量控制，但真实 getSession 响应里正文占比往往不到 10%
// （thinking/toolCalls/snapshot 才是大头），几百个会话全扫一遍就是几百 MB
// 的 JSON 解析。因此这里给一个保守默认值，并开放成设置项让用户按机器调整。
export const CONTENT_SCAN_LIMIT = 60;

/** 会话完成提醒方式：系统通知（后台）/ 仅思源内提示 / 关闭。 */
export const COMPLETION_NOTIFY_MODES = ["system", "toast", "off"];

/** 正文搜索范围：text = 用户与助手正文；extended = 额外包含工具输出与附件名。 */
export const SEARCH_SCOPES = ["text", "extended"];

export const DEFAULT_SETTINGS = {
    pollInterval: 15,
    hotkeys: true,
    // 0.5.0：快捷键作用域与可配置键位。默认仍是「面板可见时全局生效」，
    // 输入框、可编辑区域、打开的对话框与输入法组合期间始终忽略。
    hotkeyScope: DEFAULT_HOTKEY_SCOPE,
    ...DEFAULT_HOTKEY_BINDINGS,
    // 0.5.0：首次挂载时的系统通知授权引导只出现一次。
    notifyGuideSeen: false,
    maxTabWidth: 168,
    // 其他会话运行结束时的提醒方式：
    // system = 在后台时发系统通知（失败回退思源内提示，前台用思源内提示）；
    // toast = 只用思源内提示；off = 不提醒。新安装默认系统通知。
    completionNotify: "system",
    // 0.4.0 及以前的旧字段，只为降级兼容保留：保存时始终由 completionNotify 推导。
    completionToast: true,
    // 正文搜索的候选上限。跟着设置走而不是写死，因为机器差异很大：
    // 老机器读一条几 MB 的 getSession 要半秒，快的机器可以多扫一些。
    contentScanLimit: CONTENT_SCAN_LIMIT,
    // 是否把正文索引留在本地，默认关闭（隐私优先）：
    // 正文以明文 JSON 存在 data/storage/petal 下，会进思源备份与云同步。
    // 关掉只影响"下次还读不读得到"，不影响本次搜索：正文照样在内存里搜。
    // 已有的旧索引仍会被读取，直到用户在设置里清除。
    persistContentIndex: false,
    // 0.6.0：正文搜索范围。默认仍是用户与助手正文；扩展范围会额外读取
    // 工具输出与附件名，切换时由设置页弹出二次确认。
    searchScope: "text",
};

export const SETTINGS_LIMITS = {
    pollInterval: [5, 60],
    maxTabWidth: [96, 260],
    // 下限不能是 0：0 会让正文搜索直接失效。
    contentScanLimit: [1, 500],
};

/**
 * 把用户填的候选上限规整成一个能用的正整数。
 *
 * 设置面板里能打出来的东西都可能是脏的：空字符串、NaN、负数、小数、
 * 超过上限的巨大数字。这些一律回退到默认值，而不是钳到边界——
 * 钳边界的后果是用户以为"我填了 9999"，实际悄悄变成 500。
 */
export function normalizeContentScanLimit(value) {
    const number = typeof value === "string" ? Number(value.trim()) : Number(value);
    const limits = SETTINGS_LIMITS.contentScanLimit;
    if (!Number.isFinite(number) || !Number.isInteger(number)) {
        return DEFAULT_SETTINGS.contentScanLimit;
    }
    if (number < limits[0] || number > limits[1]) {
        return DEFAULT_SETTINGS.contentScanLimit;
    }
    return number;
}

/** 把未知的搜索范围回退到默认的正文范围。 */
export function normalizeSearchScope(value) {
    return SEARCH_SCOPES.includes(value) ? value : DEFAULT_SETTINGS.searchScope;
}

/* ---------- 会话查找器 ---------- */

// 查找器一次最多渲染多少条结果。会话总数可能有几千条，
// 一次性铺满 DOM 会让对话框卡住，这里只渲染前 N 条并显示总数。
export const PICKER_RENDER_LIMIT = 100;
// 搜索输入防抖。
export const PICKER_DEBOUNCE = 120;

/* ---------- 正文搜索 ---------- */

// 正文搜索从第几个字符开始。单字符（尤其「的」「我」这类）会命中几乎全部会话，
// 触发一轮几乎没有意义的全量读取，所以标题搜索保持单字符可用，正文要两个字。
export const CONTENT_MIN_QUERY = 2;
// 正文搜索的防抖。比标题搜索长：标题命中要立刻出现，正文要等用户真的停下来。
export const CONTENT_DEBOUNCE = 250;
// 同时最多几个 getSession 在途。真实响应动辄几 MB，并发再高只会互相拖慢。
export const CONTENT_CONCURRENCY = 2;
// 每读完多少个候选就让出一次渲染，让渐进结果能画出来。
export const CONTENT_BATCH = 8;
// 摘要里命中处前后各保留多少字符。
export const CONTENT_SNIPPET_PAD = 40;
// 热缓存上限：会话数与正文字符数，先到者为准，按 LRU 淘汰。
//
// 0.4.0 时这里是 50 个会话 / 800 万字符，因为那是唯一的正文来源，
// 全丢等于下一轮搜索全部重读。有了磁盘索引之后热缓存的角色变了：
// 它只是「这次会话里搜得快一点」的加速层，缓存没命中还可以读盘，
// 不必再为了省一次读盘把几十个会话的正文一直摁在内存里。
// 收紧到 12 个会话 / 300 万字符：够覆盖一次搜索的主要命中，
// 又能在只有 4GB 内存的机器上留出余量。
export const CONTENT_CACHE_SESSIONS = 12;
export const CONTENT_CACHE_CHARS = 3000000;
// CONTENT_SCAN_LIMIT 定义在上面 DEFAULT_SETTINGS 之前：它既是默认值，
// 也是「设置项缺失或非法时」的回退值，放一起更不容易改漏。

/* ---------- 正文索引持久化 ---------- */

// 提取规则一改，旧片段就不能再用（角色、切分方式都可能变了），
// 对不上整批作废重建。这个数字变一次，所有用户的磁盘索引失效一次，
// 所以只在提取逻辑真的变了时才动它。
export const CONTENT_PARSER_VERSION = 1;
// 磁盘预算：字符数与条目数，先到者为准，按最后使用时间淘汰。
// 100 万字符大约是几百个中等长度的会话正文，落盘在几 MB 量级；
// 条目数上限防的是"几千个超短会话把目录撑爆"。
export const CONTENT_DISK_CHARS = 1000000;
export const CONTENT_DISK_ENTRIES = 500;
// 落盘时机：正文写入内存后延迟这么久再写盘。
// 立即写会让一次搜索变成几十次写盘，用户输下一个字的时候磁盘正忙。
export const CONTENT_SAVE_DELAY = 1500;

/* ---------- 原生浮层定位 ---------- */

// 拉起原生会话浮层前，等待面板与菜单按钮形成有效布局的最大帧数。
// 用帧数而不是毫秒：不同机器上定时器精度不一样，帧数至少跟真实渲染同步。
export const POPUP_LAYOUT_MAX_FRAMES = 20;
// 帧数的真实时间上限。后台标签页或渲染节流时 requestAnimationFrame 可能长时间
// 不回调，光有帧数上限等于没有上限，所以每一帧最多等这么久。
export const POPUP_LAYOUT_MAX_MS = 600;
// 浮层坐标与视口边缘之间保留的空白。
export const POPUP_VIEWPORT_MARGIN = 12;
// 「打开会话管理」的等待上限。原生要先请求第一页会话再插入浮层，
// 比内部切换慢得多，所以单独给一个更大的值。
export const MANAGER_OPEN_TIMEOUT = 4000;
// 内部操作（切换会话、重命名、删除）等浮层出现的上限，沿用 0.3.1 的值。
export const POPUP_WAIT_MS = 2000;
