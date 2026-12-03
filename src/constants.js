/**
 * 常量、选择器与默认设置。
 *
 * 这里是插件所有"魔法数字"的唯一出处，测试与诊断都从这里取值，
 * 避免出现代码改了、文档和诊断还停在旧值的情况。
 */

export const API = "/api/ai/agent";
export const STORAGE_NAME = "agent-tabs.json";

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
// 页面重新可见后，到这个时间差才补一次刷新，避免频繁切窗口就狂刷。
export const VISIBLE_REFRESH_GAP = 2000;

/* ---------- 切换 ---------- */

// 程序化切换的兜底超时：原生 switchSession 不 resolve 时不能永久锁死切换。
export const SWITCH_TIMEOUT = 8000;
// 点击兜底后等待原生确认当前会话的窗口。点击事件发出 ≠ 会话已切换。
export const SWITCH_CONFIRM_TIMEOUT = 1600;

/* ---------- 存储 ---------- */

// 存储结构版本。0.2.x 没有这个字段，按 v1 迁移。
export const SCHEMA_VERSION = 2;

export const DEFAULT_SETTINGS = {
    pollInterval: 15,
    hotkeys: true,
    maxTabWidth: 168,
    // 非当前会话运行结束时是否弹一条思源内提示。默认关闭：
    // 后台会话完成属于"知道就好"，默认弹窗会变成打扰。
    completionToast: false,
};

export const SETTINGS_LIMITS = {
    pollInterval: [5, 60],
    maxTabWidth: [96, 260],
};

/* ---------- 会话查找器 ---------- */

// 查找器一次最多渲染多少条结果。会话总数可能有几千条，
// 一次性铺满 DOM 会让对话框卡住，这里只渲染前 N 条并显示总数。
export const PICKER_RENDER_LIMIT = 100;
// 搜索输入防抖。
export const PICKER_DEBOUNCE = 120;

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
