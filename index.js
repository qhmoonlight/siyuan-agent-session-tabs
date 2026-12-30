/* 本文件由 scripts/build.mjs 从 src/ 构建生成，请勿直接编辑。版本 0.6.0 */
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.js
var index_exports = {};
__export(index_exports, {
  default: () => AgentSessionTabs
});
module.exports = __toCommonJS(index_exports);
var import_siyuan3 = require("siyuan");

// src/utils/hotkeys.js
var HOTKEY_SCOPES = ["visible", "panel"];
var DEFAULT_HOTKEY_SCOPE = "visible";
var HOTKEY_DEFINITIONS = Object.freeze([
  { action: "prev", setting: "hotkeyPrev", labelKey: "hotkeyPrev", defaultBinding: "Ctrl+Alt+ArrowLeft" },
  { action: "next", setting: "hotkeyNext", labelKey: "hotkeyNext", defaultBinding: "Ctrl+Alt+ArrowRight" },
  { action: "newSession", setting: "hotkeyNewSession", labelKey: "hotkeyNewSession", defaultBinding: "Ctrl+Alt+T" },
  { action: "closeCurrent", setting: "hotkeyCloseCurrent", labelKey: "hotkeyCloseCurrent", defaultBinding: "Ctrl+Alt+W" },
  { action: "pinCurrent", setting: "hotkeyPinCurrent", labelKey: "hotkeyPinCurrent", defaultBinding: "Ctrl+Alt+P" },
  { action: "reopenClosed", setting: "hotkeyReopenClosed", labelKey: "hotkeyReopenClosed", defaultBinding: "Ctrl+Shift+T" },
  { action: "jump1", setting: "hotkeyJump1", labelKey: "hotkeyJump", jumpIndex: 1, defaultBinding: "Ctrl+Alt+1" },
  { action: "jump2", setting: "hotkeyJump2", labelKey: "hotkeyJump", jumpIndex: 2, defaultBinding: "Ctrl+Alt+2" },
  { action: "jump3", setting: "hotkeyJump3", labelKey: "hotkeyJump", jumpIndex: 3, defaultBinding: "Ctrl+Alt+3" },
  { action: "jump4", setting: "hotkeyJump4", labelKey: "hotkeyJump", jumpIndex: 4, defaultBinding: "Ctrl+Alt+4" },
  { action: "jump5", setting: "hotkeyJump5", labelKey: "hotkeyJump", jumpIndex: 5, defaultBinding: "Ctrl+Alt+5" },
  { action: "jump6", setting: "hotkeyJump6", labelKey: "hotkeyJump", jumpIndex: 6, defaultBinding: "Ctrl+Alt+6" },
  { action: "jump7", setting: "hotkeyJump7", labelKey: "hotkeyJump", jumpIndex: 7, defaultBinding: "Ctrl+Alt+7" },
  { action: "jump8", setting: "hotkeyJump8", labelKey: "hotkeyJump", jumpIndex: 8, defaultBinding: "Ctrl+Alt+8" },
  { action: "jump9", setting: "hotkeyJump9", labelKey: "hotkeyJump", jumpIndex: 9, defaultBinding: "Ctrl+Alt+9" }
].map((item) => Object.freeze(item)));
var DEFAULT_HOTKEY_BINDINGS = Object.freeze(Object.fromEntries(
  HOTKEY_DEFINITIONS.map((item) => [item.setting, item.defaultBinding])
));
var MODIFIER_KEYS = {
  ctrl: "ctrl",
  control: "ctrl",
  "⌃": "ctrl",
  alt: "alt",
  option: "alt",
  opt: "alt",
  "⌥": "alt",
  shift: "shift",
  "⇧": "shift",
  meta: "meta",
  cmd: "meta",
  command: "meta",
  win: "meta",
  super: "meta",
  "⌘": "meta"
};
var NAMED_KEYS = {
  arrowleft: "ArrowLeft",
  arrowright: "ArrowRight",
  arrowup: "ArrowUp",
  arrowdown: "ArrowDown",
  home: "Home",
  end: "End",
  pageup: "PageUp",
  pagedown: "PageDown",
  space: "Space",
  spacebar: "Space",
  enter: "Enter",
  return: "Enter",
  tab: "Tab",
  backspace: "Backspace",
  delete: "Delete",
  del: "Delete",
  escape: "Escape",
  esc: "Escape",
  insert: "Insert"
};
var NAMED_KEYS_BY_CODE = {
  Space: "Space",
  Enter: "Enter",
  NumpadEnter: "Enter",
  Tab: "Tab",
  Backspace: "Backspace",
  Delete: "Delete",
  Escape: "Escape",
  Insert: "Insert",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
  ArrowUp: "ArrowUp",
  ArrowDown: "ArrowDown"
};
var MODIFIER_ORDER = [
  { name: "ctrl", label: "Ctrl" },
  { name: "alt", label: "Alt" },
  { name: "shift", label: "Shift" },
  { name: "meta", label: "Meta" }
];
function normalizeKeyToken(raw) {
  if (typeof raw !== "string") {
    return "";
  }
  const token = raw.trim();
  if (!token) {
    return "";
  }
  if (token.length === 1) {
    if (/[a-z]/i.test(token)) {
      return token.toUpperCase();
    }
    if (/[0-9]/.test(token)) {
      return token;
    }
    return "";
  }
  const lower = token.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(NAMED_KEYS, lower)) {
    return NAMED_KEYS[lower];
  }
  const fn = /^f([1-9]|1[0-2])$/i.exec(token);
  if (fn) {
    return "F" + fn[1];
  }
  return "";
}
function parseHotkey(value) {
  if (typeof value !== "string") {
    return null;
  }
  const parts = value.split("+").map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) {
    return null;
  }
  const mods = { ctrl: false, alt: false, shift: false, meta: false };
  let key = "";
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(MODIFIER_KEYS, lower)) {
      mods[MODIFIER_KEYS[lower]] = true;
      continue;
    }
    const token = normalizeKeyToken(part);
    if (!token || key) {
      return null;
    }
    key = token;
  }
  if (!key || !mods.ctrl && !mods.alt && !mods.meta) {
    return null;
  }
  return { ctrl: mods.ctrl, alt: mods.alt, shift: mods.shift, meta: mods.meta, key };
}
function formatHotkey(parsed) {
  if (!parsed) {
    return "";
  }
  const parts = [];
  for (const mod of MODIFIER_ORDER) {
    if (parsed[mod.name]) {
      parts.push(mod.label);
    }
  }
  parts.push(parsed.key);
  return parts.join("+");
}
function normalizeHotkey(value) {
  return formatHotkey(parseHotkey(value));
}
function normalizeHotkeyScope(value) {
  return HOTKEY_SCOPES.includes(value) ? value : DEFAULT_HOTKEY_SCOPE;
}
function eventKeyToken(event) {
  if (!event) {
    return "";
  }
  const fromKey = normalizeKeyToken(typeof event.key === "string" ? event.key : "");
  if (fromKey) {
    return fromKey;
  }
  const code = typeof event.code === "string" ? event.code : "";
  if (/^Key[A-Z]$/.test(code)) {
    return code.slice(3);
  }
  if (/^Digit[0-9]$/.test(code)) {
    return code.slice(5);
  }
  if (/^Numpad[0-9]$/.test(code)) {
    return code.slice(6);
  }
  if (/^F([1-9]|1[0-2])$/.test(code)) {
    return code;
  }
  return NAMED_KEYS_BY_CODE[code] || "";
}
function matchHotkey(event, binding) {
  const parsed = parseHotkey(binding);
  if (!parsed || !event) {
    return false;
  }
  return !!event.ctrlKey === parsed.ctrl && !!event.altKey === parsed.alt && !!event.shiftKey === parsed.shift && !!event.metaKey === parsed.meta && eventKeyToken(event) === parsed.key;
}
function checkHotkeyConflict(settings, setting, value) {
  const normalized = normalizeHotkey(value);
  if (!normalized) {
    return "invalid";
  }
  for (const definition of HOTKEY_DEFINITIONS) {
    if (definition.setting === setting) {
      continue;
    }
    const raw = settings && typeof settings === "object" ? settings[definition.setting] : "";
    const other = normalizeHotkey(raw) || definition.defaultBinding;
    if (other === normalized) {
      return "duplicate";
    }
  }
  return "";
}
function hotkeyFromEvent(event) {
  const key = eventKeyToken(event);
  if (!key) {
    return "";
  }
  const parsed = {
    ctrl: !!event.ctrlKey,
    alt: !!event.altKey,
    shift: !!event.shiftKey,
    meta: !!event.metaKey,
    key
  };
  if (!parsed.ctrl && !parsed.alt && !parsed.meta) {
    return "";
  }
  return formatHotkey(parsed);
}

// src/constants.js
var API = "/api/ai/agent";
var STORAGE_NAME = "agent-tabs.json";
var PANEL_SELECTOR = ".sy__agentChat";
var HEADER_SELECTOR = ".block__icons";
var TITLE_SELECTOR = ".agent-chat__title";
var POPUP_SELECTOR = ".agent-session-popup";
var SEARCH_SELECTOR = ".agent-session-popup__search";
var NEW_BTN_SELECTOR = '.block__icon[data-type="new-session"]';
var MENU_BTN_SELECTOR = '.block__icon[data-type="session-menu"]';
var ITEM_SELECTOR = ".b3-list-item";
var ITEM_ACTION_SELECTOR = ".b3-list-item__action";
var ITEM_MORE_SELECTOR = ".agent-session-more";
var CHECKED_SELECTOR = ".b3-menu__checked";
var COMPACT_WIDTH = 240;
var MAX_RETRY = 20;
var OBSERVE_THROTTLE = 300;
var REQUEST_TIMEOUT = 12e3;
var SESSIONS_PAGE_SIZE = 100;
var SESSIONS_MAX_PAGES = 50;
var SESSIONS_PAGE_RETRY = 2;
var POLL_BACKOFF_STEPS = [15, 30, 60];
var BACKGROUND_POLL_INTERVAL = 30;
var BACKGROUND_BACKOFF_STEPS = [60, 120, 240];
var SWITCH_TIMEOUT = 8e3;
var SWITCH_CONFIRM_TIMEOUT = 1600;
var CLOSED_WATCH_INTERVAL = 50;
var CLOSED_WATCH_WINDOW = 5e3;
var SCHEMA_VERSION = 2;
var CONTENT_SCAN_LIMIT = 60;
var COMPLETION_NOTIFY_MODES = ["system", "toast", "off"];
var SEARCH_SCOPES = ["text", "extended"];
var DEFAULT_SETTINGS = {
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
  searchScope: "text"
};
var SETTINGS_LIMITS = {
  pollInterval: [5, 60],
  maxTabWidth: [96, 260],
  // 下限不能是 0：0 会让正文搜索直接失效。
  contentScanLimit: [1, 500]
};
function normalizeContentScanLimit(value) {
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
function normalizeSearchScope(value) {
  return SEARCH_SCOPES.includes(value) ? value : DEFAULT_SETTINGS.searchScope;
}
var PICKER_RENDER_LIMIT = 100;
var PICKER_DEBOUNCE = 120;
var CONTENT_MIN_QUERY = 2;
var CONTENT_DEBOUNCE = 250;
var CONTENT_CONCURRENCY = 2;
var CONTENT_BATCH = 8;
var CONTENT_SNIPPET_PAD = 40;
var CONTENT_CACHE_SESSIONS = 12;
var CONTENT_CACHE_CHARS = 3e6;
var CONTENT_PARSER_VERSION = 1;
var CONTENT_DISK_CHARS = 1e6;
var CONTENT_DISK_ENTRIES = 500;
var CONTENT_SAVE_DELAY = 1500;
var POPUP_LAYOUT_MAX_FRAMES = 20;
var POPUP_LAYOUT_MAX_MS = 600;
var POPUP_VIEWPORT_MARGIN = 12;
var MANAGER_OPEN_TIMEOUT = 4e3;
var POPUP_WAIT_MS = 2e3;

// src/api/request.js
function createRequester(fetchPost2, timeoutOverride) {
  const timeout = Number(timeoutOverride) > 0 ? Number(timeoutOverride) : REQUEST_TIMEOUT;
  return function request(url, payload, headers) {
    return new Promise((resolve) => {
      if (typeof fetchPost2 !== "function") {
        resolve({ ok: false, code: -1, msg: "fetchPost unavailable" });
        return;
      }
      let settled = false;
      let timer = 0;
      const finish = (value) => {
        if (settled) {
          return;
        }
        settled = true;
        if (timer) {
          clearTimeout(timer);
        }
        if (!value) {
          resolve({ ok: false, code: -1, msg: "timeout" });
          return;
        }
        const code = typeof value.code === "number" ? value.code : -1;
        if (code !== 0) {
          resolve({ ok: false, code, msg: String(value.msg || "") });
          return;
        }
        resolve({ ok: true, code: 0, data: value.data });
      };
      timer = setTimeout(() => finish(null), timeout);
      try {
        fetchPost2(url, payload || {}, (response) => finish(response), headers || {});
      } catch (error) {
        console.warn("[agent-tabs] request failed:", url, error);
        finish(null);
      }
    });
  };
}

// src/utils/dom.js
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function escapeHtml(value) {
  if (value === void 0 || value === null) {
    return "";
  }
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}
function escapeSelector(value) {
  const text = String(value);
  if (window.CSS && typeof window.CSS.escape === "function") {
    return window.CSS.escape(text);
  }
  return text.replace(/["\\]/g, "\\$&");
}
function findById(root, selector, id) {
  if (!root || !id) {
    return null;
  }
  try {
    const direct = root.querySelector(selector + '[data-id="' + escapeSelector(id) + '"]');
    if (direct) {
      return direct;
    }
  } catch (error) {
  }
  const items = root.querySelectorAll(selector);
  for (const item of items) {
    if (item.getAttribute && item.getAttribute("data-id") === id) {
      return item;
    }
  }
  return null;
}
function captureFocus(root) {
  if (!root || !document.activeElement) {
    return null;
  }
  const active = document.activeElement;
  if (active === document.body || !root.contains(active)) {
    return null;
  }
  const holder = active.closest ? active.closest("[data-id]") : null;
  const action = active.getAttribute && (active.getAttribute("data-action") || (active.classList && active.classList.contains("agent-tabs__close") ? "close" : ""));
  return {
    id: holder ? holder.getAttribute("data-id") : "",
    action: action || "",
    isItem: !!(active.classList && active.classList.contains("agent-tabs__item"))
  };
}
function restoreFocus(root, snapshot) {
  if (!root || !snapshot) {
    return false;
  }
  let target = null;
  if (snapshot.id && snapshot.action === "close") {
    const holder = findById(root, ".agent-tabs__item", snapshot.id);
    target = holder ? holder.querySelector(".agent-tabs__close") : null;
  } else if (snapshot.id) {
    target = findById(root, ".agent-tabs__item", snapshot.id);
  } else if (snapshot.action) {
    target = root.querySelector('[data-action="' + snapshot.action + '"]');
  }
  if (!target || typeof target.focus !== "function") {
    return false;
  }
  target.focus();
  return true;
}

// src/api/session-repository.js
var NETWORK_ERROR = -1;
function createSessionRepository(request, isAlive) {
  const alive = typeof isAlive === "function" ? isAlive : () => true;
  async function fetchAll() {
    const collected = /* @__PURE__ */ new Map();
    let total = 0;
    let hasTotal = false;
    let pages = 0;
    let code = 0;
    let msg = "";
    let endedNaturally = false;
    let stoppedEarly = false;
    let lastPageSize = 0;
    for (let page = 1; page <= SESSIONS_MAX_PAGES; page++) {
      if (!alive()) {
        stoppedEarly = true;
        break;
      }
      let response = null;
      for (let attempt = 0; attempt <= SESSIONS_PAGE_RETRY; attempt++) {
        if (!alive()) {
          stoppedEarly = true;
          break;
        }
        response = await request(API + "/lsSessions", {
          page,
          pageSize: SESSIONS_PAGE_SIZE,
          keyword: ""
        });
        if (!alive()) {
          stoppedEarly = true;
          break;
        }
        if (response && response.ok) {
          break;
        }
        if (attempt < SESSIONS_PAGE_RETRY) {
          await sleep(120 * (attempt + 1));
          if (!alive()) {
            stoppedEarly = true;
            break;
          }
        }
      }
      if (stoppedEarly) {
        break;
      }
      if (!response || !response.ok) {
        code = response && typeof response.code === "number" ? response.code : NETWORK_ERROR;
        msg = response && response.msg || "";
        stoppedEarly = true;
        break;
      }
      pages = page;
      const data = response.data || {};
      const list = Array.isArray(data.sessions) ? data.sessions : [];
      lastPageSize = list.length;
      const reported = Number(data.total);
      if (Number.isFinite(reported) && reported >= 0) {
        total = reported;
        hasTotal = true;
      }
      let added = 0;
      for (const session of list) {
        const id = String(session && session.id || "");
        if (id && !collected.has(id)) {
          collected.set(id, session);
          added++;
        }
      }
      const shortPage = lastPageSize < SESSIONS_PAGE_SIZE;
      const totalSatisfied = !hasTotal || collected.size >= total;
      if (!list.length || !added || shortPage && totalSatisfied) {
        endedNaturally = true;
        break;
      }
    }
    const sessions = Array.from(collected.values());
    const complete = endedNaturally && (!hasTotal || sessions.length >= total);
    return {
      sessions,
      total: hasTotal ? total : sessions.length,
      pages,
      complete,
      hasTotal,
      endedNaturally,
      stoppedEarly,
      code,
      msg
    };
  }
  function normalize(list) {
    return list.map((session) => ({
      id: String(session && session.id || ""),
      title: String(session && session.title || ""),
      updatedAt: Number(session && session.updatedAt) || 0,
      createdAt: Number(session && session.createdAt) || 0,
      pinnedAt: Number(session && session.pinnedAt) || 0,
      agentRunning: !!(session && session.agentRunning)
    })).filter((session) => session.id);
  }
  return { fetchAll, normalize };
}

// src/api/content-repository.js
var TEXT_ENTRY_TYPES = /* @__PURE__ */ new Set(["user", "assistant"]);
var IGNORED_ENTRY_TYPES = /* @__PURE__ */ new Set(["thinking", "snapshot", "confirm", "question", "error", "system"]);
function normalizeText(value) {
  return String(value).replace(/\s+/g, " ").trim();
}
function segmentsFromEntries(entries) {
  const segments = [];
  let unknown = 0;
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") {
      continue;
    }
    const type = typeof entry.type === "string" ? entry.type : "";
    if (!TEXT_ENTRY_TYPES.has(type)) {
      if (type && !IGNORED_ENTRY_TYPES.has(type)) {
        unknown++;
      }
      continue;
    }
    if (typeof entry.content !== "string") {
      continue;
    }
    const text = normalizeText(entry.content);
    if (!text) {
      continue;
    }
    segments.push({ role: type, text });
  }
  return { segments, unknown };
}
function segmentsFromMessages(messages) {
  const segments = [];
  for (const message of messages) {
    if (!message || typeof message !== "object") {
      continue;
    }
    const role = message.role === "assistant" ? "assistant" : message.role === "user" ? "user" : "";
    if (!role) {
      continue;
    }
    const raw = typeof message.content === "string" ? message.content : typeof message.text === "string" ? message.text : "";
    const text = normalizeText(raw);
    if (text) {
      segments.push({ role, text });
    }
  }
  return segments;
}
function segmentsFromHistory(history) {
  const segments = [];
  for (const item of history) {
    if (typeof item !== "string") {
      continue;
    }
    const text = normalizeText(item);
    if (text) {
      segments.push({ role: "user", text });
    }
  }
  return segments;
}
function attachmentNamesFromHtml(html) {
  const names = [];
  const pattern = /(?:src|href|data-href)\s*=\s*["']([^"']+)["']/gi;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    const value = String(match[1] || "").replace(/&amp;/g, "&");
    const marker = "assets/";
    const at = value.lastIndexOf(marker);
    if (at < 0) {
      continue;
    }
    let name = value.slice(at + marker.length).split(/[?#]/)[0];
    try {
      name = decodeURIComponent(name);
    } catch (error) {
    }
    name = name.trim();
    if (name) {
      names.push(name);
    }
  }
  return names;
}
function extendedSegmentsFromEntries(entries) {
  const segments = [];
  const seenAssets = /* @__PURE__ */ new Set();
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") {
      continue;
    }
    const type = typeof entry.type === "string" ? entry.type : "";
    const toolCalls = Array.isArray(entry.toolCalls) ? entry.toolCalls : [];
    for (const call of toolCalls) {
      if (!call || typeof call !== "object" || typeof call.result !== "string") {
        continue;
      }
      const text = normalizeText(call.result);
      if (text) {
        segments.push({ role: "assistant", text });
      }
    }
    if (typeof entry.blockHTML !== "string") {
      continue;
    }
    const names = [];
    for (const name of attachmentNamesFromHtml(entry.blockHTML)) {
      if (seenAssets.has(name)) {
        continue;
      }
      seenAssets.add(name);
      names.push(name);
    }
    if (names.length > 0) {
      segments.push({ role: type === "user" ? "user" : "assistant", text: names.join(" ") });
    }
  }
  return segments;
}
function extractSegments(payload, scope = "text") {
  const data = payload && typeof payload === "object" ? payload : {};
  const entries = Array.isArray(data.entries) ? data.entries : [];
  const messages = Array.isArray(data.messages) ? data.messages : [];
  const history = Array.isArray(data.messageHistory) ? data.messageHistory : [];
  let segments = [];
  let unknowns = 0;
  if (entries.length > 0) {
    const result = segmentsFromEntries(entries);
    segments = result.segments;
    unknowns = result.unknown;
    if (scope === "extended") {
      segments = segments.concat(extendedSegmentsFromEntries(entries));
    }
  } else if (history.length > 0) {
    segments = segmentsFromHistory(history);
  } else if (messages.length > 0) {
    segments = segmentsFromMessages(messages);
  }
  const revision = Number(data.revision);
  const updatedAt = Number(data.updatedAt);
  return {
    segments,
    revision: Number.isFinite(revision) ? revision : 0,
    updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0,
    unknowns
  };
}
function createContentRepository(request, isAlive, scopeSource = () => "text") {
  return {
    /**
     * 读一个会话的正文。
     *
     * 返回 {ok: true, segments, revision, updatedAt} 或 {ok: false, code, msg}。
     * 不改任何状态：缓存、去重、失效判断都在 content-index 里。
     */
    async fetch(id, scope) {
      if (typeof id !== "string" || !id) {
        return { ok: false, code: 400, msg: "invalid id" };
      }
      if (typeof isAlive === "function" && !isAlive()) {
        return { ok: false, code: -1, msg: "aborted" };
      }
      const result = await request(API + "/getSession", { id });
      if (!result || result.ok !== true) {
        return { ok: false, code: result && result.code || -1, msg: result && result.msg || "" };
      }
      const activeScope = scope !== void 0 ? scope : typeof scopeSource === "function" ? scopeSource() : "text";
      const extracted = extractSegments(result.data, activeScope === "extended" ? "extended" : "text");
      return Object.assign({ ok: true }, extracted);
    }
  };
}

// src/search/query.js
function foldText(value) {
  return String(value === void 0 || value === null ? "" : value).replace(/\s+/g, " ").trim();
}
function normalizeQuery(value) {
  return foldText(value).toLowerCase();
}
function titleScore(title, query) {
  if (!query) {
    return 0;
  }
  const text = foldText(title).toLowerCase();
  if (!text) {
    return 0;
  }
  if (text === query) {
    return 400;
  }
  if (text.startsWith(query)) {
    return 300;
  }
  if (text.includes(query)) {
    return 200;
  }
  return 0;
}
function scanSegments(segments, query) {
  const result = { hits: 0, first: null, roles: { user: 0, assistant: 0 } };
  if (!query || !Array.isArray(segments)) {
    return result;
  }
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index];
    if (!segment || typeof segment.text !== "string") {
      continue;
    }
    const haystack = segment.text.toLowerCase();
    let from = 0;
    let found = haystack.indexOf(query, from);
    while (found !== -1) {
      result.hits++;
      if (segment.role === "user" || segment.role === "assistant") {
        result.roles[segment.role]++;
      }
      if (!result.first) {
        result.first = { index, offset: found, role: segment.role };
      }
      from = found + query.length;
      found = haystack.indexOf(query, from);
      if (result.hits > 64) {
        break;
      }
    }
  }
  return result;
}
function buildSnippet(segment, offset, queryLength) {
  if (!segment || typeof segment.text !== "string" || !queryLength) {
    return null;
  }
  const text = segment.text;
  const start = Math.max(0, offset - CONTENT_SNIPPET_PAD);
  const end = Math.min(text.length, offset + queryLength + CONTENT_SNIPPET_PAD);
  return {
    // 命中位置可能和前后文相邻，前缀里已含命中前的文字
    prefix: text.slice(start, offset),
    hit: text.slice(offset, offset + queryLength),
    suffix: text.slice(offset + queryLength, end),
    ellipsisStart: start > 0,
    ellipsisEnd: end < text.length,
    role: segment.role
  };
}
function scoreCandidate(candidate, segments, query) {
  const base = titleScore(candidate && candidate.title, query);
  const scan = scanSegments(segments, query);
  if (scan.hits === 0) {
    return { score: base, match: null };
  }
  const bonus = Math.min(20, scan.hits * 5);
  let snippet = null;
  if (scan.first) {
    const segment = segments[scan.first.index];
    snippet = buildSnippet(segment, scan.first.offset, query.length);
  }
  return {
    score: base + (base > 0 ? 0 : 100) + bonus,
    match: {
      snippet,
      hits: scan.hits,
      roles: scan.roles
    }
  };
}
function sortResults(results) {
  return results.slice().sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const at = a.session && a.session.updatedAt || 0;
    const bt = b.session && b.session.updatedAt || 0;
    if (bt !== at) {
      return bt - at;
    }
    const aid = a.session && a.session.id || "";
    const bid = b.session && b.session.id || "";
    return aid < bid ? -1 : aid > bid ? 1 : 0;
  });
}

// src/search/content-index.js
function charCount(segments) {
  let total = 0;
  for (const segment of segments) {
    total += segment.text.length;
  }
  return total;
}
function createContentIndex(options) {
  const repository = options.repository;
  const storage = options.storage || null;
  const persistSource = typeof options.persist === "function" ? options.persist : () => options.persist !== false;
  const isAlive = typeof options.isAlive === "function" ? options.isAlive : () => true;
  const warn = typeof options.warn === "function" ? options.warn : () => {
  };
  const scanLimitSource = typeof options.scanLimit === "function" ? options.scanLimit : () => options.scanLimit === void 0 ? CONTENT_SCAN_LIMIT : options.scanLimit;
  const scopeSource = typeof options.scopeSource === "function" ? options.scopeSource : () => "text";
  const concurrency = Number(options.concurrency) > 0 ? Number(options.concurrency) : CONTENT_CONCURRENCY;
  const batch = Number(options.batch) > 0 ? Number(options.batch) : CONTENT_BATCH;
  const saveDelay = Number(options.saveDelay) >= 0 ? Number(options.saveDelay) : CONTENT_SAVE_DELAY;
  function persisting() {
    return !!storage && persistSource() && !disposed && isAlive();
  }
  function readable() {
    return !!storage && !disposed && isAlive();
  }
  function currentScanLimit() {
    return normalizeContentScanLimit(scanLimitSource());
  }
  function currentScope() {
    return scopeSource() === "extended" ? "extended" : "text";
  }
  let generation = 0;
  const cache = /* @__PURE__ */ new Map();
  const inflight = /* @__PURE__ */ new Map();
  let cachedChars = 0;
  let disposed = false;
  const dirty = /* @__PURE__ */ new Set();
  let saveTimer = 0;
  function scheduleSave() {
    if (!storage || dirty.size === 0) {
      return;
    }
    if (saveTimer) {
      return;
    }
    saveTimer = window.setTimeout(() => {
      saveTimer = 0;
      void flushSaves();
    }, saveDelay);
  }
  async function flushSaves() {
    if (!persisting() || dirty.size === 0) {
      dirty.clear();
      return;
    }
    const currentGeneration = generation;
    const ids = Array.from(dirty);
    dirty.clear();
    for (const id of ids) {
      const entry = cache.get(id);
      if (!entry) {
        continue;
      }
      if (!persisting() || generation !== currentGeneration || entry.scope !== currentScope()) {
        return;
      }
      try {
        await storage.upsert({
          id,
          updatedAt: entry.updatedAt,
          revision: entry.loadedRevision,
          segments: entry.segments,
          scope: entry.scope
        });
      } catch (error) {
        warn("content-index-save", "正文索引写盘失败：" + String(error && error.message || error).slice(0, 120));
      }
    }
  }
  function evict() {
    while (cache.size > CONTENT_CACHE_SESSIONS || cachedChars > CONTENT_CACHE_CHARS) {
      let oldestKey = "";
      let oldestAt = Infinity;
      for (const [key, entry2] of cache) {
        if (entry2.lastUsed < oldestAt) {
          oldestAt = entry2.lastUsed;
          oldestKey = key;
        }
      }
      if (!oldestKey) {
        return;
      }
      const entry = cache.get(oldestKey);
      cachedChars -= entry.chars;
      cache.delete(oldestKey);
    }
  }
  function put(id, value) {
    const existing = cache.get(id);
    if (existing) {
      cachedChars -= existing.chars;
    }
    const entry = Object.assign({}, value, { lastUsed: Date.now() });
    cache.set(id, entry);
    cachedChars += entry.chars;
    evict();
  }
  async function loadFromDisk(id, updatedAt, scope, expectedGeneration) {
    if (!readable()) {
      return null;
    }
    let record = null;
    try {
      record = await storage.getEntry(id, scope);
    } catch (error) {
      warn("content-index-load", "正文索引读盘失败：" + String(error && error.message || error).slice(0, 120));
      return null;
    }
    if (!record || disposed || !isAlive() || expectedGeneration !== generation || scope !== currentScope()) {
      return null;
    }
    put(id, {
      updatedAt: record.updatedAt || updatedAt || 0,
      loadedRevision: record.revision || 0,
      segments: record.segments,
      chars: record.chars || 0,
      scope
    });
    return record;
  }
  async function load(id, updatedAt, scope = currentScope(), expectedGeneration = generation) {
    if (disposed || !isAlive() || expectedGeneration !== generation || scope !== currentScope()) {
      return { ok: false, code: -1, aborted: true };
    }
    const hit = cache.get(id);
    if (hit) {
      if (hit.scope !== scope) {
        cachedChars -= hit.chars;
        cache.delete(id);
      } else {
        hit.lastUsed = Date.now();
        if (!updatedAt || hit.updatedAt === updatedAt) {
          return { ok: true, segments: hit.segments, stale: false };
        }
        return { ok: true, segments: hit.segments, stale: true };
      }
    }
    const key = expectedGeneration + "\0" + scope + "\0" + id;
    const pending = inflight.get(key);
    if (pending) {
      return pending;
    }
    let wantRefresh = false;
    const promise = (async () => {
      const fromDisk = await loadFromDisk(id, updatedAt, scope, expectedGeneration);
      if (disposed || !isAlive() || expectedGeneration !== generation || scope !== currentScope()) {
        return { ok: false, code: -1, aborted: true };
      }
      if (fromDisk) {
        const stale = !!updatedAt && fromDisk.updatedAt !== updatedAt;
        if (!stale) {
          return { ok: true, segments: fromDisk.segments, stale: false };
        }
        wantRefresh = true;
        return { ok: true, segments: fromDisk.segments, stale: true };
      }
      const result = await fetchAndCache(id, updatedAt, scope, expectedGeneration);
      return result;
    })();
    inflight.set(key, promise);
    try {
      return await promise;
    } finally {
      if (inflight.get(key) === promise) {
        inflight.delete(key);
      }
      if (wantRefresh && !disposed && isAlive() && expectedGeneration === generation && scope === currentScope()) {
        void refreshFromRepository(id, updatedAt, scope, expectedGeneration);
      }
    }
  }
  async function fetchAndCache(id, updatedAt, scope = currentScope(), expectedGeneration = generation) {
    const result = await repository.fetch(id, scope);
    if (disposed || !isAlive() || expectedGeneration !== generation || scope !== currentScope()) {
      return { ok: false, code: -1, aborted: true };
    }
    if (!result || result.ok !== true) {
      return { ok: false, code: result && result.code || -1 };
    }
    if (result.unknowns > 0) {
      warn("content-unknown-entry", String(result.unknowns) + " 个未知类型的条目已跳过");
    }
    put(id, {
      updatedAt: result.updatedAt || updatedAt || 0,
      loadedRevision: result.revision || 0,
      segments: result.segments,
      chars: charCount(result.segments),
      scope
    });
    dirty.add(id);
    scheduleSave();
    return { ok: true, segments: result.segments, stale: false };
  }
  async function refreshFromRepository(id, updatedAt, scope = currentScope(), expectedGeneration = generation) {
    if (disposed || !isAlive() || expectedGeneration !== generation || scope !== currentScope()) {
      return;
    }
    const key = expectedGeneration + "\0" + scope + "\0" + id;
    if (inflight.has(key)) {
      return;
    }
    const promise = fetchAndCache(id, updatedAt, scope, expectedGeneration).catch(() => null);
    inflight.set(key, promise);
    try {
      await promise;
    } finally {
      if (inflight.get(key) === promise) {
        inflight.delete(key);
      }
    }
  }
  function reconcile(sessions, complete) {
    const alive = /* @__PURE__ */ new Set();
    for (const session of sessions) {
      if (!session || typeof session.id !== "string") {
        continue;
      }
      alive.add(session.id);
      const entry = cache.get(session.id);
      if (entry && session.updatedAt && entry.updatedAt !== session.updatedAt) {
        entry.updatedAt = 0;
      }
    }
    if (!complete) {
      return;
    }
    for (const id of Array.from(cache.keys())) {
      if (!alive.has(id)) {
        cachedChars -= cache.get(id).chars;
        cache.delete(id);
      }
    }
    if (persisting()) {
      void pruneDisk(alive);
    }
  }
  async function pruneDisk(aliveIds) {
    if (!persisting()) {
      return;
    }
    let metas = [];
    try {
      metas = await storage.listMeta();
    } catch (error) {
      return;
    }
    for (const meta of metas) {
      if (aliveIds.has(meta.id)) {
        continue;
      }
      if (!persisting()) {
        return;
      }
      try {
        await storage.remove(meta.id);
      } catch (error) {
        warn("content-index-prune", "清理已删除会话的正文索引失败：" + String(error && error.message || error).slice(0, 120));
      }
    }
  }
  async function search(params) {
    const candidates = Array.isArray(params.candidates) ? params.candidates : [];
    const query = params.query || "";
    const onBatch = typeof params.onBatch === "function" ? params.onBatch : () => {
    };
    const isCurrent = typeof params.isCurrent === "function" ? params.isCurrent : () => true;
    const scanLimit = currentScanLimit();
    const scope = currentScope();
    const expectedGeneration = generation;
    const limited = candidates.length > scanLimit;
    const targets = limited ? candidates.slice(0, scanLimit) : candidates;
    const progress = { scanned: 0, total: targets.length, failed: 0, stale: 0, limited, limit: scanLimit, skipped: candidates.length - targets.length };
    const results = [];
    let index = 0;
    while (index < targets.length) {
      if (disposed || !isAlive() || !isCurrent() || expectedGeneration !== generation || scope !== currentScope()) {
        break;
      }
      const batchItems = targets.slice(index, index + batch);
      index += batchItems.length;
      for (let start = 0; start < batchItems.length; start += concurrency) {
        if (disposed || !isAlive() || !isCurrent() || expectedGeneration !== generation || scope !== currentScope()) {
          break;
        }
        const slice = batchItems.slice(start, start + concurrency);
        const settled = await Promise.all(slice.map(async (candidate) => {
          const loaded = await load(candidate.id, candidate.updatedAt, scope, expectedGeneration);
          return { candidate, loaded };
        }));
        for (const { candidate, loaded } of settled) {
          progress.scanned++;
          if (!loaded.ok) {
            progress.failed++;
            continue;
          }
          if (loaded.stale) {
            progress.stale++;
          }
          const scored = scoreCandidate(candidate, loaded.segments, query);
          if (scored.score <= 0) {
            continue;
          }
          results.push({
            session: candidate,
            score: scored.score,
            match: scored.match,
            stale: loaded.stale
          });
        }
      }
      if (!isCurrent()) {
        break;
      }
      onBatch(sortResults(results), Object.assign({}, progress));
    }
    return { results: sortResults(results), progress };
  }
  async function resetScope() {
    if (disposed) {
      return false;
    }
    generation++;
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = 0;
    }
    dirty.clear();
    cache.clear();
    cachedChars = 0;
    inflight.clear();
    if (!storage) {
      return true;
    }
    try {
      return await storage.clear();
    } catch (error) {
      warn("content-index-reset", "清理旧搜索范围的正文索引失败：" + String(error && error.message || error).slice(0, 120));
      return false;
    }
  }
  function dispose() {
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = 0;
    }
    void flushSaves();
    disposed = true;
    cache.clear();
    cachedChars = 0;
    inflight.clear();
    dirty.clear();
  }
  return {
    search,
    reconcile,
    resetScope,
    dispose,
    /** 立刻把待写的正文落盘。测试与「立即保存」用。 */
    flush: () => flushSaves(),
    /** 设置里清除正文索引时调用：取消待写任务并删掉磁盘上的索引（内存缓存保留）。 */
    clearDisk: async () => {
      if (!storage) {
        return true;
      }
      dirty.clear();
      if (saveTimer) {
        window.clearTimeout(saveTimer);
        saveTimer = 0;
      }
      return storage.clear();
    },
    /**
     * 设置面板用：磁盘上正文索引的占用情况 {entries, chars, bytes, totalBytes}。
     * 没有配置持久化层时返回 available:false，由界面决定怎么显示。
     */
    diskStats: async () => {
      if (!storage) {
        return { available: false, entries: 0, chars: 0, bytes: 0, totalBytes: 0, lastWriteAt: 0 };
      }
      try {
        const stats = await storage.diskStats();
        return Object.assign({ available: true }, stats);
      } catch (error) {
        warn("content-index-stats", "读取正文索引占用失败：" + String(error && error.message || error).slice(0, 120));
        return { available: false, entries: 0, chars: 0, bytes: 0, totalBytes: 0, lastWriteAt: 0 };
      }
    },
    /** 测试与诊断用：当前缓存了哪些会话。 */
    keys: () => Array.from(cache.keys()),
    stats: () => ({ sessions: cache.size, chars: cachedChars, inflight: inflight.size, disposed, scope: currentScope() })
  };
}

// src/state/content-index-storage.js
var CONTENT_STORAGE_DIR = "agent-session-content-v1";
var CONTENT_MANIFEST_NAME = CONTENT_STORAGE_DIR + "/manifest.json";
function encodeEntryName(id) {
  const raw = String(id || "");
  let name = "";
  for (const ch of raw) {
    if (/[A-Za-z0-9_-]/.test(ch)) {
      name += ch;
    } else {
      name += "_" + ch.codePointAt(0).toString(16).padStart(4, "0");
    }
  }
  if (!name) {
    return "_";
  }
  if (name.length > 120) {
    let hash = 0;
    for (let index = 0; index < name.length; index++) {
      hash = hash * 31 + name.charCodeAt(index) >>> 0;
    }
    name = name.slice(0, 100) + "-" + hash.toString(16);
  }
  return name;
}
function entryPath(id) {
  return CONTENT_STORAGE_DIR + "/" + encodeEntryName(id) + ".json";
}
function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function utf8Bytes(text) {
  let bytes = 0;
  const value = String(text);
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code < 128) {
      bytes += 1;
    } else if (code < 2048) {
      bytes += 2;
    } else if (code >= 55296 && code <= 56319 && index + 1 < value.length) {
      bytes += 4;
      index++;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}
function sanitizeSegments(raw) {
  if (!Array.isArray(raw)) {
    return [];
  }
  const segments = [];
  for (const item of raw) {
    if (!isPlainObject(item)) {
      continue;
    }
    const text = typeof item.text === "string" ? item.text : "";
    if (!text) {
      continue;
    }
    segments.push({ role: item.role === "assistant" ? "assistant" : "user", text });
  }
  return segments;
}
function textChars(segments) {
  let total = 0;
  for (const segment of segments) {
    total += segment.text.length;
  }
  return total;
}
function parseManifest(raw) {
  const empty = { schemaVersion: 1, parserVersion: CONTENT_PARSER_VERSION, entries: [], chars: 0, bytes: 0, lastWriteAt: 0 };
  if (!isPlainObject(raw)) {
    return empty;
  }
  if (raw.parserVersion !== CONTENT_PARSER_VERSION) {
    return empty;
  }
  const entries = [];
  let chars = 0;
  let bytes = 0;
  const list = Array.isArray(raw.entries) ? raw.entries : [];
  for (const item of list) {
    if (!isPlainObject(item)) {
      continue;
    }
    const id = typeof item.id === "string" ? item.id : "";
    if (!id) {
      continue;
    }
    const charCount2 = Number(item.chars);
    const byteCount = Number(item.bytes);
    const entry = {
      id,
      updatedAt: Number(item.updatedAt) || 0,
      revision: Number(item.revision) || 0,
      chars: Number.isFinite(charCount2) && charCount2 > 0 ? charCount2 : 0,
      segments: Number(item.segments) || 0,
      lastUsed: Number(item.lastUsed) || 0,
      // 0.5.x 的清单没有 scope，按默认的正文范围处理；扩展范围条目不能复用。
      scope: item.scope === "extended" ? "extended" : "text",
      // 0.4.0 写出的清单没有 bytes，先记 0，第一次读占用时再补算。
      bytes: Number.isFinite(byteCount) && byteCount > 0 ? byteCount : 0
    };
    chars += entry.chars;
    bytes += entry.bytes;
    entries.push(entry);
  }
  return {
    schemaVersion: 1,
    parserVersion: CONTENT_PARSER_VERSION,
    entries,
    chars,
    bytes,
    lastWriteAt: Number(raw.lastWriteAt) || 0
  };
}
function createContentIndexStorage(options) {
  const plugin = options.plugin;
  const isAlive = typeof options.isAlive === "function" ? options.isAlive : () => true;
  const warn = typeof options.warn === "function" ? options.warn : () => {
  };
  const budgetChars = Number(options.budgetChars) > 0 ? Number(options.budgetChars) : 0;
  const budgetEntries = Number(options.budgetEntries) > 0 ? Number(options.budgetEntries) : 0;
  let manifest = { schemaVersion: 1, parserVersion: CONTENT_PARSER_VERSION, entries: [], chars: 0, bytes: 0, lastWriteAt: 0 };
  let manifestLoaded = false;
  const writeChain = /* @__PURE__ */ new Map();
  let disposed = false;
  async function readManifest() {
    if (manifestLoaded) {
      return manifest;
    }
    manifestLoaded = true;
    try {
      const raw = await plugin.loadData(CONTENT_MANIFEST_NAME);
      manifest = parseManifest(raw);
    } catch (error) {
      manifest = { schemaVersion: 1, parserVersion: CONTENT_PARSER_VERSION, entries: [], chars: 0, bytes: 0, lastWriteAt: 0 };
    }
    return manifest;
  }
  function findMeta(id) {
    return manifest.entries.find((item) => item.id === id) || null;
  }
  function dropMeta(id) {
    const index = manifest.entries.findIndex((item) => item.id === id);
    if (index < 0) {
      return false;
    }
    manifest.chars -= manifest.entries[index].chars;
    if (manifest.chars < 0) {
      manifest.chars = 0;
    }
    manifest.bytes -= manifest.entries[index].bytes || 0;
    if (manifest.bytes < 0) {
      manifest.bytes = 0;
    }
    manifest.entries.splice(index, 1);
    return true;
  }
  async function trim() {
    if (!budgetEntries && !budgetChars) {
      return;
    }
    const sorted = manifest.entries.slice().sort((left, right) => left.lastUsed - right.lastUsed);
    while (sorted.length > 0) {
      const overEntries = budgetEntries > 0 && manifest.entries.length > budgetEntries;
      const overChars = budgetChars > 0 && manifest.chars > budgetChars;
      if (!overEntries && !overChars) {
        return;
      }
      const victim = sorted.shift();
      await removeEntry(victim.id);
    }
  }
  async function writeManifest() {
    const previousWriteAt = manifest.lastWriteAt || 0;
    manifest.lastWriteAt = Date.now();
    try {
      await plugin.saveData(CONTENT_MANIFEST_NAME, {
        schemaVersion: 1,
        parserVersion: CONTENT_PARSER_VERSION,
        chars: manifest.chars,
        bytes: manifest.bytes,
        entries: manifest.entries,
        lastWriteAt: manifest.lastWriteAt
      });
      return true;
    } catch (error) {
      manifest.lastWriteAt = previousWriteAt;
      warn("content-index-write", "写入正文索引清单失败：" + String(error && error.message || error).slice(0, 120));
      return false;
    }
  }
  function discard(id) {
    if (dropMeta(id)) {
      void writeManifest();
    }
  }
  async function getEntry(id, scope = "text") {
    if (disposed || !isAlive() || !id) {
      return null;
    }
    const normalizedScope = scope === "extended" ? "extended" : "text";
    const loaded = await readManifest();
    const meta = loaded.entries.find((item) => item.id === id);
    if (!meta || (meta.scope || "text") !== normalizedScope) {
      return null;
    }
    let raw = null;
    try {
      raw = await plugin.loadData(entryPath(id));
    } catch (error) {
      discard(id);
      return null;
    }
    if (!isPlainObject(raw) || raw.parserVersion !== CONTENT_PARSER_VERSION) {
      discard(id);
      return null;
    }
    if ((raw.scope === "extended" ? "extended" : "text") !== normalizedScope) {
      return null;
    }
    const segments = sanitizeSegments(raw.segments);
    if (segments.length === 0) {
      discard(id);
      return null;
    }
    return {
      id,
      updatedAt: Number(raw.updatedAt) || 0,
      revision: Number(raw.revision) || 0,
      segments,
      chars: textChars(segments)
    };
  }
  function upsert(entry) {
    if (disposed || !isAlive() || !entry || !entry.id) {
      return Promise.resolve(false);
    }
    const id = entry.id;
    const previous = writeChain.get(id) || Promise.resolve(true);
    const task = previous.then(async () => {
      if (disposed || !isAlive()) {
        return false;
      }
      const loaded = await readManifest();
      const segments = sanitizeSegments(entry.segments);
      if (segments.length === 0) {
        return false;
      }
      const chars = textChars(segments);
      const scope = entry.scope === "extended" ? "extended" : "text";
      const record = {
        schemaVersion: 1,
        parserVersion: CONTENT_PARSER_VERSION,
        id,
        scope,
        updatedAt: Number(entry.updatedAt) || 0,
        revision: Number(entry.revision) || 0,
        chars,
        segments
      };
      const bytes = utf8Bytes(JSON.stringify(record));
      const ok = await (async () => {
        try {
          await plugin.saveData(entryPath(id), record);
          return true;
        } catch (error) {
          warn("content-index-write", "写入正文索引条目失败：" + String(error && error.message || error).slice(0, 120));
          return false;
        }
      })();
      if (!ok) {
        return false;
      }
      dropMeta(id);
      loaded.entries.push({
        id,
        updatedAt: Number(entry.updatedAt) || 0,
        revision: Number(entry.revision) || 0,
        chars,
        segments: segments.length,
        lastUsed: Date.now(),
        scope,
        bytes
      });
      loaded.chars += chars;
      loaded.bytes += bytes;
      await writeManifest();
      await trim();
      return true;
    });
    writeChain.set(id, task.catch(() => false));
    task.catch(() => false).then(() => {
      if (writeChain.get(id) === task) {
        writeChain.delete(id);
      }
    });
    return task;
  }
  async function removeEntry(id) {
    if (!id) {
      return false;
    }
    const loaded = await readManifest();
    const existed = dropMeta(id);
    try {
      await plugin.removeData(entryPath(id));
    } catch (error) {
    }
    if (existed) {
      await writeManifest();
    }
    return existed;
  }
  async function clear() {
    if (disposed) {
      return true;
    }
    try {
      await Promise.all(Array.from(writeChain.values()));
    } catch (error) {
    }
    const loaded = await readManifest();
    const ids = loaded.entries.map((item) => item.id);
    for (const id of ids) {
      try {
        await plugin.removeData(entryPath(id));
      } catch (error) {
      }
    }
    manifest = { schemaVersion: 1, parserVersion: CONTENT_PARSER_VERSION, entries: [], chars: 0, bytes: 0, lastWriteAt: 0 };
    try {
      await plugin.removeData(CONTENT_MANIFEST_NAME);
    } catch (error) {
    }
    manifestLoaded = true;
    return true;
  }
  async function listMeta() {
    const loaded = await readManifest();
    return loaded.entries.slice();
  }
  async function diskStats() {
    const loaded = await readManifest();
    let repaired = false;
    for (const entry of loaded.entries) {
      if (entry.bytes > 0 || entry.chars <= 0) {
        continue;
      }
      try {
        const raw = await plugin.loadData(entryPath(entry.id));
        if (!isPlainObject(raw)) {
          continue;
        }
        entry.bytes = utf8Bytes(JSON.stringify(raw));
        loaded.bytes += entry.bytes;
        repaired = true;
      } catch (error) {
      }
    }
    if (repaired) {
      await writeManifest();
    }
    const manifestBytes = utf8Bytes(JSON.stringify({
      schemaVersion: 1,
      parserVersion: CONTENT_PARSER_VERSION,
      chars: loaded.chars,
      bytes: loaded.bytes,
      entries: loaded.entries,
      lastWriteAt: loaded.lastWriteAt || 0
    }));
    return {
      entries: loaded.entries.length,
      chars: loaded.chars,
      bytes: loaded.bytes,
      totalBytes: loaded.bytes + manifestBytes,
      loaded: manifestLoaded,
      lastWriteAt: loaded.lastWriteAt || 0
    };
  }
  function dispose() {
    disposed = true;
    writeChain.clear();
  }
  return {
    getEntry,
    upsert,
    remove: removeEntry,
    clear,
    listMeta,
    diskStats,
    dispose,
    /** 测试与诊断用。 */
    stats: () => ({ entries: manifest.entries.length, chars: manifest.chars, bytes: manifest.bytes, loaded: manifestLoaded, lastWriteAt: manifest.lastWriteAt || 0 })
  };
}

// src/native/agent-panel-adapter.js
var POPUP_MOBILE_CLASS = "agent-session-popup--mobile";
var ADAPTER_FAIL = {
  NO_PANEL: "no-panel",
  NO_MENU_BTN: "no-menu-btn",
  NO_POPUP: "no-popup",
  NO_ITEM: "no-item",
  NO_RENAME: "no-rename",
  NO_DELETE: "no-delete",
  NO_LAYOUT: "no-layout",
  INVISIBLE: "invisible",
  ABORTED: "aborted"
};
function readViewport() {
  const vv = typeof window !== "undefined" ? window.visualViewport : null;
  if (vv && vv.width > 0 && vv.height > 0) {
    return { left: vv.offsetLeft || 0, top: vv.offsetTop || 0, width: vv.width, height: vv.height };
  }
  const width = typeof window !== "undefined" && window.innerWidth || 0;
  const height = typeof window !== "undefined" && window.innerHeight || 0;
  return { left: 0, top: 0, width, height };
}
function clampToViewport(left, top, width, height, viewport, margin) {
  const gap = Number.isFinite(margin) ? margin : POPUP_VIEWPORT_MARGIN;
  const minLeft = viewport.left + gap;
  const minTop = viewport.top + gap;
  const maxLeft = viewport.left + viewport.width - gap - width;
  const maxTop = viewport.top + viewport.height - gap - height;
  return {
    left: Math.round(Math.min(Math.max(left, minLeft), Math.max(minLeft, maxLeft))),
    top: Math.round(Math.min(Math.max(top, minTop), Math.max(minTop, maxTop)))
  };
}
function computePopupPosition(options) {
  const viewport = options.viewport;
  const size = options.size;
  const margin = options.margin;
  const anchor = options.anchor;
  const strategy = options.strategy;
  const centered = {
    left: viewport.left + (viewport.width - size.width) / 2,
    top: viewport.top + (viewport.height - size.height) / 2
  };
  if (strategy !== "anchor" || !anchor || anchor.width <= 0 || anchor.height <= 0) {
    return {
      position: clampToViewport(centered.left, centered.top, size.width, size.height, viewport, margin),
      fallback: strategy === "anchor" ? "anchor-invalid" : ""
    };
  }
  const anchoredLeft = anchor.left;
  const anchoredTop = anchor.bottom + 4;
  const clamped = clampToViewport(
    anchoredLeft,
    anchoredTop,
    size.width,
    size.height,
    viewport,
    margin
  );
  const anchorVisible = anchor.bottom > viewport.top && anchor.top < viewport.top + viewport.height && anchor.right > viewport.left && anchor.left < viewport.left + viewport.width;
  if (!anchorVisible) {
    return {
      position: clampToViewport(centered.left, centered.top, size.width, size.height, viewport, margin),
      fallback: "anchor-offscreen"
    };
  }
  return { position: clamped, fallback: "" };
}
function createAgentPanelAdapter(options) {
  const getPanel = options.getPanel;
  const warn = options.warn || (() => {
  });
  const clearWarn = options.clearWarn || (() => {
  });
  const alive = typeof options.alive === "function" ? options.alive : () => true;
  const getSessions = options.getSessions || (() => []);
  const getTitle = options.getTitle || (() => "");
  const onRenameDone = typeof options.onRenameDone === "function" ? options.onRenameDone : (() => {
  });
  let cachedInstance = null;
  function panel() {
    const current = getPanel();
    if (!current || !current.isConnected) {
      return null;
    }
    return current;
  }
  function findInstance() {
    const current = panel();
    if (!current) {
      return null;
    }
    if (cachedInstance && cachedInstance.panelElement === current) {
      return cachedInstance;
    }
    cachedInstance = null;
    const layout = window.siyuan && window.siyuan.layout;
    if (!layout || typeof layout !== "object") {
      warn("instance-layout", "window.siyuan.layout 不可用，无法读取当前会话 id");
      return null;
    }
    const docks = [layout.leftDock, layout.rightDock, layout.bottomDock];
    for (const dock of docks) {
      const data = dock && dock.data;
      if (!data || typeof data !== "object") {
        continue;
      }
      for (const key of Object.keys(data)) {
        const candidate = data[key];
        if (candidate && candidate.panelElement === current) {
          cachedInstance = candidate;
          clearWarn("instance-miss");
          clearWarn("instance-layout");
          return candidate;
        }
      }
    }
    warn("instance-miss", "在左侧/右侧/底部停靠栏里都没有找到当前智能体面板实例，当前会话只能靠兜底逻辑判断");
    return null;
  }
  function instanceSessionId() {
    const instance = findInstance();
    if (!instance) {
      return "";
    }
    return typeof instance.sessionId === "string" ? instance.sessionId : "";
  }
  function readPopupActiveId() {
    const popup = document.querySelector(POPUP_SELECTOR);
    if (!popup) {
      return "";
    }
    const checked = popup.querySelector(CHECKED_SELECTOR);
    if (!checked) {
      return "";
    }
    const item = checked.closest(ITEM_SELECTOR + "[data-id]");
    const id = item && item.getAttribute("data-id");
    return id || "";
  }
  async function waitForPopup(timeout, hide) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (!alive()) {
        return null;
      }
      const popup = document.querySelector(POPUP_SELECTOR);
      if (popup) {
        if (hide) {
          popup.style.visibility = "hidden";
        }
        return popup;
      }
      await sleep(40);
    }
    warn("popup-timeout", "点了会话菜单按钮后 " + timeout + "ms 内没有出现会话浮层 " + POPUP_SELECTOR + "，切换功能会退回会话管理列表");
    return null;
  }
  async function waitForItem(popup, id, timeout, sessionTitle) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (!alive()) {
        return null;
      }
      const item = findById(popup, ITEM_SELECTOR, id);
      if (item) {
        return item;
      }
      await sleep(60);
    }
    const sessions = getSessions();
    const session = sessions.find((entry) => entry.id === id);
    const title = session && session.title || sessionTitle || "";
    const input = popup.querySelector(SEARCH_SELECTOR);
    if (!input || !title) {
      warn("item-miss-" + id, "会话浮层里找不到 " + id + "（" + (title ? "搜索框不存在" : "会话列表里没有这条记录") + "）");
      return null;
    }
    input.value = title;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await sleep(500);
    if (!alive()) {
      return null;
    }
    const found = findById(popup, ITEM_SELECTOR, id);
    if (!found) {
      warn("item-still-miss-" + id, "按标题「" + title + "」搜索后仍然找不到该会话，可能已被删除");
    }
    return found;
  }
  async function openPopup(options2) {
    const source = options2 && options2.source || "";
    const hideUntilSettled = !(options2 && options2.hideUntilSettled === false);
    const timeout = options2 && options2.timeout > 0 ? options2.timeout : POPUP_WAIT_MS;
    const started = Date.now();
    const fail = (code, stage, layoutText) => ({
      fail: code,
      stage,
      waited: Date.now() - started,
      rect: describeRect(button),
      layout: layoutText || "",
      source
    });
    const current = panel();
    if (!current) {
      return fail(ADAPTER_FAIL.NO_PANEL, "panel");
    }
    const existing = document.querySelector(POPUP_SELECTOR);
    if (existing) {
      const input = existing.querySelector(SEARCH_SELECTOR);
      if (hideUntilSettled === false) {
        existing.style.visibility = "";
      }
      return {
        popup: existing,
        created: false,
        searchValue: input ? input.value : "",
        button: null,
        fallback: "",
        source
      };
    }
    const button = current.querySelector(MENU_BTN_SELECTOR);
    if (!button) {
      warn("menu-btn-miss", "面板里找不到会话管理按钮 " + MENU_BTN_SELECTOR + "，无法用点击的方式操作会话");
      return fail(ADAPTER_FAIL.NO_MENU_BTN, "button");
    }
    const ready = await waitForLayout(current, button);
    if (ready === false) {
      return fail(ADAPTER_FAIL.NO_LAYOUT, "layout", describeLayout(current, button));
    }
    const stillOurs = alive() && panel() === current && button.isConnected && (typeof current.contains !== "function" || current.contains(button));
    const measuredNow = stillOurs && isLayoutReady(current, button);
    if (!stillOurs || !measuredNow && ready !== "forced") {
      return fail(
        alive() ? ADAPTER_FAIL.NO_LAYOUT : ADAPTER_FAIL.ABORTED,
        "recheck",
        describeLayout(current, button)
      );
    }
    if (ready === "forced" && !measuredNow) {
      warn("popup-layout-unsettled", "点击前这一帧按钮尺寸为 0（" + describeLayout(current, button) + "），仍继续，由定位兜底");
    }
    try {
      button.click();
    } catch (error) {
      warn("popup-click", "调用原生会话菜单按钮时抛错：" + describeError(error));
      return fail(ADAPTER_FAIL.NO_POPUP, "click");
    }
    const popup = await waitForPopup(timeout, hideUntilSettled);
    if (!popup) {
      return fail(alive() ? ADAPTER_FAIL.NO_POPUP : ADAPTER_FAIL.ABORTED, "popup");
    }
    try {
      const fallback = await settlePopup(popup, button, source);
      const input = popup.querySelector(SEARCH_SELECTOR);
      return { popup, created: true, searchValue: input ? input.value : "", button, fallback, source };
    } catch (error) {
      warn("popup-place", "浮层出现后定位失败：" + describeError(error));
      return fail(ADAPTER_FAIL.NO_POPUP, "place");
    }
  }
  function describeError(error) {
    if (!error) {
      return "unknown";
    }
    return String(error.message || error.name || error).slice(0, 160);
  }
  function describeRect(element) {
    if (!element) {
      return "no-element";
    }
    if (typeof element.getBoundingClientRect !== "function") {
      return "no-rect";
    }
    let rect = null;
    try {
      rect = element.getBoundingClientRect();
    } catch (error) {
      return "rect-error";
    }
    if (!rect) {
      return "no-rect";
    }
    const round = (value) => Math.round(Number(value) || 0);
    return round(rect.left) + "," + round(rect.top) + " " + round(rect.width) + "x" + round(rect.height);
  }
  async function waitForLayout(panelNode, button) {
    let previous = null;
    let measurable = false;
    for (let frame = 0; frame < POPUP_LAYOUT_MAX_FRAMES; frame++) {
      if (!alive()) {
        return false;
      }
      if (panelNode !== panel()) {
        return false;
      }
      if (!isLayoutReady(panelNode, button)) {
        previous = null;
        await nextFrame(POPUP_LAYOUT_MAX_MS);
        continue;
      }
      measurable = true;
      const rect = readButtonRect(button);
      if (rect && previous && sameRect(rect, previous)) {
        return true;
      }
      previous = rect;
      await nextFrame(POPUP_LAYOUT_MAX_MS);
    }
    if (measurable && alive() && panelNode === panel() && button && button.isConnected && typeof panelNode.contains === "function" && panelNode.contains(button)) {
      warn("popup-layout-unsettled", "会话菜单按钮在 " + POPUP_LAYOUT_MAX_FRAMES + " 帧内没静止（" + describeLayout(panelNode, button) + "），继续打开，浮层出现后由定位兜底修正");
      return "forced";
    }
    warn("popup-layout", "面板或会话菜单按钮在 " + POPUP_LAYOUT_MAX_FRAMES + " 帧（每帧上限 " + POPUP_LAYOUT_MAX_MS + "ms）内不可用（" + describeLayout(panelNode, button) + "），已放弃打开原生浮层以免它落到屏幕角落");
    return false;
  }
  function describeLayout(panelNode, button) {
    const parts = [];
    parts.push("panel:" + (panelNode && panelNode.isConnected ? "ok" : "gone"));
    parts.push("btn:" + (button && button.isConnected ? "ok" : "gone"));
    if (panelNode && button && typeof panelNode.contains === "function") {
      parts.push("own:" + (panelNode.contains(button) ? "ok" : "nested-elsewhere"));
    }
    parts.push("prect:" + describeRect(panelNode));
    parts.push("brect:" + describeRect(button));
    parts.push("chain:" + describeChain(button, panelNode));
    return parts.join(" ");
  }
  function describeChain(element, stopAt) {
    if (!element) {
      return "no-element";
    }
    const parts = [];
    let node = element;
    let depth = 0;
    while (node && depth < 6) {
      const raw = node.className ? String(node.className).trim() : "";
      const tag = (raw ? raw.replace(/\s+/g, ".") : node.nodeName) || "?";
      let display = "?";
      let visibility = "?";
      try {
        if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
          const style = window.getComputedStyle(node);
          if (style) {
            display = style.display || "?";
            visibility = style.visibility || "?";
          }
        }
      } catch (error) {
        display = "err";
      }
      let inline = "";
      if (node.style) {
        const attr = typeof node.style.cssText === "string" && node.style.cssText || (typeof node.getAttribute === "function" ? node.getAttribute("style") : "") || "";
        if (attr.trim()) {
          inline = ",s:[" + attr.trim().replace(/\s+/g, " ").slice(0, 80) + "]";
        }
      }
      parts.push(tag + "{d:" + display + ",v:" + visibility + inline + "," + describeRect(node) + "}");
      if (node === stopAt || !node.parentElement) {
        break;
      }
      node = node.parentElement;
      depth += 1;
    }
    return parts.join(" < ");
  }
  function nextFrame(timeoutMs) {
    const tick = typeof window !== "undefined" && typeof window.requestAnimationFrame === "function" ? new Promise((resolve) => window.requestAnimationFrame(() => resolve())) : sleep(16);
    if (!(timeoutMs > 0)) {
      return tick;
    }
    return Promise.race([tick, sleep(timeoutMs)]);
  }
  function isLayoutReady(panelNode, button) {
    if (!panelNode || !panelNode.isConnected || !button || !button.isConnected) {
      return false;
    }
    if (typeof panelNode.contains === "function" && !panelNode.contains(button)) {
      return false;
    }
    const panelRect = panelNode.getBoundingClientRect();
    if (!panelRect || panelRect.width <= 0 || panelRect.height <= 0) {
      return false;
    }
    if (isHiddenByStyle(button)) {
      return true;
    }
    const rect = button.getBoundingClientRect();
    return !!rect && rect.width > 0 && rect.height > 0;
  }
  function isHiddenByStyle(element) {
    if (!element) {
      return false;
    }
    try {
      if (typeof window === "undefined" || typeof window.getComputedStyle !== "function") {
        return false;
      }
      const style = window.getComputedStyle(element);
      if (!style) {
        return false;
      }
      return style.display === "none" || style.visibility === "hidden";
    } catch (error) {
      return false;
    }
  }
  function readButtonRect(button) {
    const rect = button.getBoundingClientRect();
    if (!rect) {
      return null;
    }
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  }
  function sameRect(a, b) {
    return Math.abs(a.left - b.left) <= 1 && Math.abs(a.top - b.top) <= 1 && Math.abs(a.width - b.width) <= 1 && Math.abs(a.height - b.height) <= 1;
  }
  function isPopupVisible(popup, options2) {
    if (!popup || !popup.isConnected) {
      return false;
    }
    const style = typeof window !== "undefined" && typeof window.getComputedStyle === "function" ? window.getComputedStyle(popup) : null;
    const display = style && style.display || popup.style.display || "";
    const visibility = style && style.visibility || popup.style.visibility || "";
    if (display === "none" || visibility === "hidden") {
      return false;
    }
    const rect = typeof popup.getBoundingClientRect === "function" ? popup.getBoundingClientRect() : null;
    const width = (rect && rect.width > 0 ? rect.width : 0) || popup.offsetWidth || 0;
    const height = (rect && rect.height > 0 ? rect.height : 0) || popup.offsetHeight || 0;
    if (width <= 0 || height <= 0) {
      return false;
    }
    if (popup.classList && popup.classList.contains(POPUP_MOBILE_CLASS)) {
      return true;
    }
    const viewport = readViewport();
    if (viewport.width <= 0 || viewport.height <= 0) {
      return true;
    }
    const left = rect ? rect.left : 0;
    const top = rect ? rect.top : 0;
    return left < viewport.left + viewport.width && left + width > viewport.left && top < viewport.top + viewport.height && top + height > viewport.top;
  }
  async function waitForPopupVisible(popup, timeout) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (!alive()) {
        return null;
      }
      if (isPopupVisible(popup)) {
        return popup;
      }
      await sleep(40);
    }
    return null;
  }
  function placePopup(popup, button, source) {
    if (!popup || !popup.isConnected || typeof popup.getBoundingClientRect !== "function") {
      return "";
    }
    if (popup.classList && popup.classList.contains(POPUP_MOBILE_CLASS)) {
      return "";
    }
    const rect = popup.getBoundingClientRect();
    const width = rect.width > 0 ? rect.width : popup.offsetWidth || 0;
    const height = rect.height > 0 ? rect.height : popup.offsetHeight || 0;
    if (width <= 0 || height <= 0) {
      return "";
    }
    const anchorRect = button && button.isConnected ? button.getBoundingClientRect() : null;
    const result = computePopupPosition({
      strategy: source === "picker" ? "center" : "anchor",
      viewport: readViewport(),
      size: { width, height },
      anchor: anchorRect,
      margin: POPUP_VIEWPORT_MARGIN
    });
    popup.style.left = result.position.left + "px";
    popup.style.top = result.position.top + "px";
    return result.fallback;
  }
  async function settlePopup(popup, button, source) {
    await nextFrame();
    if (!alive()) {
      return "";
    }
    return placePopup(popup, button, source);
  }
  function closePopup(handle, popup) {
    if (!popup || !popup.isConnected) {
      return;
    }
    const input = popup.querySelector(SEARCH_SELECTOR);
    if (input && typeof handle.searchValue === "string" && input.value !== handle.searchValue) {
      input.value = handle.searchValue;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (handle.created) {
      if (handle.button && handle.button.isConnected) {
        handle.button.click();
      }
      if (popup.isConnected && popup.style.visibility === "hidden") {
        popup.style.visibility = "";
      }
      return;
    }
    if (popup.style.visibility === "hidden") {
      popup.style.visibility = "";
    }
  }
  async function clickSession(id) {
    const handle = await openPopup();
    if (handle.fail) {
      return { ok: false, fail: handle.fail };
    }
    const popup = handle.popup;
    let item = null;
    try {
      item = await waitForItem(popup, id, 2500);
      if (!item) {
        return { ok: false, fail: ADAPTER_FAIL.NO_ITEM };
      }
      item.click();
      return { ok: true, item };
    } finally {
      closePopup(handle, popup);
    }
  }
  async function revealInManager(id, options2) {
    const source = options2 && options2.source || "";
    const targetId = typeof id === "string" ? id : "";
    const current = panel();
    if (!current) {
      return { ok: false, fail: ADAPTER_FAIL.NO_PANEL, located: false, source };
    }
    const handle = await openPopup({
      source,
      hideUntilSettled: false,
      timeout: MANAGER_OPEN_TIMEOUT
    });
    if (handle.fail) {
      return {
        ok: false,
        fail: handle.fail,
        located: false,
        source,
        stage: handle.stage,
        waited: handle.waited,
        rect: handle.rect || "",
        layout: handle.layout || ""
      };
    }
    const popup = handle.popup;
    popup.style.visibility = "";
    const visible = await waitForPopupVisible(popup, POPUP_WAIT_MS);
    if (!alive()) {
      return { ok: false, fail: ADAPTER_FAIL.ABORTED, located: false, source };
    }
    if (!visible) {
      warn("popup-invisible", "会话管理浮层已经创建但对用户不可见（display:none 或 visibility:hidden，或不在可见视口内），来源：" + (source || "unknown"));
      return { ok: false, fail: ADAPTER_FAIL.INVISIBLE, located: false, source, stage: "visible" };
    }
    if (!targetId) {
      return { ok: true, fail: "", located: true, source };
    }
    const item = await waitForItem(popup, targetId, POPUP_WAIT_MS);
    if (!alive()) {
      return { ok: false, fail: ADAPTER_FAIL.ABORTED, located: false, source };
    }
    if (!item) {
      return { ok: true, fail: "", located: false, source, stage: "item" };
    }
    try {
      item.scrollIntoView({ block: "nearest" });
      item.classList.add("agent-tabs__flash");
      window.setTimeout(() => {
        if (item.isConnected) {
          item.classList.remove("agent-tabs__flash");
        }
      }, 1600);
    } catch (error) {
      warn("popup-flash", "定位到目标会话后高亮失败：" + describeError(error));
    }
    return { ok: true, fail: "", located: true, source };
  }
  function findRenameButton(item) {
    const actions = Array.from(item.querySelectorAll(ITEM_ACTION_SELECTOR)).filter((el) => !el.classList.contains(ITEM_MORE_SELECTOR.replace(".", "")));
    if (actions.length === 0) {
      return null;
    }
    const semantic = actions.find((el) => {
      const action = (el.getAttribute("data-action") || "").toLowerCase();
      const type = (el.getAttribute("data-type") || "").toLowerCase();
      return action === "rename" || type === "rename" || action === "edit" || type === "edit";
    });
    if (semantic) {
      return semantic;
    }
    const named = actions.find((el) => {
      const text = (el.getAttribute("aria-label") || el.getAttribute("title") || "").toLowerCase();
      return text.includes("rename") || text.includes("重命名");
    });
    if (named) {
      return named;
    }
    const iconed = actions.find((el) => {
      const use = el.querySelector("use");
      const href = use && (use.getAttribute("xlink:href") || use.getAttribute("href") || "");
      return href === "#iconEdit";
    });
    if (iconed) {
      return iconed;
    }
    return null;
  }
  async function nativeAction(id, action) {
    const handle = await openPopup();
    if (handle.fail) {
      return { ok: false, fail: handle.fail };
    }
    const popup = handle.popup;
    popup.style.visibility = "";
    try {
      const item = await waitForItem(popup, id, 2500);
      if (!item) {
        return { ok: false, fail: ADAPTER_FAIL.NO_ITEM };
      }
      item.scrollIntoView({ block: "nearest" });
      if (action === "rename") {
        const renameBtn = findRenameButton(item);
        if (!renameBtn) {
          warn("rename-btn-miss", "会话项里找不到可确认语义的重命名按钮，已放弃点击以免误触其他操作");
          return { ok: false, fail: ADAPTER_FAIL.NO_RENAME };
        }
        renameBtn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
        window.setTimeout(() => {
          if (!item.isConnected) {
            return;
          }
          const input = item.querySelector("input");
          if (!input) {
            return;
          }
          let settled = false;
          const finish = () => {
            if (settled) {
              return;
            }
            settled = true;
            window.setTimeout(() => {
              if (alive()) {
                onRenameDone(id);
              }
            }, 150);
          };
          input.addEventListener("keydown", (event) => {
            if (event && event.key === "Enter") {
              finish();
            }
          });
          input.addEventListener("blur", finish);
          input.addEventListener("change", finish);
          input.focus();
          input.select();
        }, 40);
        return { ok: true };
      }
      const moreBtn = item.querySelector(ITEM_MORE_SELECTOR);
      if (!moreBtn) {
        return { ok: false, fail: ADAPTER_FAIL.NO_DELETE };
      }
      moreBtn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      await sleep(80);
      const deleteBtn = moreBtn.querySelector('[data-action="delete"]');
      if (!deleteBtn) {
        return { ok: false, fail: ADAPTER_FAIL.NO_DELETE };
      }
      deleteBtn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      return { ok: true };
    } finally {
      if (popup.isConnected && popup.style.visibility === "hidden") {
        popup.style.visibility = "";
      }
    }
  }
  function panelTitle() {
    const current = panel();
    if (!current) {
      return "";
    }
    const el = current.querySelector(TITLE_SELECTOR);
    return el && el.textContent ? el.textContent.trim() : "";
  }
  function clickNewSession() {
    const current = panel();
    if (!current) {
      return false;
    }
    const button = current.querySelector(NEW_BTN_SELECTOR);
    if (!button) {
      return false;
    }
    button.click();
    return true;
  }
  async function waitForSessionChange(instance, before) {
    const deadline = Date.now() + SWITCH_TIMEOUT;
    while (Date.now() < deadline) {
      await sleep(50);
      if (!alive()) {
        return false;
      }
      const now = typeof instance.sessionId === "string" ? instance.sessionId : "";
      if (now !== before) {
        return true;
      }
    }
    return false;
  }
  function forceEmptyView(instance) {
    if (!instance || typeof instance.handleCurrentSessionDeleted !== "function") {
      return false;
    }
    try {
      instance.handleCurrentSessionDeleted();
      return true;
    } catch (error) {
      warn("empty-state", "清空当前会话视图失败：" + String(error && error.message || error));
      return false;
    }
  }
  async function openEmptyState() {
    const current = panel();
    if (!current) {
      return true;
    }
    const instance = findInstance();
    const before = instance && typeof instance.sessionId === "string" ? instance.sessionId : "";
    if (instance && typeof instance.createSession === "function") {
      let created = false;
      try {
        await instance.createSession();
        created = true;
      } catch (error) {
        warn("empty-state", "创建新会话空状态失败，改用按钮兜底：" + String(error && error.message || error));
      }
      if (created) {
        if (!alive()) {
          return false;
        }
        if (instance.sessionId !== before) {
          return true;
        }
        if (await waitForSessionChange(instance, before)) {
          return true;
        }
        return forceEmptyView(instance);
      }
    }
    if (clickNewSession()) {
      if (!instance) {
        return true;
      }
      if (await waitForSessionChange(instance, before)) {
        return true;
      }
    }
    return forceEmptyView(instance);
  }
  function resetCache() {
    cachedInstance = null;
  }
  return {
    panel,
    findInstance,
    instanceSessionId,
    readPopupActiveId,
    clickSession,
    revealInManager,
    nativeAction,
    panelTitle,
    clickNewSession,
    openEmptyState,
    findRenameButton,
    resetCache,
    getKernelVersion: getTitle
  };
}

// src/native/switch-coordinator.js
var SwitchCoordinator = class {
  constructor(options) {
    this.adapter = options.adapter;
    this.store = options.store;
    this.isAlive = typeof options.isAlive === "function" ? options.isAlive : () => true;
    this.onPendingChange = options.onPendingChange || (() => {
    });
    this.onCommit = options.onCommit || (() => {
    });
    this.onFailure = options.onFailure || (() => {
    });
    this.requestRefresh = options.requestRefresh || (() => {
    });
    this.warn = options.warn || (() => {
    });
    this.token = 0;
    this.current = null;
    this.clickChain = Promise.resolve();
    this.busy = false;
  }
  isCurrent(request) {
    return !!request && this.current === request && request.token === this.token && this.isAlive();
  }
  /**
   * 发起切换。新请求会替换掉还没跑完的旧请求。
   * 返回是否「已确认切换到目标」。
   */
  switchTo(id) {
    if (!id || !this.isAlive()) {
      return Promise.resolve(false);
    }
    const request = {
      id,
      token: ++this.token,
      requestedAt: Date.now()
    };
    this.current = request;
    this.store.requestSwitch(id);
    this.onPendingChange(id);
    return (async () => {
      if (!this.isCurrent(request)) {
        return false;
      }
      this.busy = true;
      try {
        return await this.run(request);
      } finally {
        if (this.current === request) {
          this.busy = false;
        }
      }
    })();
  }
  async run(request) {
    const id = request.id;
    const confirmed = await this.tryInstanceSwitch(request);
    if (confirmed) {
      return this.finish(request, "instance");
    }
    if (!this.isCurrent(request)) {
      return false;
    }
    return this.enqueueClick(async () => {
      if (!this.isCurrent(request)) {
        return false;
      }
      const clicked = await this.adapter.clickSession(id);
      if (!this.isCurrent(request)) {
        return false;
      }
      if (!clicked.ok) {
        this.fail(request, clicked.fail);
        return false;
      }
      const evidence = await this.waitForEvidence(request);
      if (!this.isCurrent(request)) {
        return false;
      }
      if (evidence) {
        return this.finish(request, evidence);
      }
      this.warn(
        "switch-unconfirmed",
        "已在原生浮层里点了会话 " + id + "，但 " + SWITCH_CONFIRM_TIMEOUT + "ms 内没有读到确认信号，暂不提交高亮，等下一轮刷新核对"
      );
      this.onFailure("unconfirmed");
      return false;
    });
  }
  /**
   * 原生浮层是全局单例，只把点击兜底串行起来；
   * 原生 switchSession 自己排队，不需要再让新请求等旧请求跑完。
   */
  enqueueClick(task) {
    const run = this.clickChain.then(task, task);
    this.clickChain = run.then(() => void 0, () => void 0);
    return run;
  }
  /**
   * 走原生实例的 switchSession。
   * 某些状态下它既不 resolve 也不 reject，所以必须有兜底超时。
   */
  async tryInstanceSwitch(request) {
    const instance = this.adapter.findInstance();
    if (!instance || typeof instance.switchSession !== "function") {
      return false;
    }
    let settled = false;
    try {
      settled = await Promise.race([
        Promise.resolve().then(() => instance.switchSession(request.id)).then(() => true),
        sleep(SWITCH_TIMEOUT).then(() => false)
      ]);
    } catch (error) {
      console.warn("[agent-tabs] instance switch failed, falling back:", error);
      return false;
    }
    if (!this.isCurrent(request)) {
      return false;
    }
    if (!settled) {
      this.warn(
        "switch-timeout",
        "原生 switchSession 超过 " + SWITCH_TIMEOUT + "ms 没有返回，改用点击兜底"
      );
      return false;
    }
    return instance.sessionId === request.id;
  }
  /**
   * 点击之后等待原生给出确认。三条证据按可靠性排列：
   * 1. 实例 sessionId 等于目标
   * 2. 浮层勾选等于目标（浮层还开着时）
   * 3. 面板标题等于目标会话标题（且该标题在列表里唯一）
   */
  async waitForEvidence(request) {
    const start = Date.now();
    const target = this.store.get(request.id);
    const title = target ? target.title : "";
    const titleIsUnique = !!title && this.store.sessions.filter((session) => session.title === title).length === 1;
    while (Date.now() - start < SWITCH_CONFIRM_TIMEOUT) {
      if (!this.isCurrent(request)) {
        return "";
      }
      const instance = this.adapter.findInstance();
      if (instance && instance.sessionId === request.id) {
        return "instance";
      }
      if (this.adapter.readPopupActiveId() === request.id) {
        return "popup";
      }
      if (titleIsUnique && this.adapter.panelTitle() === title) {
        return "title";
      }
      await sleep(80);
    }
    return "";
  }
  finish(request, evidence) {
    this.current = null;
    this.busy = false;
    this.store.commitActive(request.id);
    this.onPendingChange("");
    this.onCommit(request.id, evidence);
    this.requestRefresh();
    return true;
  }
  fail(request, reason) {
    this.current = null;
    this.busy = false;
    this.store.clearPending();
    this.onPendingChange("");
    this.onFailure(reason);
  }
  /**
   * 面板被替换、插件卸载、浮层被关掉时调用：让所有在飞的请求失效。
   */
  invalidate() {
    this.token++;
    this.current = null;
    this.busy = false;
    this.store.clearPending();
    this.onPendingChange("");
  }
};

// src/state/store.js
var SessionStore = class {
  constructor() {
    this.sessions = [];
    this.activeId = "";
    this.lastKnownSessionId = "";
    this.pendingSwitchId = "";
    this.pendingSwitchAt = 0;
    this.unread = /* @__PURE__ */ new Map();
    this.completed = [];
    this.lastFetch = {
      code: null,
      total: 0,
      pages: 0,
      complete: false,
      hasTotal: false,
      status: "",
      at: 0
    };
    this.lastCompleteAt = 0;
    this.failStreak = 0;
    this.saveError = "";
  }
  ids() {
    return new Set(this.sessions.map((session) => session.id));
  }
  has(id) {
    return !!id && this.sessions.some((session) => session.id === id);
  }
  get(id) {
    return this.sessions.find((session) => session.id === id) || null;
  }
  /**
   * 合并一轮拉取结果。
   *
   * complete 为 false 时必须增量合并：这一轮没拿到的会话要保留，
   * 否则第二页拉失败会让后半段页签整体消失。
   *
   * 返回被清理掉的会话 id，交给上层去同步 pins / openTabs。
   * 未读也在这里迁移：完整结果里已经不存在的会话，其未读记录一并丢弃。
   */
  merge(normalized, complete) {
    const previous = new Map(this.sessions.map((session) => [session.id, session]));
    for (const session of normalized) {
      const old = previous.get(session.id);
      if (!old || !old.agentRunning) {
        continue;
      }
      if (!session.agentRunning && session.id !== this.activeId) {
        this.unread.set(session.id, Date.now());
        this.completed.push(session.id);
      }
    }
    let merged = normalized.slice();
    if (!complete) {
      const seen = new Set(merged.map((session) => session.id));
      for (const previousSession of previous.values()) {
        if (!seen.has(previousSession.id)) {
          merged.push(previousSession);
        }
      }
    }
    for (const session of merged) {
      if (session.agentRunning) {
        this.unread.delete(session.id);
      }
    }
    this.sessions = merged;
    if (!complete) {
      return [];
    }
    const known = new Set(merged.map((session) => session.id));
    const removed = [];
    for (const id of previous.keys()) {
      if (!known.has(id)) {
        removed.push(id);
      }
    }
    for (const id of removed) {
      this.unread.delete(id);
    }
    for (const id of Array.from(this.unread.keys())) {
      if (!known.has(id)) {
        this.unread.delete(id);
      }
    }
    return removed;
  }
  /**
   * 提交一次已确认的切换。只有原生真的到了这个会话才调它。
   */
  commitActive(id) {
    if (!id) {
      return false;
    }
    const changed = this.activeId !== id;
    this.activeId = id;
    this.lastKnownSessionId = id;
    if (this.pendingSwitchId === id) {
      this.pendingSwitchId = "";
      this.pendingSwitchAt = 0;
    }
    this.unread.delete(id);
    return changed;
  }
  /**
   * 关闭当前页签时先把选中态预落到相邻目标。
   *
   * 原生切换仍要走完保存/加载/过渡，不能等它确认了才让标签栏有高亮；
   * 这里只改 activeId/lastKnownSessionId，保留 pending 供协调器继续跟踪，
   * 原生确认后由 commitActive 收尾，失败则由 resetActive 清掉。
   */
  previewActive(id) {
    if (!id) {
      return false;
    }
    const changed = this.activeId !== id;
    this.activeId = id;
    this.lastKnownSessionId = id;
    return changed;
  }
  /**
   * 清掉当前会话的活动状态，回到“没有可显示会话”的空状态。
   *
   * 关闭最后一个页签后由插件调用：此时原生面板已经切到新会话空状态，
   * 这里把 activeId / lastKnownSessionId / pending 一并清掉，避免下一轮同步
   * 又把刚关闭的会话认成当前会话。sessions、unread 等数据不动。
   */
  resetActive() {
    const changed = !!(this.activeId || this.lastKnownSessionId || this.pendingSwitchId);
    this.activeId = "";
    this.lastKnownSessionId = "";
    this.pendingSwitchId = "";
    this.pendingSwitchAt = 0;
    return changed;
  }
  /**
   * 记录一次「用户请求切换」。它只是请求，不改变 activeId。
   */
  requestSwitch(id) {
    this.pendingSwitchId = id || "";
    this.pendingSwitchAt = this.pendingSwitchId ? Date.now() : 0;
  }
  /**
   * 放弃一次迟迟没被确认的切换请求。
   *
   * 原生切换失败（busy 拦下、网络异常）时插件拿不到任何回调，pending 会一直挂着，
   * 表现为那个页签一直是半透明的「正在切换」。轮询发现请求已经过期就调它收掉。
   * 返回是否真的清掉了一个请求。
   */
  cancelSwitch() {
    if (!this.pendingSwitchId) {
      return false;
    }
    this.pendingSwitchId = "";
    this.pendingSwitchAt = 0;
    return true;
  }
  /**
   * 取走「本次运行中刚刚完成」的会话（用于可选完成提醒）。
   * 取一次就清空，避免同一件事被提示两遍。
   */
  takeCompleted() {
    const list = this.completed || [];
    this.completed = [];
    return list;
  }
  clearPending() {
    this.pendingSwitchId = "";
    this.pendingSwitchAt = 0;
  }
  markRead(id) {
    if (!id) {
      return false;
    }
    return this.unread.delete(id);
  }
  markAllRead() {
    const count = this.unread.size;
    this.unread.clear();
    return count;
  }
  isUnread(id) {
    return this.unread.has(id);
  }
  unreadCount() {
    return this.unread.size;
  }
  /** 未读记录需要按 id 顺序落盘，Map 直接序列化成对象。 */
  unreadSnapshot() {
    const result = {};
    for (const [id, at] of this.unread.entries()) {
      result[id] = at;
    }
    return result;
  }
  restoreUnread(raw) {
    this.unread = /* @__PURE__ */ new Map();
    if (!raw || typeof raw !== "object") {
      return;
    }
    for (const id of Object.keys(raw)) {
      const at = Number(raw[id]);
      if (id) {
        this.unread.set(id, Number.isFinite(at) ? at : 0);
      }
    }
  }
};

// src/state/storage.js
function sanitizeIds(list) {
  const result = [];
  const seen = /* @__PURE__ */ new Set();
  if (!Array.isArray(list)) {
    return result;
  }
  for (const item of list) {
    if (typeof item !== "string") {
      continue;
    }
    const id = item.trim();
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    result.push(id);
  }
  return result;
}
function sanitizeSettings(raw) {
  const settings = Object.assign({}, DEFAULT_SETTINGS);
  if (!raw || typeof raw !== "object") {
    return settings;
  }
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (typeof raw[key] === typeof DEFAULT_SETTINGS[key]) {
      settings[key] = raw[key];
    }
  }
  if (!COMPLETION_NOTIFY_MODES.includes(settings.completionNotify)) {
    settings.completionNotify = DEFAULT_SETTINGS.completionNotify;
  }
  if (raw.completionNotify === void 0 && typeof raw.completionToast === "boolean") {
    settings.completionNotify = raw.completionToast ? "system" : "off";
  }
  settings.completionToast = settings.completionNotify !== "off";
  settings.contentScanLimit = normalizeContentScanLimit(settings.contentScanLimit);
  settings.searchScope = normalizeSearchScope(settings.searchScope);
  settings.hotkeyScope = normalizeHotkeyScope(settings.hotkeyScope);
  const usedBindings = /* @__PURE__ */ new Set();
  for (const definition of HOTKEY_DEFINITIONS) {
    let value = normalizeHotkey(settings[definition.setting]) || definition.defaultBinding;
    if (usedBindings.has(value)) {
      value = definition.defaultBinding;
    }
    if (usedBindings.has(value)) {
      value = "";
    }
    settings[definition.setting] = value;
    if (value) {
      usedBindings.add(value);
    }
  }
  return settings;
}
function parseState(raw) {
  const empty = {
    schemaVersion: SCHEMA_VERSION,
    settings: Object.assign({}, DEFAULT_SETTINGS),
    pins: [],
    openTabs: [],
    activeTabId: "",
    initialized: false,
    unread: {},
    compatNotices: {}
  };
  if (!raw || typeof raw !== "object") {
    return empty;
  }
  const isV1 = raw.schemaVersion === void 0;
  const state = {
    schemaVersion: SCHEMA_VERSION,
    settings: sanitizeSettings(raw.settings),
    pins: sanitizeIds(raw.pins),
    openTabs: sanitizeIds(raw.openTabs),
    // 上次退出时停在哪个页签。重启后用它决定先恢复到哪一个，
    // 没有这个字段（老版本写的盘）就退回 openTabs[0]。
    activeTabId: typeof raw.activeTabId === "string" ? raw.activeTabId.trim() : "",
    // v1 里 initialized 从来没被写进磁盘，靠「openTabs 存在」推断。
    initialized: typeof raw.initialized === "boolean" ? raw.initialized : Array.isArray(raw.openTabs) ? true : false,
    unread: {},
    // 0.5.0：兼容性提示按思源版本去重（版本号 -> true）；旧数据没有该字段。
    compatNotices: {}
  };
  if (raw.compatNotices && typeof raw.compatNotices === "object" && !Array.isArray(raw.compatNotices)) {
    for (const version of Object.keys(raw.compatNotices)) {
      const key = String(version).trim();
      if (key) {
        state.compatNotices[key] = !!raw.compatNotices[version];
      }
    }
  }
  if (!isV1 && raw.unread && typeof raw.unread === "object") {
    for (const id of Object.keys(raw.unread)) {
      const key = String(id).trim();
      if (!key) {
        continue;
      }
      const at = Number(raw.unread[id]);
      state.unread[key] = Number.isFinite(at) ? at : 0;
    }
  }
  return state;
}
function createStorage(plugin) {
  return {
    async load() {
      const data = await plugin.loadData(STORAGE_NAME);
      return parseState(data);
    },
    /**
     * 把当前状态写成 v2 结构。
     * 老字段（settings / pins / openTabs / initialized）原样保留，
     * 这样即使降级回 0.2.2 也不会丢掉页签顺序与设置。
     */
    async save(snapshot) {
      const payload = {
        schemaVersion: SCHEMA_VERSION,
        settings: snapshot.settings,
        pins: snapshot.pins,
        openTabs: snapshot.openTabs,
        activeTabId: snapshot.activeTabId || "",
        initialized: !!snapshot.initialized,
        unread: snapshot.unread || {},
        compatNotices: snapshot.compatNotices || {}
      };
      return plugin.saveData(STORAGE_NAME, payload);
    }
  };
}

// src/state/restore.js
function pickRestoreTarget(options) {
  const opts = options || {};
  const available = new Set(Array.isArray(opts.available) ? opts.available : []);
  const tabs = (Array.isArray(opts.openTabs) ? opts.openTabs : []).map((id) => String(id || "")).filter((id) => id && available.has(id));
  if (tabs.length === 0) {
    return "";
  }
  const currentId = String(opts.currentId || "");
  const remembered = String(opts.activeTabId || "");
  if (currentId && available.has(currentId)) {
    return "";
  }
  return remembered && tabs.includes(remembered) ? remembered : tabs[0];
}
function shouldRestore(options) {
  const opts = options || {};
  if (opts.done || opts.busy || opts.pending) {
    return false;
  }
  if (!opts.hasInstance) {
    return false;
  }
  if (!Array.isArray(opts.openTabs) || opts.openTabs.length === 0) {
    return false;
  }
  if (!Array.isArray(opts.available) || opts.available.length === 0) {
    return false;
  }
  return pickRestoreTarget(opts) !== "";
}
var RESTORE_MAX_ATTEMPTS = 3;
function createRestoreState() {
  return { done: false, busy: false, attempts: 0 };
}
function restoreStateOf(plugin) {
  if (!plugin.restoreState) {
    plugin.restoreState = createRestoreState();
  }
  return plugin.restoreState;
}

// src/ui/tab-bar.js
var TabBar = class {
  constructor(context) {
    this.ctx = context;
    this.plugin = context.plugin;
    this.store = context.store;
    this.panel = context.panel;
    this.el = null;
    this.scroller = null;
    this.notice = null;
    this.toggleLabel = null;
    this.toggleBadge = null;
    this.panelId = "";
    this.destroyed = false;
    this.nodes = /* @__PURE__ */ new Map();
    this.renderedKey = "";
    this.renderedIds = [];
    this.lastScrolledActive = "";
    this.refreshing = false;
    this.pendingRefresh = false;
    this.refreshPromise = null;
    this.timer = 0;
    this.failStreak = 0;
    this.dragId = "";
    this.suppressClick = false;
    this.focusIndex = -1;
    this.resizeObserver = null;
    this.resizeTimer = 0;
    this.onClick = this.onClick.bind(this);
    this.onContextMenu = this.onContextMenu.bind(this);
    this.onWheel = this.onWheel.bind(this);
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onScroll = this.onScroll.bind(this);
    this.onDragStart = this.onDragStart.bind(this);
    this.onDragOver = this.onDragOver.bind(this);
    this.onDrop = this.onDrop.bind(this);
    this.onDragEnd = this.onDragEnd.bind(this);
    this.onDocumentClick = this.onDocumentClick.bind(this);
    this.onVisibilityChange = this.onVisibilityChange.bind(this);
  }
  get L() {
    return this.plugin.L;
  }
  get settings() {
    return this.plugin.settings;
  }
  /** 页面可见、面板也在屏幕上：用户此刻看得到标签栏。 */
  isForeground() {
    return typeof document !== "undefined" && document.visibilityState === "visible" && !!this.panel && this.panel.isConnected && this.panel.clientWidth > 0;
  }
  /**
   * 是否还有「已经观察到运行中」的会话。
   * 后台只为它们保底轮询；没有就不排下一次，等页面重新可见时再恢复。
   */
  hasRunningSessions() {
    const sessions = this.store && Array.isArray(this.store.sessions) ? this.store.sessions : [];
    return sessions.some((session) => !!(session && session.agentRunning));
  }
  /* ---------- 生命周期 ---------- */
  mounted() {
    return !!(this.el && this.el.isConnected && this.panel && this.panel.isConnected && this.el.parentElement === this.panel);
  }
  mount() {
    if (this.destroyed || !this.panel || !this.panel.isConnected) {
      return false;
    }
    const header = this.panel.querySelector(HEADER_SELECTOR);
    if (!header) {
      this.ctx.warn("mount-header", "面板里找不到顶栏 " + HEADER_SELECTOR + "，无法插入标签栏");
      return false;
    }
    this.ctx.clearWarn("mount-header");
    if (!this.el) {
      this.createElement();
    }
    if (this.el.previousElementSibling !== header) {
      header.after(this.el);
    }
    this.updateActions();
    this.render(true);
    void this.refresh();
    this.schedule();
    return true;
  }
  createElement() {
    const el = document.createElement("div");
    el.className = "agent-tabs";
    el.setAttribute("data-agent-tabs", "1");
    el.innerHTML = '<div class="agent-tabs__toggle" data-action="toggle" role="button" tabindex="-1" aria-haspopup="menu"><svg class="agent-tabs__toggle-icon agent-tabs__toggle-menu"><use xlink:href="#iconMenu"></use></svg><span class="agent-tabs__toggle-label"></span><span class="agent-tabs__toggle-badge" hidden></span><svg class="agent-tabs__toggle-icon agent-tabs__toggle-arrow"><use xlink:href="#iconDown"></use></svg></div><div class="agent-tabs__scroll" role="tablist" aria-orientation="horizontal"></div><div class="agent-tabs__notice" data-role="join-notice" hidden></div><div class="agent-tabs__actions"><button class="agent-tabs__btn" type="button" data-action="new"></button><button class="agent-tabs__btn" type="button" data-action="picker"></button><button class="agent-tabs__btn" type="button" data-action="more" aria-haspopup="menu"></button></div>';
    this.el = el;
    this.scroller = el.querySelector(".agent-tabs__scroll");
    this.notice = el.querySelector('[data-role="join-notice"]');
    this.toggleLabel = el.querySelector(".agent-tabs__toggle-label");
    this.toggleBadge = el.querySelector(".agent-tabs__toggle-badge");
    this.ensurePanelId();
    el.addEventListener("click", this.onClick);
    el.addEventListener("contextmenu", this.onContextMenu);
    el.addEventListener("wheel", this.onWheel, { passive: false });
    el.addEventListener("dragstart", this.onDragStart);
    el.addEventListener("dragover", this.onDragOver);
    el.addEventListener("drop", this.onDrop);
    el.addEventListener("dragend", this.onDragEnd);
    this.scroller.addEventListener("scroll", this.onScroll, { passive: true });
    this.scroller.addEventListener("keydown", this.onKeyDown);
    document.addEventListener("click", this.onDocumentClick, true);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    if (typeof ResizeObserver === "function") {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.destroyed || !this.el) {
          return;
        }
        window.clearTimeout(this.resizeTimer);
        this.resizeTimer = window.setTimeout(() => {
          if (!this.destroyed) {
            this.render(false);
          }
        }, 150);
      });
      this.resizeObserver.observe(this.panel);
    }
  }
  destroy() {
    this.destroyed = true;
    this.stopPolling();
    this.ctx.coordinator.invalidate();
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    window.clearTimeout(this.resizeTimer);
    if (this.scroller) {
      this.scroller.removeEventListener("scroll", this.onScroll);
      this.scroller.removeEventListener("keydown", this.onKeyDown);
    }
    if (this.el) {
      this.el.removeEventListener("click", this.onClick);
      this.el.removeEventListener("contextmenu", this.onContextMenu);
      this.el.removeEventListener("wheel", this.onWheel);
      this.el.removeEventListener("dragstart", this.onDragStart);
      this.el.removeEventListener("dragover", this.onDragOver);
      this.el.removeEventListener("drop", this.onDrop);
      this.el.removeEventListener("dragend", this.onDragEnd);
      this.el.remove();
    }
    document.removeEventListener("click", this.onDocumentClick, true);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.el = null;
    this.scroller = null;
    this.nodes.clear();
    this.renderedIds = [];
  }
  /* ---------- 调度 ---------- */
  /**
   * 自调度定时器：间隔从「本轮结束」算起，而不是固定节拍。
   * 用 setInterval 的话，一轮刷新慢于间隔时会出现请求叠罗汉。
   */
  schedule(delay) {
    if (this.destroyed) {
      return;
    }
    this.stopPolling();
    const wait = typeof delay === "number" ? delay : this.pollMillis();
    if (wait === null) {
      return;
    }
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      void this.tick();
    }, wait);
  }
  pollMillis() {
    const base = clamp(Number(this.settings.pollInterval) || 15, 5, 60) * 1e3;
    if (!this.isForeground()) {
      if (!this.hasRunningSessions()) {
        return null;
      }
      const floor = Math.max(base, BACKGROUND_POLL_INTERVAL * 1e3);
      if (!this.failStreak) {
        return floor;
      }
      const steps2 = BACKGROUND_BACKOFF_STEPS;
      const step2 = steps2[Math.min(this.failStreak, steps2.length) - 1] * 1e3;
      return Math.max(floor, step2);
    }
    if (!this.failStreak) {
      return base;
    }
    const steps = POLL_BACKOFF_STEPS;
    const step = steps[Math.min(this.failStreak, steps.length) - 1] * 1e3;
    return Math.max(base, step);
  }
  stopPolling() {
    if (this.timer) {
      window.clearTimeout(this.timer);
      this.timer = 0;
    }
  }
  async tick() {
    if (this.destroyed) {
      return;
    }
    if (this.isForeground() || this.hasRunningSessions()) {
      await this.refresh();
    }
    if (this.destroyed) {
      return;
    }
    this.schedule();
  }
  onVisibilityChange() {
    if (this.destroyed) {
      return;
    }
    if (document.visibilityState === "visible") {
      this.schedule(0);
      return;
    }
    this.schedule();
  }
  /* ---------- 数据 ---------- */
  /**
   * 同步一轮会话列表，返回本轮结果 {status, code, total, complete, at}。
   *
   * 调度包装与实际那一轮分开，原因见 0.3.1 的问题：refresh() 在已有刷新时
   * 只设 pendingRefresh 就返回，调用方以为刷新完了（查找器的「重新加载」
   * 就是这样提前结束等待的）。现在并发调用共享同一个 refreshPromise，
   * 并且要等补刷也跑完才 resolve。
   */
  async refresh() {
    if (this.destroyed) {
      return { status: "aborted", code: 0, total: 0, complete: false, at: Date.now() };
    }
    if (this.refreshPromise) {
      this.pendingRefresh = true;
      return this.refreshPromise;
    }
    const promise = (async () => {
      let result = null;
      for (; ; ) {
        this.pendingRefresh = false;
        result = await this.runRefresh();
        if (this.destroyed || !this.pendingRefresh) {
          break;
        }
      }
      return result;
    })();
    this.refreshPromise = promise;
    try {
      return await promise;
    } finally {
      if (this.refreshPromise === promise) {
        this.refreshPromise = null;
      }
    }
  }
  /** 真正跑一轮。只由 refresh() 调用，返回本轮结果。 */
  async runRefresh() {
    const at = Date.now();
    if (this.destroyed) {
      return { status: "aborted", code: 0, total: 0, complete: false, at };
    }
    this.refreshing = true;
    try {
      const result = await this.ctx.repository.fetchAll();
      if (this.destroyed) {
        return { status: "aborted", code: 0, total: 0, complete: false, at };
      }
      let status = "complete";
      if (!result.complete) {
        status = result.sessions.length === 0 && result.code !== 0 ? "error" : "partial";
      }
      const stamp = Date.now();
      this.store.lastFetch = {
        code: result.code,
        total: result.total,
        pages: result.pages,
        complete: result.complete,
        hasTotal: !!result.hasTotal,
        status,
        at: stamp
      };
      this.failStreak = status === "complete" ? 0 : this.failStreak + 1;
      this.store.failStreak = this.failStreak;
      if (status === "complete") {
        this.store.lastCompleteAt = stamp;
      }
      this.reportWarnings(result, status);
      if (!(status === "error" && result.sessions.length === 0)) {
        const normalized = this.ctx.repository.normalize(result.sessions);
        const removed = this.store.merge(normalized, status === "complete");
        if (removed.length > 0) {
          this.plugin.dropSessions(removed);
        }
        this.plugin.markInitialized();
        this.resolveActive();
        this.render(false);
        this.ctx.onSynced();
        this.maybeRestore();
      }
      return {
        status,
        code: result.code,
        total: result.total,
        complete: !!result.complete,
        at: stamp
      };
    } finally {
      this.refreshing = false;
    }
  }
  reportWarnings(result, status) {
    if (result.code !== 0) {
      this.ctx.warn(
        "fetch-code",
        "lsSessions 返回异常，code =",
        result.code,
        "msg =",
        result.msg || "",
        "；已拿到的",
        result.sessions.length,
        "条仍会合并进标签栏"
      );
    } else {
      this.ctx.clearWarn("fetch-code");
    }
    if (status === "partial") {
      this.ctx.warn(
        "fetch-partial",
        "会话列表只拉到",
        result.sessions.length,
        "/",
        result.total,
        "条（",
        result.pages,
        "页），页签可能不完整"
      );
    } else if (status === "complete") {
      this.ctx.clearWarn("fetch-partial");
    }
  }
  /**
   * 当前会话推断，按可靠性从高到低：
   * 1. 面板实例的 sessionId，但必须真实存在于会话列表里
   * 2. 已打开的原生浮层里的勾选项
   * 3. 插件记下的最近一次确认值
   * 4. 用户点过、原生还没确认的请求值
   * 5. 标题全等匹配
   */
  detectActiveId() {
    const store = this.store;
    const instanceId = this.ctx.adapter.instanceSessionId();
    if (instanceId && store.has(instanceId)) {
      this.ctx.clearWarn("instance-unsaved");
      return instanceId;
    }
    if (instanceId) {
      this.ctx.warn(
        "instance-unsaved",
        "面板实例的 sessionId 不在会话列表里（未保存的新会话？），暂时改用兜底判断：",
        instanceId
      );
    } else {
      this.ctx.clearWarn("instance-unsaved");
    }
    const popupId = this.ctx.adapter.readPopupActiveId();
    if (popupId && store.has(popupId)) {
      return popupId;
    }
    if (store.lastKnownSessionId && store.has(store.lastKnownSessionId)) {
      return store.lastKnownSessionId;
    }
    if (store.pendingSwitchId && store.has(store.pendingSwitchId)) {
      return store.pendingSwitchId;
    }
    const title = this.ctx.adapter.panelTitle();
    if (!title) {
      this.ctx.warn("active-title", "面板标题读不到文本，无法兜底判断当前会话");
      return "";
    }
    this.ctx.clearWarn("active-title");
    const matches = this.store.sessions.filter((session) => session.title === title);
    if (matches.length === 1) {
      return matches[0].id;
    }
    if (matches.length > 1) {
      this.ctx.warn("active-title-dup", "有 " + matches.length + " 个会话同名「" + title + "」，标题兜底无法判断");
    }
    return "";
  }
  resolveActive() {
    if (this.plugin && this.plugin.emptyResetting) {
      return false;
    }
    const next = this.detectActiveId();
    if (!next) {
      return false;
    }
    if (this.plugin && typeof this.plugin.isClosedTab === "function" && this.plugin.isClosedTab(next)) {
      this.store.lastKnownSessionId = "";
      if (typeof this.plugin.handleClosedActive === "function") {
        this.plugin.handleClosedActive(next);
      }
      return false;
    }
    this.store.lastKnownSessionId = next;
    const changed = this.store.activeId !== next;
    if (changed) {
      this.plugin.openTab(next);
    }
    this.store.commitActive(next);
    this.dropStaleSwitch(next);
    return changed;
  }
  /**
   * 重启后把页签对应的会话恢复出来。
   *
   * 为什么必须主动做：思源重启后面板 initSessions() 会新建一个空会话，
   * 原生不会回到上次的会话；而 detectActiveId() 认不出这个空会话（它不在会话列表里），
   * resolveActive() 因此直接返回，没人发切换，页签就一直空着等用户手点。
   *
   * 状态放在 plugin 上而不是这里，因为标签栏会随面板重建；
   * 「整个插件生命周期只恢复一次」必须跨重建成立，否则用户手动切走后又被拽回来。
   */
  maybeRestore() {
    if (this.destroyed) {
      return false;
    }
    if (this.plugin && this.plugin.emptyResetting) {
      return false;
    }
    const state = restoreStateOf(this.plugin);
    if (state.done || state.busy) {
      return false;
    }
    const openTabs = this.plugin.state.openTabs;
    const available = this.store.sessions.map((session) => session.id);
    const options = {
      openTabs,
      available,
      activeTabId: this.plugin.state.activeTabId,
      currentId: this.store.activeId,
      pending: !!this.store.pendingSwitchId,
      hasInstance: !!this.ctx.adapter.findInstance()
    };
    const target = pickRestoreTarget(options);
    if (!target || !shouldRestore(options)) {
      return false;
    }
    if (state.attempts >= RESTORE_MAX_ATTEMPTS) {
      state.done = true;
      this.ctx.warn("restore-giveup", "试了 " + RESTORE_MAX_ATTEMPTS + " 次都没能回到页签对应的会话，等用户手动切换");
      return false;
    }
    state.attempts += 1;
    state.busy = true;
    void this.ctx.switchTo(target).then((ok) => {
      state.busy = false;
      if (this.destroyed) {
        return;
      }
      if (ok) {
        state.done = true;
        state.attempts = 0;
        this.ctx.clearWarn("restore-giveup");
      }
    }).catch(() => {
      state.busy = false;
    });
    return true;
  }
  /**
   * 收掉迟迟没被确认的切换请求。
   *
   * 用户点了会话、插件记下 pending，然后原生那边失败了（busy 拦下、网络异常），
   * 插件收不到任何通知，页签就会一直挂着半透明的「正在切换」。
   * 这里用轮询兜底：已经过了一个轮询周期，而原生读到的当前会话还不是它，就认定失败。
   * 时长取 pollMillis()，因为轮询间隔本身是用户可配的（5～60 秒）。
   */
  dropStaleSwitch(currentId) {
    const store = this.store;
    const pending = store.pendingSwitchId;
    if (!pending || !store.pendingSwitchAt) {
      return false;
    }
    if (pending === currentId) {
      return false;
    }
    if (Date.now() - store.pendingSwitchAt < this.pollMillis()) {
      return false;
    }
    store.cancelSwitch();
    this.render(false);
    return true;
  }
  /* ---------- 页签集合 ---------- */
  /**
   * 固定状态以思源原生置顶为唯一事实来源（0.5.0 M5 裁决）。
   * 0.4.2 及更早版本的本地 pins 只是兼容镜像，不再单独决定固定显示。
   */
  isPinnedTab(session) {
    return !!(session && session.pinnedAt > 0);
  }
  /**
   * 为页签与对话区建立 aria-controls 关联。优先指向消息区；
   * 没有消息容器时退回到面板本身，并保证生成的 id 不冲突。
   */
  ensurePanelId() {
    if (this.panelId) {
      return this.panelId;
    }
    if (!this.panel) {
      return "";
    }
    const target = this.panel.querySelector(".agent-chat__messages") || this.panel;
    if (!target) {
      return "";
    }
    if (target.id) {
      this.panelId = target.id;
      return this.panelId;
    }
    let candidate = "agent-tabs-conversation";
    let suffix = 1;
    while (typeof document !== "undefined" && document.getElementById && document.getElementById(candidate)) {
      candidate = "agent-tabs-conversation-" + ++suffix;
    }
    target.setAttribute("id", candidate);
    this.panelId = candidate;
    return this.panelId;
  }
  computeTabs() {
    const byId = new Map(this.store.sessions.map((session) => [session.id, session]));
    const result = [];
    for (const id of this.plugin.state.openTabs) {
      const session = byId.get(id);
      if (session) {
        result.push(session);
      }
    }
    return result;
  }
  get compact() {
    const width = this.panel.clientWidth || 0;
    return width > 0 && width < COMPACT_WIDTH;
  }
  /* ---------- 渲染 ---------- */
  updateActions() {
    if (!this.el) {
      return;
    }
    const L = this.L;
    const set = (action, label, icon) => {
      const btn = this.el.querySelector('[data-action="' + action + '"]');
      if (!btn) {
        return;
      }
      btn.setAttribute("aria-label", label);
      btn.title = label;
      btn.innerHTML = '<svg><use xlink:href="#' + icon + '"></use></svg>';
    };
    const newLabel = typeof this.plugin.withShortcut === "function" ? this.plugin.withShortcut(L.newSession, "hotkeyNewSession") : L.newSession;
    set("new", newLabel, "iconAdd");
    set("picker", L.picker, "iconSearch");
    set("more", L.more, "iconMore");
    const toggle = this.el.querySelector('[data-action="toggle"]');
    if (toggle) {
      toggle.setAttribute("aria-label", L.switchTabs || L.more);
      toggle.setAttribute("title", L.switchTabs || L.more);
    }
    const scroll = this.el.querySelector(".agent-tabs__scroll");
    if (scroll) {
      scroll.setAttribute("aria-label", L.switchTabs || L.more);
    }
  }
  /**
   * 主渲染。
   * force 为 true 时无视指纹整体重建；否则按 id 做 keyed 更新。
   */
  render(force) {
    if (!this.el || !this.scroller) {
      return;
    }
    const L = this.L;
    const compact = this.compact;
    const maxWidth = clamp(Number(this.settings.maxTabWidth) || 168, 96, 260);
    const tabs = this.computeTabs();
    const focusSnapshot = captureFocus(this.scroller);
    this.ensurePanelId();
    this.el.classList.toggle("agent-tabs--compact", compact);
    this.updateToggleLabel(tabs);
    this.updateUnreadBadge();
    this.updateJoinNotice(tabs);
    const current = this.store.activeId ? this.store.sessions.find((session) => session.id === this.store.activeId) : null;
    const hotkeyKey = this.settings.hotkeys ? "H:" + (this.settings.hotkeyCloseCurrent || "") + ":" + (this.settings.hotkeyPinCurrent || "") : "H:off";
    const key = tabs.map((session) => [
      session.id,
      session.title,
      session.agentRunning ? 1 : 0,
      this.isPinnedTab(session) ? 1 : 0,
      this.store.activeId === session.id ? 1 : 0,
      this.store.isUnread(session.id) ? 1 : 0,
      this.store.pendingSwitchId === session.id ? 1 : 0
    ].join("")).join("") + "@" + compact + "@" + maxWidth + "@" + (this.store.activeId || "") + "@" + (current ? current.title : "") + "@" + hotkeyKey;
    if (!force && key === this.renderedKey) {
      return;
    }
    this.renderedKey = key;
    const scrollLeft = this.scroller.scrollLeft || 0;
    if (tabs.length === 0) {
      this.nodes.clear();
      this.renderedIds = [];
      this.scroller.innerHTML = '<div class="agent-tabs__empty" role="status">' + escapeHtml(L.noOpenTabs) + "</div>";
      this.updateScrollState();
      return;
    }
    const nextNodes = /* @__PURE__ */ new Map();
    const children = [];
    for (let index = 0; index < tabs.length; index++) {
      const session = tabs[index];
      const signature = this.itemSignature(session, maxWidth);
      const existing = this.nodes.get(session.id);
      let node;
      if (existing && existing.getAttribute("data-signature") === signature) {
        node = existing;
      } else {
        node = this.buildItem(session, maxWidth, index === this.focusIndex);
        if (!node) {
          continue;
        }
        if (existing && existing.parentElement) {
          existing.replaceWith(node);
        }
      }
      node.setAttribute("data-signature", signature);
      nextNodes.set(session.id, node);
      children.push(node);
    }
    this.nodes = nextNodes;
    this.renderedIds = tabs.map((session) => session.id);
    const empty = this.scroller.querySelector(".agent-tabs__empty");
    if (empty) {
      empty.remove();
    }
    for (let index = 0; index < children.length; index++) {
      const node = children[index];
      const current2 = this.scroller.children[index];
      if (current2 !== node) {
        this.scroller.insertBefore(node, current2 || null);
      }
    }
    while (this.scroller.children.length > children.length) {
      const last = this.scroller.lastElementChild;
      if (!last) {
        break;
      }
      this.scroller.removeChild(last);
    }
    this.scroller.scrollLeft = scrollLeft;
    this.updateScrollState();
    this.ensureRovingTabIndex();
    if (this.store.activeId && this.store.activeId !== this.lastScrolledActive) {
      this.lastScrolledActive = this.store.activeId;
      const activeEl = this.nodes.get(this.store.activeId);
      if (activeEl && typeof activeEl.scrollIntoView === "function") {
        activeEl.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }
    restoreFocus(this.scroller, focusSnapshot);
  }
  itemSignature(session, maxWidth) {
    const shortcutKey = this.settings.hotkeys ? (this.settings.hotkeyCloseCurrent || "") + ":" + (this.settings.hotkeyPinCurrent || "") : "off";
    return [
      session.title,
      session.agentRunning ? 1 : 0,
      this.isPinnedTab(session) ? 1 : 0,
      this.store.activeId === session.id ? 1 : 0,
      this.store.isUnread(session.id) ? 1 : 0,
      this.store.pendingSwitchId === session.id ? 1 : 0,
      maxWidth,
      this.compact ? 1 : 0,
      shortcutKey
    ].join("|");
  }
  /** 当前会话不在标签栏时显示占位提示与「加入标签栏」入口（M3）。 */
  updateJoinNotice(tabs) {
    if (!this.notice) {
      return;
    }
    const L = this.L;
    const currentId = this.store.activeId;
    const inTabs = !!currentId && tabs.some((session) => session.id === currentId);
    const current = currentId ? this.store.sessions.find((session) => session.id === currentId) : null;
    if (!current || inTabs) {
      this.notice.hidden = true;
      this.notice.innerHTML = "";
      return;
    }
    this.notice.hidden = false;
    this.notice.innerHTML = '<span class="agent-tabs__notice-text">' + escapeHtml(L.currentNotInTabs) + '</span><button class="agent-tabs__notice-btn" type="button" data-action="join">' + escapeHtml(L.joinCurrentMenu) + "</button>";
  }
  buildItem(session, maxWidth, focusable) {
    const L = this.L;
    const active = session.id === this.store.activeId;
    const running = session.agentRunning;
    const unread = this.store.isUnread(session.id);
    const pending = this.store.pendingSwitchId === session.id;
    const pinned = this.isPinnedTab(session);
    const title = session.title || L.untitled;
    let dotClass = "agent-tabs__dot";
    if (running) {
      dotClass += " agent-tabs__dot--running";
    } else if (unread) {
      dotClass += " agent-tabs__dot--done";
    }
    const shortcut = (setting) => typeof this.plugin.shortcutFor === "function" ? this.plugin.shortcutFor(setting) : "";
    const closeShortcut = shortcut("hotkeyCloseCurrent");
    const pinShortcut = shortcut("hotkeyPinCurrent");
    const tipParts = [title];
    if (pinShortcut) {
      tipParts.push(L.pin + "：" + pinShortcut);
    }
    if (closeShortcut) {
      tipParts.push(L.close + "：" + closeShortcut);
    }
    const tip = tipParts.join(" · ");
    const node = document.createElement("div");
    node.className = "agent-tabs__item" + (active ? " agent-tabs__item--active" : "") + (pinned ? " agent-tabs__item--pinned" : "") + (pending ? " agent-tabs__item--pending" : "");
    node.setAttribute("role", "tab");
    node.setAttribute("data-id", session.id);
    node.setAttribute("draggable", "true");
    node.setAttribute("aria-selected", active ? "true" : "false");
    node.setAttribute("aria-controls", this.ensurePanelId());
    node.setAttribute("tabindex", focusable ? "0" : "-1");
    node.setAttribute("title", tip);
    node.style.maxWidth = maxWidth + "px";
    const statusParts = [];
    if (running) {
      statusParts.push(L.tabRunning);
    }
    if (unread && !running) {
      statusParts.push(L.tabDone);
    }
    if (pinned) {
      statusParts.push(L.tabPinned);
    }
    const aria = statusParts.length ? title + "，" + statusParts.join("，") : title;
    node.setAttribute("aria-label", aria);
    node.innerHTML = '<span class="' + dotClass + '"></span>' + (pinned ? '<svg class="agent-tabs__pin" aria-hidden="true"><use xlink:href="#iconPin"></use></svg>' : "") + '<span class="agent-tabs__label">' + escapeHtml(title) + '</span><button class="agent-tabs__close" type="button" tabindex="-1" aria-label="' + escapeHtml(title + " · " + L.close + (closeShortcut ? "（" + closeShortcut + "）" : "")) + '" title="' + escapeHtml(L.close + (closeShortcut ? "（" + closeShortcut + "）" : "")) + '"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>';
    return node;
  }
  updateToggleLabel(tabs) {
    if (!this.toggleLabel) {
      return;
    }
    const L = this.L;
    const active = tabs.find((session) => session.id === this.store.activeId);
    const text = active ? active.title || L.untitled : tabs.length > 0 ? tabs[0].title || L.untitled : L.noOpenTabs;
    this.toggleLabel.textContent = text;
    this.toggleLabel.setAttribute("title", text);
    const toggle = this.el && this.el.querySelector('[data-action="toggle"]');
    if (toggle) {
      toggle.setAttribute("title", text + " · " + (L.switchTabs || L.more));
    }
  }
  updateUnreadBadge() {
    if (!this.toggleBadge) {
      return;
    }
    const count = this.store.unreadCount();
    if (count > 0) {
      this.toggleBadge.hidden = false;
      this.toggleBadge.textContent = String(count > 99 ? "99+" : count);
      this.toggleBadge.setAttribute(
        "aria-label",
        this.L.unreadCount.replace("${count}", String(count))
      );
      return;
    }
    this.toggleBadge.hidden = true;
    this.toggleBadge.textContent = "";
    this.toggleBadge.removeAttribute("aria-label");
  }
  updateScrollState() {
    if (!this.scroller) {
      return;
    }
    const max = this.scroller.scrollWidth - this.scroller.clientWidth;
    this.scroller.classList.toggle("agent-tabs__scroll--left", this.scroller.scrollLeft > 1);
    this.scroller.classList.toggle(
      "agent-tabs__scroll--right",
      max > 1 && this.scroller.scrollLeft < max - 1
    );
  }
  onScroll() {
    this.updateScrollState();
  }
  /* ---------- roving tabindex ---------- */
  ensureRovingTabIndex() {
    if (this.renderedIds.length === 0) {
      this.focusIndex = -1;
      return;
    }
    if (this.focusIndex < 0 || this.focusIndex >= this.renderedIds.length) {
      const activeIndex = this.renderedIds.indexOf(this.store.activeId);
      this.focusIndex = activeIndex >= 0 ? activeIndex : 0;
    }
    this.renderedIds.forEach((id, index) => {
      const node = this.nodes.get(id);
      if (node) {
        node.setAttribute("tabindex", index === this.focusIndex ? "0" : "-1");
      }
    });
  }
  focusTabAt(index) {
    const count = this.renderedIds.length;
    if (count === 0) {
      return;
    }
    const next = (index % count + count) % count;
    this.focusIndex = next;
    const node = this.nodes.get(this.renderedIds[next]);
    if (!node) {
      return;
    }
    this.ensureRovingTabIndex();
    node.focus();
    if (typeof node.scrollIntoView === "function") {
      node.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }
  /* ---------- 事件 ---------- */
  onClick(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) {
      return;
    }
    if (this.suppressClick) {
      this.suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const actionEl = target.closest("[data-action]");
    if (actionEl && this.el.contains(actionEl)) {
      event.preventDefault();
      event.stopPropagation();
      const action = actionEl.getAttribute("data-action");
      if (action === "new") {
        this.ctx.createSession();
      } else if (action === "more") {
        this.ctx.openMoreMenu(actionEl, this.store.activeId);
      } else if (action === "picker") {
        this.ctx.openPicker();
      } else if (action === "join") {
        this.plugin.joinCurrentTab();
        this.render(false);
      } else if (action === "toggle") {
        this.ctx.openCompactMenu(actionEl);
      }
      return;
    }
    const closeEl = target.closest(".agent-tabs__close");
    const itemEl = target.closest(".agent-tabs__item");
    if (closeEl && itemEl) {
      event.preventDefault();
      event.stopPropagation();
      const closeId = itemEl.getAttribute("data-id");
      if (typeof this.plugin.closeTabById === "function") {
        this.plugin.closeTabById(closeId);
      } else {
        this.plugin.closeTab(closeId);
        this.store.markRead(closeId);
        this.plugin.queueSave(true);
      }
      this.render(false);
      return;
    }
    if (itemEl) {
      event.preventDefault();
      event.stopPropagation();
      const id = itemEl.getAttribute("data-id");
      this.focusIndex = this.renderedIds.indexOf(id);
      if (id) {
        void this.ctx.switchTo(id);
      }
    }
  }
  onContextMenu(event) {
    const target = event.target instanceof Element ? event.target.closest(".agent-tabs__item") : null;
    if (!target) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.ctx.openTabMenu(target.getAttribute("data-id"), event);
  }
  /**
   * 键盘操作：
   * ←/→ 移动焦点，Home/End 首尾，Enter/Space 切换，Shift+F10 打开菜单，Delete 关闭。
   */
  onKeyDown(event) {
    const item = event.target instanceof Element ? event.target.closest(".agent-tabs__item") : null;
    if (!item || this.destroyed) {
      return;
    }
    const index = this.renderedIds.indexOf(item.getAttribute("data-id"));
    if (index < 0) {
      return;
    }
    const id = item.getAttribute("data-id");
    let handled = true;
    switch (event.key) {
      case "ArrowLeft":
        this.focusTabAt(index - 1);
        break;
      case "ArrowRight":
        this.focusTabAt(index + 1);
        break;
      case "Home":
        this.focusTabAt(0);
        break;
      case "End":
        this.focusTabAt(this.renderedIds.length - 1);
        break;
      case "Enter":
      case " ":
      case "Spacebar":
        this.focusIndex = index;
        void this.ctx.switchTo(id);
        break;
      case "F10":
        if (!event.shiftKey) {
          handled = false;
          break;
        }
        this.ctx.openTabMenu(id, event);
        break;
      case "Delete":
        if (typeof this.plugin.closeTabById === "function") {
          this.plugin.closeTabById(id);
        } else {
          this.plugin.closeTab(id);
          this.store.markRead(id);
          this.plugin.queueSave(true);
        }
        this.render(false);
        break;
      default:
        handled = false;
    }
    if (handled) {
      event.preventDefault();
      event.stopPropagation();
    }
  }
  /**
   * 竖向滚轮转横向滚动，但只在「还能往那个方向滚」时才拦。
   * 滚到头之后必须把事件交还给页面，否则标签栏成了滚动黑洞。
   */
  onWheel(event) {
    const scroller = this.scroller;
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth + 1) {
      return;
    }
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) {
      return;
    }
    const max = scroller.scrollWidth - scroller.clientWidth;
    if (event.deltaY > 0 && scroller.scrollLeft >= max - 1) {
      return;
    }
    if (event.deltaY < 0 && scroller.scrollLeft <= 1) {
      return;
    }
    event.preventDefault();
    scroller.scrollLeft += event.deltaY;
  }
  onDragStart(event) {
    const target = event.target instanceof Element ? event.target.closest(".agent-tabs__item") : null;
    if (!target) {
      return;
    }
    this.dragId = target.getAttribute("data-id") || "";
    this.suppressClick = true;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      try {
        event.dataTransfer.setData("text/plain", this.dragId);
      } catch (error) {
      }
    }
    target.classList.add("agent-tabs__item--dragging");
  }
  onDragOver(event) {
    const target = event.target instanceof Element ? event.target.closest(".agent-tabs__item") : null;
    if (!target || !this.dragId) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "move";
    }
    this.clearDropHints();
    target.classList.add("agent-tabs__item--drop");
  }
  onDrop(event) {
    const target = event.target instanceof Element ? event.target.closest(".agent-tabs__item") : null;
    const dragId = this.dragId;
    this.dragId = "";
    this.clearDropHints();
    if (!target || !dragId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const targetId = target.getAttribute("data-id");
    if (!targetId || targetId === dragId) {
      return;
    }
    const rect = target.getBoundingClientRect();
    const before = event.clientX < rect.left + rect.width / 2;
    this.plugin.reorderTabs(dragId, targetId, before);
    this.plugin.queueSave(true);
    this.render(false);
  }
  onDragEnd() {
    this.dragId = "";
    this.clearDropHints();
    window.setTimeout(() => {
      this.suppressClick = false;
    }, 150);
  }
  clearDropHints() {
    if (!this.el) {
      return;
    }
    this.el.querySelectorAll(".agent-tabs__item--dragging, .agent-tabs__item--drop").forEach((el) => {
      el.classList.remove("agent-tabs__item--dragging", "agent-tabs__item--drop");
    });
  }
  /**
   * 用户从原生会话浮层里点开某个会话，是明确的「打开」动作。
   * 程序化切换（coordinator）不在此列，那个分支自己会处理。
   */
  onDocumentClick(event) {
    if (this.destroyed || this.ctx.coordinator.busy) {
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (!target) {
      return;
    }
    const popup = target.closest(".agent-session-popup");
    if (!popup) {
      return;
    }
    if (target.closest(".b3-list-item__action") || target.closest(".agent-session-more")) {
      return;
    }
    const item = target.closest(".b3-list-item[data-id]");
    if (!item || !popup.contains(item)) {
      return;
    }
    const id = item.getAttribute("data-id");
    if (!id) {
      return;
    }
    this.plugin.markRestored();
    this.store.requestSwitch(id);
    this.plugin.openTab(id, true);
    this.store.markRead(id);
    this.plugin.queueSave(true);
    this.render(false);
    window.setTimeout(() => {
      if (this.destroyed) {
        return;
      }
      void this.refresh();
    }, 200);
  }
  /* ---------- 查找器用到的辅助 ---------- */
  visibleSessionIds() {
    return this.computeTabs().map((session) => session.id);
  }
  async flashSession(id) {
    const node = this.nodes.get(id);
    if (!node) {
      return;
    }
    node.classList.add("agent-tabs__item--pending");
    await sleep(600);
    if (node.isConnected && this.store.pendingSwitchId !== id) {
      node.classList.remove("agent-tabs__item--pending");
    }
  }
};

// src/ui/session-picker.js
var import_siyuan = require("siyuan");

// src/ui/picker-view.js
function pickerDialogWidth() {
  return "min(720px, calc(100vw - 32px))";
}
function formatTime(value) {
  const at = Number(value);
  if (!Number.isFinite(at) || at <= 0) {
    return "";
  }
  const date = new Date(at);
  const pad = (num) => num < 10 ? "0" + num : String(num);
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
}
function matchSnippetHtml(match, L) {
  if (!match || !match.snippet) {
    return "";
  }
  const snippet = match.snippet;
  const roleLabel = snippet.role === "assistant" ? L.contentRoleAssistant : L.contentRoleUser;
  const head = snippet.ellipsisStart ? "…" : "";
  const tail = snippet.ellipsisEnd ? "…" : "";
  return '<span class="agent-tabs-picker__snippet"><b>' + escapeHtml(roleLabel) + "</b><span>" + head + escapeHtml(snippet.prefix) + "<mark>" + escapeHtml(snippet.hit) + "</mark>" + escapeHtml(snippet.suffix) + tail + "</span></span>";
}
function pickerItemHtml(options) {
  const session = options.session;
  const L = options.L;
  const title = session.title || L.untitled;
  const marks = [];
  if (options.running) {
    marks.push(L.tabRunning);
  }
  if (options.unread && !options.running) {
    marks.push(L.tabDone);
  }
  if (options.pinned) {
    marks.push(L.tabPinned);
  }
  const meta = [];
  if (marks.length > 0) {
    meta.push('<span class="agent-tabs-picker__marks">' + escapeHtml(marks.join(" · ")) + "</span>");
  }
  const time = formatTime(session.updatedAt);
  if (time) {
    meta.push('<span class="agent-tabs-picker__time">' + escapeHtml(time) + "</span>");
  }
  if (options.stale && options.match) {
    meta.push('<span class="agent-tabs-picker__stale">' + escapeHtml(L.contentStale) + "</span>");
  }
  return '<div class="agent-tabs-picker__item' + (options.index === options.activeIndex ? " is-active" : "") + '" role="option" aria-selected="' + (options.index === options.activeIndex) + '" data-id="' + escapeHtml(session.id) + '" data-index="' + options.index + '"><span class="agent-tabs-picker__title">' + escapeHtml(title) + "</span>" + (meta.length > 0 ? '<span class="agent-tabs-picker__meta">' + meta.join("") + "</span>" : "") + matchSnippetHtml(options.match, L) + "</div>";
}

// src/ui/session-picker.js
var FILTERS = ["all", "running", "unread"];
var PIN_FILTERS = ["all", "pinned", "unpinned"];
var TIME_FILTERS = ["all", "today", "week", "month"];
var DAY_MS = 24 * 60 * 60 * 1e3;
function openSessionPicker(context) {
  const L = context.plugin.L;
  const store = context.store;
  const contentIndex = context.contentIndex || null;
  let filter = "all";
  let pinFilter = "all";
  let timeFilter = "all";
  let activeIndex = 0;
  let visible = [];
  let debounceTimer = 0;
  let notice = null;
  let busy = "";
  let results = [];
  let query = "";
  let scanning = false;
  let progress = null;
  let queryToken = 0;
  const dialog = new import_siyuan.Dialog({
    title: L.pickerTitle,
    width: pickerDialogWidth(),
    content: '<div class="b3-dialog__content agent-tabs-picker"><input class="b3-text-field fn__block" data-role="search" type="text" placeholder="' + escapeHtml(L.pickerPlaceholder) + '" aria-label="' + escapeHtml(L.pickerTitle) + '"><div class="agent-tabs-picker__filters" role="tablist">' + FILTERS.map((key) => '<button type="button" class="b3-button b3-button--outline fn__size200" data-filter="' + key + '" role="tab" aria-selected="' + (key === filter) + '">' + escapeHtml(labelOf(L, key)) + "</button>").join("") + '</div><div class="agent-tabs-picker__selects"><select class="b3-select fn__flex-center" data-role="pin-filter" aria-label="' + escapeHtml(L.pickerPin || "") + '">' + PIN_FILTERS.map((key) => '<option value="' + key + '"' + (key === pinFilter ? " selected" : "") + ">" + escapeHtml(pinLabelOf(L, key)) + "</option>").join("") + '</select><select class="b3-select fn__flex-center" data-role="time-filter" aria-label="' + escapeHtml(L.pickerTime || "") + '">' + TIME_FILTERS.map((key) => '<option value="' + key + '"' + (key === timeFilter ? " selected" : "") + ">" + escapeHtml(timeLabelOf(L, key)) + "</option>").join("") + '</select></div><div class="agent-tabs-picker__status" data-role="status" aria-live="polite"></div><div class="agent-tabs-picker__list" data-role="list" role="listbox" aria-label="' + escapeHtml(L.pickerTitle) + '"></div><div class="agent-tabs-picker__footer"><button type="button" class="b3-button b3-button--outline" data-action="retry">' + escapeHtml(L.pickerRetry) + '</button><button type="button" class="b3-button b3-button--outline" data-action="manager">' + escapeHtml(L.pickerOpenManager) + '</button><span class="agent-tabs-picker__hint">' + escapeHtml(L.keyboardHint) + "</span></div></div>"
  });
  const root = dialog.element;
  const input = root.querySelector('[data-role="search"]');
  const list = root.querySelector('[data-role="list"]');
  const status = root.querySelector('[data-role="status"]');
  function alive() {
    return !!root && root.isConnected !== false;
  }
  function labelOf(labels, key) {
    if (key === "running") {
      return labels.pickerRunning;
    }
    if (key === "unread") {
      return labels.pickerUnread;
    }
    return labels.pickerAll;
  }
  function pinLabelOf(labels, key) {
    if (key === "pinned") {
      return labels.pickerPinned || "";
    }
    if (key === "unpinned") {
      return labels.pickerUnpinned || "";
    }
    return labels.pickerPinAll || "";
  }
  function timeLabelOf(labels, key) {
    if (key === "today") {
      return labels.pickerTimeToday || "";
    }
    if (key === "week") {
      return labels.pickerTimeWeek || "";
    }
    if (key === "month") {
      return labels.pickerTimeMonth || "";
    }
    return labels.pickerTimeAll || "";
  }
  function matches(session, keyword) {
    if (filter === "running" && !session.agentRunning) {
      return false;
    }
    if (filter === "unread" && !store.isUnread(session.id)) {
      return false;
    }
    if (pinFilter !== "all") {
      const pinned = context.plugin.isPinned(session.id) || session.pinnedAt > 0;
      if (pinFilter === "pinned" ? !pinned : pinned) {
        return false;
      }
    }
    if (!matchesTime(session)) {
      return false;
    }
    if (!keyword) {
      return true;
    }
    return (session.title || "").toLowerCase().includes(keyword);
  }
  function matchesTime(session, now = Date.now()) {
    if (timeFilter === "all") {
      return true;
    }
    const updatedAt = Number(session.updatedAt) || 0;
    if (!updatedAt) {
      return false;
    }
    if (timeFilter === "today") {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      return updatedAt >= start.getTime();
    }
    const days = timeFilter === "week" ? 7 : 30;
    return updatedAt >= now - days * DAY_MS;
  }
  function candidates() {
    return store.sessions.filter((session) => matches(session, ""));
  }
  function titleResults(keyword) {
    const all = candidates();
    if (!keyword) {
      return all.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).map((session) => ({ session, score: 0, match: null, stale: false }));
    }
    const scored = [];
    for (const session of all) {
      const scoredItem = scoreCandidate(session, null, keyword);
      if (scoredItem.score > 0) {
        scored.push({ session, score: scoredItem.score, match: null, stale: false });
      }
    }
    return sortResults(scored);
  }
  function compute() {
    visible = results.slice(0, PICKER_RENDER_LIMIT);
    return results.length;
  }
  function resetToTitle(keyword) {
    query = keyword;
    results = titleResults(keyword);
    activeIndex = 0;
  }
  function applyFilterChange() {
    activeIndex = 0;
    queryToken++;
    const keyword = normalizeQuery(input.value || "");
    resetToTitle(keyword);
    scanning = false;
    progress = null;
    render();
    if (keyword.length >= CONTENT_MIN_QUERY) {
      startContentSearch(keyword);
    }
  }
  function noticeText(total) {
    if (!notice) {
      return "";
    }
    switch (notice.kind) {
      case "refreshing":
        return L.refreshing;
      case "refreshed":
        return L.refreshed + " · " + L.pickerTotal.replace("${count}", String(total));
      case "partial":
        return L.pickerRefreshPartial;
      case "failed":
        return L.pickerRefreshFailed;
      case "manager":
        return L.pickerManagerOpening;
      case "managerFailed":
        return notice.message || L.pickerManagerFailed;
      default:
        return "";
    }
  }
  function managerErrorMessage(fail) {
    switch (fail) {
      case ADAPTER_FAIL.NO_PANEL:
        return L.panelNotOpen;
      case ADAPTER_FAIL.NO_MENU_BTN:
        return L.pickerManagerNoMenuBtn;
      case ADAPTER_FAIL.NO_LAYOUT:
        return L.pickerManagerNoLayout;
      case ADAPTER_FAIL.INVISIBLE:
        return L.pickerManagerInvisible;
      case ADAPTER_FAIL.NO_POPUP:
        return L.pickerManagerNoPopup;
      case ADAPTER_FAIL.NO_ITEM:
        return L.pickerManagerNotFound;
      default:
        return L.pickerManagerFailed;
    }
  }
  function setActionsDisabled(disabled) {
    root.querySelectorAll("[data-action]").forEach((btn) => {
      btn.disabled = disabled;
    });
  }
  function scanStatusText() {
    if (!progress) {
      return "";
    }
    const parts = [];
    if (scanning) {
      parts.push(L.contentScanning.replace("${done}", String(progress.scanned)).replace("${total}", String(progress.total)));
    }
    if (progress.failed > 0) {
      parts.push(L.contentScanFailed.replace("${count}", String(progress.failed)));
    }
    if (progress.limited && progress.skipped > 0) {
      parts.push(L.contentScanLimited.replace("${limit}", String(progress.limit || progress.total)).replace("${count}", String(progress.skipped)));
    }
    if (progress.stale > 0) {
      parts.push(L.contentScanStale.replace("${count}", String(progress.stale)));
    }
    return parts.join(" · ");
  }
  function startContentSearch(keyword) {
    if (!contentIndex || !keyword) {
      return;
    }
    queryToken++;
    const token = queryToken;
    const base = titleResults(keyword);
    results = base;
    scanning = true;
    progress = null;
    render();
    void contentIndex.search({
      candidates: candidates(),
      query: keyword,
      isCurrent: () => token === queryToken,
      onBatch: (hits, snapshot) => {
        if (token !== queryToken || !alive()) {
          return;
        }
        const merged = base.slice();
        const byId = /* @__PURE__ */ new Map();
        for (const entry of merged) {
          byId.set(entry.session.id, entry);
        }
        for (const hit of hits) {
          const existing = byId.get(hit.session.id);
          if (!existing) {
            merged.push(hit);
            continue;
          }
          if (hit.score > existing.score) {
            const at = merged.indexOf(existing);
            merged[at] = hit;
          }
        }
        results = sortResults(merged);
        progress = snapshot;
        const currentId = visible[activeIndex] ? visible[activeIndex].session.id : "";
        compute();
        const back = visible.findIndex((entry) => entry.session.id === currentId);
        if (back >= 0) {
          activeIndex = back;
        }
        render();
      }
    }).then((final) => {
      if (token !== queryToken || !alive()) {
        return;
      }
      scanning = false;
      progress = final.progress;
      results = final.results;
      render();
    }).catch((error) => {
      if (token !== queryToken || !alive()) {
        return;
      }
      scanning = false;
      context.plugin.warn("picker-content", "正文搜索失败：" + String(error && error.message || error).slice(0, 160));
      render();
    });
  }
  function scheduleSearch() {
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      const keyword = normalizeQuery(input.value || "");
      resetToTitle(keyword);
      scanning = false;
      progress = null;
      queryToken++;
      render();
      if (keyword.length >= CONTENT_MIN_QUERY) {
        debounceTimer = window.setTimeout(() => {
          if (normalizeQuery(input.value || "") === keyword) {
            startContentSearch(keyword);
          }
        }, CONTENT_DEBOUNCE - PICKER_DEBOUNCE);
      }
    }, PICKER_DEBOUNCE);
  }
  function render() {
    const total = compute();
    if (activeIndex >= visible.length) {
      activeIndex = visible.length > 0 ? visible.length - 1 : 0;
    }
    const parts = [];
    const text = noticeText(total);
    if (text) {
      parts.push(escapeHtml(text));
    }
    if (total === 0) {
      parts.push(escapeHtml(scanning ? L.contentSearching : L.pickerEmpty));
    } else {
      parts.push(escapeHtml(L.pickerTotal.replace("${count}", String(total))));
      if (total > visible.length) {
        parts.push(escapeHtml(L.pickerLimited.replace("${shown}", String(visible.length))));
      }
      if (store.lastFetch.status === "partial") {
        parts.push(escapeHtml(L.pickerIncomplete));
      }
    }
    const scanText = scanStatusText();
    if (scanText) {
      parts.push(escapeHtml(scanText));
    }
    status.textContent = "";
    for (let index = 0; index < parts.length; index++) {
      if (index > 0) {
        status.appendChild(document.createTextNode(" · "));
      }
      status.insertAdjacentHTML("beforeend", parts[index]);
    }
    if (visible.length === 0) {
      list.innerHTML = '<div class="agent-tabs-picker__empty">' + escapeHtml(scanning ? L.contentSearching : L.pickerEmpty) + "</div>";
      return;
    }
    list.innerHTML = visible.map((entry, index) => pickerItemHtml({
      session: entry.session,
      L,
      index,
      activeIndex,
      running: entry.session.agentRunning,
      unread: store.isUnread(entry.session.id),
      pinned: context.plugin.isPinned(entry.session.id) || entry.session.pinnedAt > 0,
      match: entry.match,
      stale: entry.stale
    })).join("");
    const active = list.querySelector(".agent-tabs-picker__item.is-active");
    if (active && typeof active.scrollIntoView === "function") {
      active.scrollIntoView({ block: "nearest" });
    }
  }
  function choose(index) {
    const entry = visible[index];
    if (!entry) {
      return;
    }
    const session = entry.session;
    context.plugin.openTab(session.id, true);
    store.markRead(session.id);
    context.plugin.queueSave(true);
    const keyword = entry.match && entry.match.snippet ? query : "";
    const switching = context.switchTo(session.id);
    dialog.destroy();
    if (keyword && typeof context.openFind === "function") {
      context.openFind({ sessionId: session.id, keyword, after: switching });
    }
  }
  function moveFocus(delta) {
    if (visible.length === 0) {
      return;
    }
    activeIndex = (activeIndex + delta + visible.length) % visible.length;
    render();
  }
  async function runRefresh() {
    if (busy) {
      return;
    }
    busy = "refresh";
    notice = { kind: "refreshing" };
    setActionsDisabled(true);
    render();
    let result = null;
    try {
      result = await context.plugin.refreshNow();
    } catch (error) {
      result = { status: "error" };
    }
    busy = "";
    if (!alive()) {
      return;
    }
    const state = result && result.status;
    if (state === "complete") {
      notice = { kind: "refreshed" };
    } else if (state === "partial") {
      notice = { kind: "partial" };
    } else {
      notice = { kind: "failed" };
    }
    setActionsDisabled(false);
    if (contentIndex && typeof contentIndex.reconcile === "function") {
      contentIndex.reconcile(store.sessions, state === "complete");
    }
    const keyword = normalizeQuery(input.value || "");
    resetToTitle(keyword);
    render();
    if (keyword.length >= CONTENT_MIN_QUERY) {
      startContentSearch(keyword);
    }
  }
  async function runManager() {
    if (busy) {
      return;
    }
    busy = "manager";
    notice = { kind: "manager" };
    setActionsDisabled(true);
    render();
    let result = null;
    try {
      result = await context.openManager(store.activeId, { source: "picker" });
    } catch (error) {
      result = { ok: false, fail: "" };
    }
    busy = "";
    if (!alive()) {
      return;
    }
    if (result && result.ok === true) {
      setActionsDisabled(false);
      dialog.destroy();
      if (result.located === false) {
        (0, import_siyuan.showMessage)(L.pickerManagerNotFound, 4e3);
      }
      return;
    }
    if (result && result.fail === ADAPTER_FAIL.ABORTED) {
      setActionsDisabled(false);
      return;
    }
    notice = { kind: "managerFailed", message: managerErrorMessage(result && result.fail) };
    setActionsDisabled(false);
    render();
  }
  input.addEventListener("input", () => {
    scheduleSearch();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveFocus(1);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveFocus(-1);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      choose(activeIndex);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.destroy();
    }
  });
  root.addEventListener("change", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) {
      return;
    }
    const role = target.getAttribute("data-role");
    if (role === "pin-filter") {
      pinFilter = PIN_FILTERS.includes(target.value) ? target.value : "all";
      target.value = pinFilter;
      applyFilterChange();
      return;
    }
    if (role === "time-filter") {
      timeFilter = TIME_FILTERS.includes(target.value) ? target.value : "all";
      target.value = timeFilter;
      applyFilterChange();
    }
  });
  root.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) {
      return;
    }
    const filterBtn = target.closest("[data-filter]");
    if (filterBtn) {
      filter = filterBtn.getAttribute("data-filter");
      root.querySelectorAll("[data-filter]").forEach((btn) => {
        btn.setAttribute("aria-selected", String(btn === filterBtn));
      });
      applyFilterChange();
      return;
    }
    const actionBtn = target.closest("[data-action]");
    if (actionBtn) {
      if (actionBtn.disabled) {
        return;
      }
      const action = actionBtn.getAttribute("data-action");
      if (action === "retry") {
        void runRefresh();
        return;
      }
      if (action === "manager") {
        void runManager();
        return;
      }
    }
    const item = target.closest(".agent-tabs-picker__item");
    if (item) {
      const index = Number(item.getAttribute("data-index"));
      if (Number.isInteger(index)) {
        activeIndex = index;
        choose(index);
      }
    }
  });
  dialog.element.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      dialog.destroy();
    }
  });
  resetToTitle("");
  render();
  if (contentIndex && typeof contentIndex.reconcile === "function") {
    contentIndex.reconcile(store.sessions, store.lastFetch && store.lastFetch.complete === true);
  }
  window.setTimeout(() => {
    if (input.isConnected) {
      input.focus();
      input.select();
    }
  }, 30);
  const originalDestroy = dialog.destroy.bind(dialog);
  dialog.destroy = () => {
    queryToken++;
    window.clearTimeout(debounceTimer);
    scanning = false;
    return originalDestroy();
  };
  return dialog;
}

// src/ui/find-match.js
var SKIP_TAGS = /* @__PURE__ */ new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "BUTTON", "SELECT"]);
var THINKING_CLASS = "agent-chat__msg--thinking";
function inThinkingBlock(element) {
  let node = element;
  while (node) {
    const classList = node.classList;
    if (classList && typeof classList.contains === "function" && classList.contains(THINKING_CLASS)) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}
function collectTextNodes(root) {
  const nodes = [];
  if (!root || typeof root.querySelectorAll !== "function") {
    return nodes;
  }
  const walker = (node) => {
    const children = node.childNodes || [];
    for (const child of children) {
      if (child.nodeType === 3) {
        const text = child.textContent || "";
        if (text.trim()) {
          nodes.push(child);
        }
        continue;
      }
      if (child.nodeType !== 1) {
        continue;
      }
      const tag = String(child.tagName || "").toUpperCase();
      if (SKIP_TAGS.has(tag)) {
        continue;
      }
      if (child.getAttribute && child.getAttribute("aria-hidden") === "true") {
        continue;
      }
      walk(child);
    }
  };
  const walk = (element) => {
    if (!element) {
      return;
    }
    if (inThinkingBlock(element)) {
      return;
    }
    const style = element.style || {};
    if (style.display === "none" || style.visibility === "hidden") {
      return;
    }
    walker(element);
  };
  walk(root);
  return nodes;
}
function findAllMatches(root, query, options) {
  const keyword = String(query || "");
  if (!keyword) {
    return [];
  }
  const caseSensitive = !!(options && options.caseSensitive);
  const wholeWord = !!(options && options.wholeWord);
  const needle = caseSensitive ? keyword : keyword.toLowerCase();
  const matches = [];
  const nodes = collectTextNodes(root);
  for (const node of nodes) {
    const text = node.textContent || "";
    const haystack = caseSensitive ? text : text.toLowerCase();
    let from = 0;
    while (from <= haystack.length) {
      const at = haystack.indexOf(needle, from);
      if (at < 0) {
        break;
      }
      const end = at + needle.length;
      if (wholeWord && !isWordBoundary(haystack, at, end)) {
        from = at + 1;
        continue;
      }
      matches.push({
        node,
        offset: at,
        length: needle.length,
        text: text.slice(at, end),
        // 整段原文，做摘录用：命中包进 <mark> 之后节点会被切碎，
        // 再去读 textContent 只能读到前半截。
        nodeText: text,
        // 序号在最后统一补，这里先占位。
        index: matches.length
      });
      from = end;
    }
  }
  return matches;
}
function isWordBoundary(text, start, end) {
  const isWord = (char) => /[A-Za-z0-9_]/.test(char);
  const before = start > 0 ? text[start - 1] : "";
  const after = end < text.length ? text[end] : "";
  return !isWord(before) && !isWord(after);
}
function messageElementOf(match) {
  let node = match && match.node ? match.node.parentElement : null;
  while (node) {
    if (node.classList && node.classList.contains("agent-chat__msg")) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}
function matchCounterText(current, total) {
  if (!total || total < 1) {
    return "0/0";
  }
  const index = Math.min(Math.max(current, 1), total);
  return index + "/" + total;
}
function nextMatchIndex(current, total, delta) {
  if (!total || total < 1) {
    return 0;
  }
  const step = delta >= 0 ? 1 : -1;
  if (!current || current < 1) {
    return step > 0 ? 1 : total;
  }
  const base = Math.min(current, total);
  return ((base - 1 + step) % total + total) % total + 1;
}

// src/ui/find-mark.js
var MARK_ATTR = "data-find-mark";
var MARK_CURRENT_CLASS = "is-current";
function ownerDocumentOf(node) {
  let cursor = node;
  while (cursor) {
    if (cursor.ownerDocument && typeof cursor.ownerDocument.createElement === "function") {
      return cursor.ownerDocument;
    }
    if (cursor.nodeType === 9 && typeof cursor.createElement === "function") {
      return cursor;
    }
    cursor = cursor.parentElement;
  }
  return typeof document === "undefined" ? null : document;
}
function wrapOne(match, current, index) {
  const node = match.node;
  if (!node || !node.parentElement) {
    return null;
  }
  const parent = node.parentElement;
  const text = String(node.textContent || "");
  const start = match.offset;
  const end = start + match.length;
  if (start < 0 || end > text.length || end <= start) {
    return null;
  }
  let target = node;
  if (start > 0) {
    target = node.splitText(start);
  }
  const tailLength = String(target.textContent || "").length - match.length;
  if (tailLength > 0) {
    target.splitText(match.length);
  }
  const doc = ownerDocumentOf(parent) || ownerDocumentOf(node);
  if (!doc || typeof doc.createElement !== "function") {
    return null;
  }
  const mark = doc.createElement("mark");
  mark.className = "agent-tabs-find__mark" + (index === current ? " " + MARK_CURRENT_CLASS : "");
  mark.setAttribute(MARK_ATTR, String(index));
  parent.replaceChild(mark, target);
  mark.appendChild(target);
  return mark;
}
function markMatches(matches, current) {
  const wrapped = [];
  for (let index = matches.length - 1; index >= 0; index--) {
    const mark = wrapOne(matches[index], current, index);
    if (!mark) {
      continue;
    }
    matches[index].mark = mark;
    wrapped[index] = mark;
  }
  return wrapped;
}
function setCurrentMark(marks, current) {
  if (!marks || marks.length === 0) {
    return;
  }
  for (let index = 0; index < marks.length; index++) {
    const mark = marks[index];
    if (!mark || !mark.classList) {
      continue;
    }
    mark.classList.toggle(MARK_CURRENT_CLASS, index === current);
  }
}
function mergeTextNodes(parent) {
  if (!parent) {
    return;
  }
  const children = Array.from(parent.childNodes || []);
  let previous = null;
  for (const child of children) {
    if (child.nodeType === 3 && previous && previous.nodeType === 3) {
      previous.textContent = String(previous.textContent || "") + String(child.textContent || "");
      parent.removeChild(child);
      continue;
    }
    previous = child;
  }
}
function clearMarks(marks) {
  if (!marks || marks.length === 0) {
    return;
  }
  const parents = /* @__PURE__ */ new Set();
  for (const mark of marks) {
    const parent = mark.parentElement;
    if (!parent) {
      continue;
    }
    const doc = ownerDocumentOf(parent);
    if (!doc || typeof doc.createTextNode !== "function") {
      continue;
    }
    const text = String(mark.textContent || "");
    const node = doc.createTextNode(text);
    parent.replaceChild(node, mark);
    parents.add(parent);
  }
  for (const parent of parents) {
    mergeTextNodes(parent);
  }
}
function strayMarks(root) {
  if (!root || typeof root.querySelectorAll !== "function") {
    return [];
  }
  const found = root.querySelectorAll("mark[" + MARK_ATTR + "]");
  return found ? Array.from(found) : [];
}

// src/ui/find-bar.js
var MESSAGES_SELECTOR = ".agent-chat__messages";
var JUMPED_CLASS = "agent-chat__msg--jumped";
var JUMPED_MS = 1500;
var RESCAN_DELAY = 120;
function createOverlay(doc, labels) {
  const element = doc.createElement("div");
  element.className = "agent-tabs-find";
  element.setAttribute("role", "search");
  element.setAttribute("aria-label", labels.findTitle);
  element.innerHTML = '<div class="agent-tabs-find__row"><input class="b3-text-field b3-text-field--text agent-tabs-find__input" data-role="query" type="text" placeholder="' + escapeHtml(labels.findPlaceholder) + '"><button class="b3-button b3-button--outline agent-tabs-find__toggle" data-toggle="case" title="' + escapeHtml(labels.findCaseSensitive) + '">Aa</button><button class="b3-button b3-button--outline agent-tabs-find__toggle" data-toggle="word" title="' + escapeHtml(labels.findWholeWord) + '">ab</button><span class="agent-tabs-find__count" data-role="count">0/0</span><button class="b3-button b3-button--outline agent-tabs-find__nav" data-action="prev" title="' + escapeHtml(labels.findPrev) + '">︿</button><button class="b3-button b3-button--outline agent-tabs-find__nav" data-action="next" title="' + escapeHtml(labels.findNext) + '">﹀</button><button class="b3-button b3-button--outline agent-tabs-find__nav" data-action="list" title="' + escapeHtml(labels.findList) + '">≡</button><button class="b3-button b3-button--outline agent-tabs-find__nav" data-action="close" title="' + escapeHtml(labels.findClose) + '">×</button></div><div class="agent-tabs-find__list fn__none" data-role="list"></div>';
  const host = doc.body || doc.documentElement;
  if (host && typeof host.appendChild === "function") {
    host.appendChild(element);
  }
  return element;
}
function openFindBar(options) {
  const plugin = options.plugin;
  const L = plugin.L;
  const panel = options.panel;
  const onClose = typeof options.onClose === "function" ? options.onClose : () => {
  };
  let keyword = String(options.keyword || "");
  let caseSensitive = false;
  let wholeWord = false;
  let matches = [];
  let current = 0;
  let marks = null;
  let timer = 0;
  let watchTimer = 0;
  let closed = false;
  let mutating = false;
  const doc = panel && panel.ownerDocument || globalThis.document;
  const element = createOverlay(doc, L);
  const input = element.querySelector('[data-role="query"]');
  const countBox = element.querySelector('[data-role="count"]');
  const listBox = element.querySelector('[data-role="list"]');
  if (input) {
    input.value = keyword;
  }
  function currentPanel() {
    if (panel && panel.isConnected) {
      return panel;
    }
    if (plugin && typeof plugin.panelElement === "function") {
      return plugin.panelElement();
    }
    return null;
  }
  function messagesRoot() {
    const alive = currentPanel();
    if (!alive) {
      return null;
    }
    return alive.querySelector(MESSAGES_SELECTOR);
  }
  function place() {
    const root = messagesRoot();
    if (!root || typeof root.getBoundingClientRect !== "function") {
      return;
    }
    const rect = root.getBoundingClientRect();
    if (!rect || !(rect.width > 0)) {
      return;
    }
    const gap = 8;
    const docEl = doc && doc.documentElement;
    const viewWidth = Number(globalThis.innerWidth) || Number(docEl && docEl.clientWidth) || 0;
    if (rect.top > 0) {
      element.style.top = Math.round(rect.top + gap) + "px";
    }
    if (viewWidth > 0 && rect.right > 0 && rect.right <= viewWidth) {
      element.style.right = Math.max(gap, Math.round(viewWidth - rect.right + gap)) + "px";
    }
    element.style.width = Math.round(Math.min(460, Math.max(260, rect.width - gap * 2))) + "px";
  }
  function cleanup() {
    if (marks && marks.length > 0) {
      clearMarks(marks);
    }
    marks = null;
  }
  function renderList() {
    if (!listBox) {
      return;
    }
    if (matches.length === 0) {
      listBox.innerHTML = '<div class="agent-tabs-find__empty">' + escapeHtml(L.findEmpty) + "</div>";
      return;
    }
    const items = matches.slice(0, 200).map((match, index) => {
      const role = roleOf(match);
      const label = role ? "<b>" + escapeHtml(role) + "</b>" : "";
      return '<div class="agent-tabs-find__item' + (index === current ? " is-active" : "") + '" data-index="' + index + '"><span class="agent-tabs-find__item-index">' + (index + 1) + '</span><span class="agent-tabs-find__item-text">' + label + escapeHtml(snippetOf(match)) + "</span></div>";
    });
    listBox.innerHTML = items.join("");
  }
  function roleOf(match) {
    const message = messageElementOf(match);
    if (!message || !message.classList) {
      return "";
    }
    if (message.classList.contains("agent-chat__msg--user")) {
      return L.contentRoleUser;
    }
    if (message.classList.contains("agent-chat__msg--ai")) {
      return L.contentRoleAssistant;
    }
    return "";
  }
  function snippetOf(match) {
    const text = String(match.nodeText || match.node && match.node.textContent || "").replace(/\s+/g, " ");
    const start = Math.max(0, match.offset - 18);
    const end = Math.min(text.length, match.offset + match.length + 18);
    return (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
  }
  function reveal(index) {
    const match = matches[index];
    if (!match) {
      return;
    }
    const message = messageElementOf(match);
    const scroller = scrollerOf(match) || message;
    if (!scroller) {
      return;
    }
    if (typeof scroller.scrollIntoView === "function") {
      try {
        scroller.scrollIntoView({ behavior: "smooth", block: "center" });
      } catch (error) {
        scroller.scrollIntoView();
      }
    }
    if (!message || !message.classList) {
      return;
    }
    message.classList.add(JUMPED_CLASS);
    window.setTimeout(() => {
      if (message.isConnected) {
        message.classList.remove(JUMPED_CLASS);
      }
    }, JUMPED_MS);
  }
  function scrollerOf(match) {
    const start = match && match.mark ? match.mark : match && match.node;
    let element2 = start && start.parentElement ? start.parentElement : null;
    while (element2 && element2.parentElement) {
      const tag = String(element2.tagName || "").toUpperCase();
      if (tag === "P" || tag === "LI" || tag === "PRE" || tag === "TD" || tag === "BLOCKQUOTE" || element2.classList && element2.classList.contains("agent-chat__body")) {
        return element2;
      }
      element2 = element2.parentElement;
    }
    return start && start.parentElement ? start.parentElement : null;
  }
  function rescan(keepIndex, options2) {
    if (closed) {
      return;
    }
    const previous = current;
    cleanup();
    const target = messagesRoot();
    matches = target ? findAllMatches(target, keyword, { caseSensitive, wholeWord }) : [];
    matches.forEach((match, index) => {
      match.index = index;
    });
    if (matches.length === 0) {
      current = 0;
    } else if (typeof keepIndex === "number") {
      current = Math.min(Math.max(keepIndex, 0), matches.length - 1);
    } else {
      current = Math.min(previous, matches.length - 1);
    }
    place();
    mutating = true;
    try {
      const stray = strayMarks(doc);
      if (stray.length > 0) {
        clearMarks(stray);
      }
      marks = markMatches(matches, current);
    } finally {
      mutating = false;
    }
    if (countBox) {
      countBox.textContent = matchCounterText(matches.length ? current + 1 : 0, matches.length);
    }
    renderList();
    if (options2 && options2.reveal && matches.length > 0) {
      reveal(current);
    }
  }
  function step(delta) {
    if (matches.length === 0) {
      return;
    }
    current = nextMatchIndex(matches.length ? current + 1 : 0, matches.length, delta) - 1;
    setCurrentMark(marks, current);
    if (countBox) {
      countBox.textContent = matchCounterText(current + 1, matches.length);
    }
    renderList();
    reveal(current);
  }
  function jumpTo(index) {
    if (index < 0 || index >= matches.length) {
      return;
    }
    current = index;
    setCurrentMark(marks, current);
    if (countBox) {
      countBox.textContent = matchCounterText(current + 1, matches.length);
    }
    renderList();
    reveal(current);
  }
  function scheduleRescan() {
    if (timer) {
      window.clearTimeout(timer);
    }
    timer = window.setTimeout(() => {
      timer = 0;
      rescan();
    }, RESCAN_DELAY);
  }
  function destroy() {
    if (closed) {
      return;
    }
    closed = true;
    if (timer) {
      window.clearTimeout(timer);
      timer = 0;
    }
    if (watchTimer) {
      window.clearInterval(watchTimer);
      watchTimer = 0;
    }
    try {
      cleanup();
    } catch (error) {
      if (plugin && typeof plugin.warn === "function") {
        plugin.warn("find-cleanup", error);
      }
    }
    if (element.remove) {
      element.remove();
    }
    try {
      onClose();
    } catch (error) {
      if (plugin && typeof plugin.warn === "function") {
        plugin.warn("find-close", error);
      }
    }
  }
  element.addEventListener("input", (event) => {
    if (event.target !== input) {
      return;
    }
    keyword = input.value;
    scheduleRescan();
  });
  element.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      destroy();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      step(event.shiftKey ? -1 : 1);
    }
  });
  element.addEventListener("click", (event) => {
    const target = event.target && typeof event.target.closest === "function" ? event.target : null;
    if (!target) {
      return;
    }
    const toggle = target.closest("[data-toggle]");
    if (toggle) {
      const which = toggle.getAttribute("data-toggle");
      if (which === "case") {
        caseSensitive = !caseSensitive;
        toggle.classList.toggle("is-on", caseSensitive);
      } else {
        wholeWord = !wholeWord;
        toggle.classList.toggle("is-on", wholeWord);
      }
      rescan(0);
      return;
    }
    const action = target.closest("[data-action]");
    if (action) {
      const kind = action.getAttribute("data-action");
      if (kind === "prev") {
        step(-1);
      } else if (kind === "next") {
        step(1);
      } else if (kind === "list" && listBox) {
        listBox.classList.toggle("fn__none");
      } else if (kind === "close") {
        destroy();
      }
      return;
    }
    const item = target.closest("[data-index]");
    if (item) {
      jumpTo(Number(item.getAttribute("data-index")));
    }
  });
  let observer = null;
  let observed = null;
  function attach(target) {
    if (observer) {
      observer.disconnect();
    }
    observed = target;
    observer = new MutationObserver(() => {
      if (closed || mutating) {
        return;
      }
      scheduleRescan();
    });
    observer.observe(target, { childList: true, subtree: true, characterData: true });
  }
  function watch() {
    if (closed || typeof MutationObserver !== "function") {
      return;
    }
    const target = messagesRoot();
    if (target && target !== observed) {
      attach(target);
      scheduleRescan();
      return;
    }
    if (!target && observed) {
      observer.disconnect();
      observer = null;
      observed = null;
    }
  }
  watch();
  watchTimer = window.setInterval(watch, 500);
  if (keyword) {
    rescan(0, { reveal: true });
  }
  window.setTimeout(() => {
    if (closed || !input) {
      return;
    }
    input.focus();
    if (typeof input.select === "function") {
      input.select();
    }
  }, 30);
  return {
    element,
    destroy() {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      destroy();
    }
  };
}

// src/ui/refresh-feedback.js
function refreshFeedbackOf(result, L) {
  const status = result && result.status || "error";
  if (status === "complete") {
    return { text: L.refreshed, kind: "", duration: 2500 };
  }
  if (status === "partial") {
    const total = Math.max(0, Number(result && result.total) || 0);
    return {
      text: String(L.refreshPartial).replace("${count}", String(total)),
      kind: "",
      duration: 4e3
    };
  }
  if (status === "aborted") {
    return { text: L.refreshAborted, kind: "error", duration: 4e3 };
  }
  return { text: L.refreshFailed, kind: "error", duration: 5e3 };
}

// src/ui/settings.js
var import_siyuan2 = require("siyuan");

// src/utils/notify.js
function notificationApi() {
  if (typeof window === "undefined") {
    return null;
  }
  const api = window.Notification;
  return typeof api === "function" ? api : null;
}
function systemNotifyPermission() {
  const api = notificationApi();
  if (!api) {
    return "unsupported";
  }
  return typeof api.permission === "string" ? api.permission : "granted";
}
async function requestSystemNotifyPermission() {
  const api = notificationApi();
  if (!api) {
    return "unsupported";
  }
  const permission = systemNotifyPermission();
  if (permission === "granted" || permission === "denied") {
    return permission;
  }
  if (typeof api.requestPermission !== "function") {
    return permission;
  }
  try {
    const result = await api.requestPermission();
    return typeof result === "string" ? result : permission;
  } catch (error) {
    return "denied";
  }
}
function showSystemNotification(options) {
  const api = notificationApi();
  if (!api) {
    return false;
  }
  if (systemNotifyPermission() !== "granted") {
    return false;
  }
  const title = options && typeof options.title === "string" ? options.title : "Agent Session Tabs";
  const body = options && typeof options.body === "string" ? options.body : "";
  try {
    const notification = new api(title, { body, tag: options && options.tag });
    if (notification && typeof notification === "object") {
      notification.onclick = () => {
        try {
          if (typeof window !== "undefined" && typeof window.focus === "function") {
            window.focus();
          }
        } catch (error) {
        }
        try {
          if (typeof notification.close === "function") {
            notification.close();
          }
        } catch (error) {
        }
        if (options && typeof options.onClick === "function") {
          try {
            options.onClick();
          } catch (error) {
          }
        }
      };
    }
    return true;
  } catch (error) {
    return false;
  }
}

// src/utils/labels.js
var FALLBACK_LABELS = {
  noOpenTabs: "暂无打开的页签",
  untitled: "未命名会话",
  newSession: "新建会话",
  more: "更多操作",
  settings: "智能体会话标签页设置",
  settingsNavLabel: "设置分类",
  settingsNavGeneral: "通用",
  settingsNavNotify: "提醒通知",
  settingsNavContent: "正文索引",
  settingsNavHotkeys: "快捷键",
  settingsNavDiagnostics: "诊断",
  pin: "固定",
  unpin: "取消固定",
  openInManager: "在会话管理中定位",
  switchFailed: "切换会话失败，请在会话管理中手动选择",
  panelNotOpen: "请先打开智能体面板",
  pollInterval: "状态刷新间隔（秒）",
  maxTabWidth: "页签最大宽度（像素）",
  hotkeys: "启用键盘快捷键",
  completionToast: "其他会话完成时弹出提示",
  completionNotify: "其他会话完成时的提醒方式",
  completionNotifySystem: "系统通知（后台时弹出）",
  completionNotifyToast: "仅思源内提示",
  completionNotifyOff: "不提醒",
  completionNotifyDenied: "系统通知未获授权，后台完成时会回退为思源内提示。可在系统或浏览器设置中允许通知。",
  completionNotifyUnsupported: "当前环境不支持系统通知，后台完成时会回退为思源内提示。",
  contentScanLimit: "正文搜索候选上限",
  close: "关闭",
  rename: "重命名",
  remove: "删除会话",
  cancel: "取消",
  confirm: "确定",
  deleteConfirm: "确定要删除这个会话吗？删除后无法恢复，也不会撤销已经执行过的操作。",
  closeLeft: "关闭左侧标签页",
  closeRight: "关闭右侧标签页",
  closeOthers: "关闭其他标签页",
  closeAll: "关闭全部标签页",
  closeAllDone: "已关闭全部标签页，可从「会话管理」重新打开",
  closedCount: "已关闭 ${count} 个页签",
  pinFailed: "固定状态切换失败，请稍后重试",
  notFound: "未在会话管理中找到该会话",
  renameUnavailable: "这个版本的会话列表里找不到可确认的重命名按钮，请到会话管理里手动重命名",
  deleteUnavailable: "这个版本的会话列表里找不到可确认的删除入口，请到会话管理里手动删除",
  hint: "标签栏只显示你打开过的会话。点击「＋」新建，或从「会话管理」打开其他会话。",
  arrowHint: "默认 Ctrl+Alt+←/→ 切换页签，Ctrl+Alt+1~9 跳转，Ctrl+Alt+T 新建，Ctrl+Shift+T 撤销关闭；可在设置中修改",
  diagnose: "检查兼容性",
  diagnoseCopy: "复制诊断结果",
  diagnoseCopied: "已复制",
  diagTitle: "Agent Session Tabs 兼容性诊断",
  diagPanel: "页面里的智能体面板",
  diagHeader: "面板顶栏（.block__icons）",
  diagTitleEl: "面板标题（.agent-chat__title）",
  diagMenuBtn: "会话管理按钮",
  diagNewBtn: "新建会话按钮",
  diagPopup: "当前打开的会话浮层",
  diagInstance: "面板实例",
  diagActive: "当前会话判定",
  diagUnsaved: "未保存新会话",
  diagSessions: "lsSessions 接口",
  diagYes: "找到",
  diagNo: "未找到",
  diagNone: "无",
  diagPopupClosed: "未打开（正常）",
  diagPartial: "部分结果",
  diagNoTotal: "接口未给 total",
  diagStale: "数据已陈旧",
  diagLastSuccess: "最近一次完整同步",
  diagBackoff: "当前轮询间隔",
  diagPending: "待切换目标",
  diagManager: "最近一次管理入口",
  diagSaveError: "存储最近错误",
  // 会话查找器
  picker: "查找会话",
  pickerTitle: "查找会话",
  pickerPlaceholder: "搜索标题和会话内容",
  pickerEmpty: "没有匹配的会话",
  pickerAll: "全部",
  pickerRunning: "运行中",
  pickerUnread: "未读",
  pickerPin: "固定状态",
  pickerPinAll: "全部",
  pickerPinned: "已固定",
  pickerUnpinned: "未固定",
  pickerTime: "时间范围",
  pickerTimeAll: "全部时间",
  pickerTimeToday: "今天",
  pickerTimeWeek: "近 7 天",
  pickerTimeMonth: "近 30 天",
  pickerTotal: "共 ${count} 个结果",
  pickerLimited: "仅显示前 ${shown} 个，请输入更多关键字",
  pickerIncomplete: "会话列表不完整，结果可能缺失",
  pickerRetry: "重新加载",
  pickerOpenManager: "打开会话管理",
  // 打开会话管理的过程与失败分类。每个失败码都对应卡在哪一步，
  // 用户据此知道是等一等、把面板展开，还是直接重试。
  pickerManagerOpening: "正在打开会话管理…",
  pickerManagerFailed: "没能打开会话管理，请重试",
  pickerManagerNoMenuBtn: "当前面板里找不到会话管理入口，请先展开智能体面板",
  pickerManagerNoLayout: "面板还在展开，布局未稳定，请稍后重试",
  pickerManagerNoPopup: "会话管理浮层没有出现，请重试",
  pickerManagerInvisible: "会话管理浮层已创建但不可见，请重试",
  pickerManagerNotFound: "会话管理已打开，但没有找到这个会话",
  // 重新加载的三态反馈。完整成功、部分成功、失败必须能分开看，
  // 不能都落成「没有匹配的会话」。
  pickerRefreshPartial: "已更新，但列表不完整",
  pickerRefreshFailed: "刷新失败，下面是已有结果",
  // 正文搜索。措辞要和「没有匹配」区分开：
  // 扫描没结束时给的是过程说明，不是结论。
  contentSearching: "没有标题匹配，正文仍在检索…",
  contentScanning: "正文已扫描 ${done}/${total} 个会话",
  contentScanFailed: "${count} 个会话读取失败",
  contentScanLimited: "候选超过 ${limit} 个，其余已跳过",
  contentScanStale: "${count} 条是旧内容",
  contentStale: "内容可能已更新",
  contentRoleUser: "我：",
  contentRoleAssistant: "助手：",
  persistContentIndex: "保留正文索引",
  contentClearIndex: "清除正文索引",
  contentClearTitle: "清除正文索引",
  contentClearConfirm: "清除后需要重新扫描会话正文，确定继续？",
  contentCleared: "已清除",
  contentClearFailed: "清除失败",
  contentIndexUsage: "已保存的正文索引",
  contentIndexUsageValue: "已保存 ${count} 个会话，约 ${size}（${bytes} 字节）",
  contentIndexUsageNone: "未保存任何正文索引",
  contentIndexUsageFailed: "无法读取正文索引占用",
  contentIndexUsageLoading: "正在读取…",
  contentIndexUpdated: "最近一次写入正文索引",
  contentIndexUpdatedValue: "${time}",
  contentIndexUpdatedNone: "尚未写入",
  contentIndexUpdatedFailed: "无法读取写入时间",
  contentIndexUpdatedLoading: "正在读取…",
  contentIndexScope: "正文搜索范围",
  contentIndexScopeText: "用户与助手正文（默认）",
  contentIndexScopeExtended: "包含工具输出与附件名",
  contentIndexScopeHint: "扩展范围会读取工具输出和附件文件名；开启正文索引时同样以明文 JSON 落盘。",
  contentIndexScopeConfirmTitle: "切换到扩展搜索范围",
  contentIndexScopeConfirm: "切换后搜索会读取工具输出和附件文件名。若已开启正文索引，这些内容会以明文 JSON 保存在思源的 data/storage/petal 目录，并随思源备份与云同步。确定要切换吗？",
  contentIndexScopeConfirmOk: "仍要切换",
  persistHint: "开启后，用户与助手的完整正文会以明文 JSON 保存在思源的 data/storage/petal 目录，并随思源备份与云同步；关闭时索引只保留在内存中，重启后需要重新扫描。",
  persistEnableTitle: "开启正文索引",
  persistEnableConfirm: "开启后，用户与助手的完整正文会以明文 JSON 保存在思源的 data/storage/petal 目录，并随思源备份与云同步。确定要开启吗？",
  persistEnableOk: "仍要开启",
  persistDisableTitle: "关闭正文索引",
  persistDisableConfirm: "关闭后不再写入新的正文索引。磁盘上仍保留 ${count} 个会话的旧索引（约 ${size}），它们会继续随思源备份与云同步。要一并清除这些旧索引吗？",
  persistDisableKeep: "保留旧索引",
  persistDisableClear: "清除旧索引",
  // 未读与完成提醒
  unreadCount: "${count} 个未读",
  markAllRead: "全部标为已读",
  markedAllRead: "已把 ${count} 个会话标为已读",
  markRead: "标为已读",
  completedToast: "「${title}」已运行完成",
  // 手动刷新与同步状态
  refreshNow: "立即刷新",
  refreshing: "正在刷新…",
  refreshed: "已刷新",
  syncJustNow: "刚刚同步",
  syncMinutesAgo: "${count} 分钟前同步",
  syncStale: "数据可能已过期",
  // 键盘与可访问性
  tabRunning: "运行中",
  tabDone: "有新结果",
  tabPinned: "已固定",
  switchTabs: "切换会话页签",
  keyboardHint: "方向键切换，Enter 打开，Shift+F10 打开菜单",
  // 会话内查找条
  findTitle: "在会话里查找",
  findInSession: "在当前会话中查找",
  findOpening: "正在打开查找条…",
  findPlaceholder: "输入要定位的文字",
  findCaseSensitive: "区分大小写",
  findWholeWord: "全词匹配",
  findPrev: "上一处",
  findNext: "下一处",
  findList: "命中列表",
  findClose: "关闭",
  findEmpty: "正文里没有找到",
  findAlreadyOpen: "查找条已经开着了",
  // 手动刷新的结果反馈
  refreshPartial: "只同步到 ${count} 个会话，可能不完整",
  refreshAborted: "标签栏还没准备好，请稍后再试",
  refreshFailed: "刷新失败，请稍后再试",
  // 0.5.0 系统通知权限完整流程（M1）
  notifyStatus: "系统通知权限",
  notifyStatusGranted: "已授权",
  notifyStatusDefault: "尚未授权",
  notifyStatusDenied: "已拒绝",
  notifyStatusUnsupported: "当前环境不支持",
  notifyGrant: "授权系统通知",
  notifyTest: "测试通知",
  notifyTestTitle: "Agent Session Tabs 测试通知",
  notifyTestBody: "这是一条测试通知；看到它说明系统通知可用。",
  notifyTestSuccess: "测试通知已发送",
  notifyTestFailed: "测试通知发送失败，请检查系统或浏览器通知设置",
  notifyEffectiveSystem: "当前生效：后台使用系统通知，前台使用思源内提示。",
  notifyEffectiveFallback: "当前生效：后台系统通知不可用，回退为思源内提示（后台可能不可见）。",
  notifyEffectiveToast: "当前生效：仅思源内提示。",
  notifyEffectiveOff: "当前生效：不提醒。",
  notifyGuideOnce: "系统通知尚未授权。打开插件设置中的「系统通知权限」可手动授权；未授权时后台完成提醒会回退为思源内提示。",
  notifySwitchToast: "改为仅思源内提示",
  notifySwitchOff: "关闭提醒",
  notifyDeniedVisible: "权限已拒绝：后台会回退为思源内提示，但后台可能看不到。建议改为「仅思源内提示」或关闭提醒。",
  // 0.5.0 快捷键（M2 / O2）
  hotkeyPrev: "切换到上一个页签",
  hotkeyNext: "切换到下一个页签",
  hotkeyNewSession: "新建会话",
  hotkeyCloseCurrent: "关闭当前页签",
  hotkeyPinCurrent: "固定或取消固定当前会话",
  hotkeyReopenClosed: "重新打开刚关闭的页签",
  hotkeyJump: "跳转到第 ${n} 个页签",
  hotkeyScope: "快捷键生效范围",
  hotkeyScopeVisible: "面板可见时生效（默认）",
  hotkeyScopePanel: "仅在智能体面板聚焦时生效",
  hotkeyScopeHint: "输入框、可编辑区域、打开的思源对话框和输入法组合期间始终忽略快捷键；隐藏窗口、不可见面板或已销毁的标签栏不响应。",
  hotkeySettings: "快捷键设置",
  hotkeyHelp: "快捷键帮助 (?)",
  hotkeyHelpTitle: "快捷键帮助",
  hotkeyHelpDisabled: "快捷键总开关已关闭，所有快捷键当前不生效。",
  hotkeyOff: "已关闭",
  hotkeyHelpClose: "关闭",
  hotkeyHelpRelation: "固定状态与思源原生置顶保持一致；页签保持打开顺序，不设固定区。",
  hotkeyHelpRules: "输入框、可编辑区域、对话框与输入法组合期间不会触发；隐藏窗口和不可见面板不会响应。",
  hotkeyReset: "恢复默认快捷键",
  hotkeyResetDone: "已恢复默认快捷键",
  hotkeyModify: "修改",
  hotkeyRecording: "请按键…",
  hotkeyRecordPrompt: "请按下新的组合键（Esc 取消）",
  hotkeyInvalid: "键位无效：需要至少一个 Ctrl / Alt / Meta 修饰键和一个主键",
  hotkeyDuplicate: "该键位与「${name}」冲突，请换一个",
  hotkeyShortcut: "快捷键：${key}",
  hotkeyNoBinding: "未设置",
  hotkeyConflictNotSave: "快捷键冲突，未保存",
  hotkeySaved: "快捷键已保存",
  // 0.5.0 关闭当前/最后/全部页签（M3）与撤销关闭（O1）
  currentNotInTabs: "当前会话未加入标签栏",
  currentNotInTabsTitle: "当前会话：${title}（未加入标签栏）",
  joinCurrent: "加入标签栏",
  joinCurrentMenu: "把当前会话加入标签栏",
  joinedCurrent: "已加入标签栏",
  noOpenTabsCurrent: "暂无打开的页签，当前会话仍在显示",
  reopenClosed: "重新打开刚关闭的页签",
  undoClose: "撤销关闭",
  reopenedCount: "已重新打开 ${count} 个页签",
  nothingToUndo: "没有可撤销的关闭记录",
  // 0.5.0 兼容性提示与诊断（M4）
  compatNoticeMount: "智能体面板结构可能已变化，标签栏暂时无法挂载。请打开设置中的「检查兼容性」查看诊断，并使用「复制诊断结果」反馈问题。",
  compatNoticePanelMissing: "等待智能体面板超时，标签栏暂时无法挂载。请打开智能体面板后重试；可打开设置中的「检查兼容性」查看诊断并复制诊断结果。",
  diagCompat: "兼容性结论",
  diagCompatOk: "正常",
  diagCompatPanelMissing: "面板不存在",
  diagCompatSelectorMissing: "选择器命中不足",
  diagCompatApiError: "会话接口返回异常",
  diagCompatTabBar: "标签栏未挂载",
  diagNotifyPermission: "系统通知权限",
  diagNotifyEffective: "当前提醒出口",
  diagNotifyFallback: "最近一次后台回退",
  diagNotifyUnsupported: "不支持",
  diagNotifyDefault: "未授权",
  diagNotifyDenied: "已拒绝",
  diagNotifyGranted: "已授权",
  diagNotifyNoFallback: "无",
  diagNotifyFallbackUnsupported: "环境不支持，已回退为思源内提示",
  diagNotifyFallbackDenied: "权限被拒绝，已回退为思源内提示",
  diagNotifyFallbackDefault: "权限尚未授权，已回退为思源内提示",
  diagNotifyFallbackSendFailed: "发送失败，已回退为思源内提示",
  diagNotifyEffectiveSystem: "后台系统通知 / 前台思源内提示",
  diagNotifyEffectiveFallback: "回退为思源内提示（后台可能不可见）",
  diagNotifyEffectiveToast: "仅思源内提示",
  diagNotifyEffectiveOff: "不提醒"
};

// src/ui/settings.js
var activeDialog = null;
var settingsDialogSeq = 0;
function openSettingsDialog(plugin) {
  if (activeDialog && activeDialog.element && activeDialog.element.isConnected && activeDialog.element.dataset?.dialogClosing !== "true") {
    return activeDialog;
  }
  const L = Object.assign({}, FALLBACK_LABELS, plugin.L || {});
  const settings = plugin.settings;
  const gear = plugin.name ? Array.from(document.querySelectorAll(
    `.b3-card[data-name="${CSS.escape(plugin.name)}"] [data-type="setting"]`
  )).find((el) => el.isConnected && el.getClientRects().length > 0) || null : null;
  if (gear && !gear.hasAttribute("tabindex")) {
    gear.setAttribute("tabindex", "-1");
  }
  const dialogId = "agent-tabs-settings-" + ++settingsDialogSeq;
  const dialog = new import_siyuan2.Dialog({
    title: L.settings,
    width: "860px",
    content: buildSettingsContent(settings, L, dialogId),
    destroyCallback: () => {
      const wasActive = activeDialog === dialog;
      if (wasActive) {
        activeDialog = null;
      }
      if (typeof stopRecording === "function") {
        stopRecording();
      }
      if (wasActive && gear && gear.isConnected && gear.getClientRects().length > 0 && (typeof plugin.isAlive !== "function" || plugin.isAlive())) {
        gear.focus({ preventScroll: true });
      }
    }
  });
  activeDialog = dialog;
  const root = dialog.element;
  root.classList.add("agent-tabs-settings-dialog");
  const dialogContainer = root.classList.contains("b3-dialog__container") ? root : root.querySelector(".b3-dialog__container");
  if (dialogContainer) {
    dialogContainer.classList.add("agent-tabs-settings-dialog__container");
  }
  const navItems = Array.from(root.querySelectorAll("[data-settings-nav]"));
  const panes = Array.from(root.querySelectorAll("[data-settings-pane]"));
  const activatePane = (name) => {
    const targetName = navItems.some((item) => item.getAttribute("data-settings-nav") === name) ? name : navItems[0] ? navItems[0].getAttribute("data-settings-nav") : "";
    for (const item of navItems) {
      const active = item.getAttribute("data-settings-nav") === targetName;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-selected", active ? "true" : "false");
      item.setAttribute("tabindex", active ? "0" : "-1");
    }
    for (const pane of panes) {
      const active = pane.getAttribute("data-settings-pane") === targetName;
      pane.classList.toggle("is-active", active);
      pane.hidden = !active;
    }
  };
  const onNavKeydown = (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-settings-nav]") : null;
    if (!target || !navItems.length) {
      return;
    }
    const index = navItems.indexOf(target);
    if (index < 0) {
      return;
    }
    let nextIndex = index;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + navItems.length) % navItems.length;
    } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % navItems.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = navItems.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const next = navItems[nextIndex];
    activatePane(next.getAttribute("data-settings-nav"));
    if (typeof next.focus === "function") {
      next.focus();
    }
  };
  root.addEventListener("keydown", onNavKeydown);
  activatePane("general");
  const diagBox = root.querySelector('[data-role="diag"]');
  const usageBox = root.querySelector('[data-role="content-usage"]');
  const updatedBox = root.querySelector('[data-role="content-updated"]');
  const notifyHint = root.querySelector('[data-role="notify-hint"]');
  const notifyStatus = root.querySelector('[data-role="notify-status"]');
  const notifyEffective = root.querySelector('[data-role="notify-effective"]');
  const notifyActions = root.querySelector('[data-role="notify-actions"]');
  const hotkeyScopeSelect = root.querySelector('[data-setting="hotkeyScope"]');
  let usage = null;
  let recordingSetting = "";
  let recordingButton = null;
  const stopRecording = () => {
    if (recordingButton) {
      recordingButton.textContent = L.hotkeyModify;
      recordingButton.disabled = false;
    }
    recordingSetting = "";
    recordingButton = null;
  };
  const findConflictName = (setting, binding) => {
    for (const definition of HOTKEY_DEFINITIONS) {
      if (definition.setting === setting) {
        continue;
      }
      const raw = settings[definition.setting];
      if (raw === "") {
        continue;
      }
      const other = normalizeHotkey(raw) || definition.defaultBinding;
      if (other === binding) {
        return hotkeyLabel(definition, L);
      }
    }
    return "";
  };
  const renderNotifyState = () => {
    const permission = systemNotifyPermission();
    const mode = COMPLETION_NOTIFY_MODES.includes(settings.completionNotify) ? settings.completionNotify : DEFAULT_SETTINGS.completionNotify;
    if (notifyHint) {
      let text = "";
      if (mode === "system") {
        if (permission === "denied") {
          text = L.completionNotifyDenied;
        } else if (permission === "unsupported") {
          text = L.completionNotifyUnsupported;
        } else if (permission === "default") {
          text = L.notifyGuideOnce;
        }
      }
      notifyHint.textContent = text;
    }
    if (notifyStatus) {
      notifyStatus.textContent = permission === "granted" ? L.notifyStatusGranted : permission === "denied" ? L.notifyStatusDenied : permission === "unsupported" ? L.notifyStatusUnsupported : L.notifyStatusDefault;
    }
    if (notifyEffective) {
      let effective;
      if (mode === "off") {
        effective = L.notifyEffectiveOff;
      } else if (mode === "toast") {
        effective = L.notifyEffectiveToast;
      } else if (permission === "granted") {
        effective = L.notifyEffectiveSystem;
      } else {
        effective = L.notifyEffectiveFallback;
      }
      notifyEffective.textContent = effective;
    }
    if (notifyActions) {
      let buttons = "";
      if (mode === "system" && permission === "default") {
        buttons += '<button class="b3-button b3-button--outline" data-action="grant-notify">' + L.notifyGrant + "</button>";
      }
      if (permission === "granted") {
        buttons += '<button class="b3-button b3-button--outline" data-action="test-notify">' + L.notifyTest + "</button>";
      }
      if (mode === "system" && (permission === "denied" || permission === "unsupported")) {
        buttons += '<button class="b3-button b3-button--outline" data-action="notify-toast">' + L.notifySwitchToast + '</button><button class="b3-button b3-button--outline" data-action="notify-off">' + L.notifySwitchOff + "</button>";
      }
      notifyActions.innerHTML = buttons;
    }
  };
  const onRecordKeydown = (event) => {
    if (!recordingSetting) {
      return;
    }
    if (["Control", "Alt", "Shift", "Meta"].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) {
      return;
    }
    if (event.key === "Escape") {
      stopRecording();
      return;
    }
    const binding = hotkeyFromEvent(event);
    if (!binding) {
      (0, import_siyuan2.showMessage)(L.hotkeyInvalid, 3e3, "error");
      stopRecording();
      return;
    }
    const setting = recordingSetting;
    if (checkHotkeyConflict(settings, setting, binding)) {
      const name = findConflictName(setting, binding) || L.hotkeySettings;
      (0, import_siyuan2.showMessage)(L.hotkeyDuplicate.replace("${name}", name), 3e3, "error");
      stopRecording();
      return;
    }
    settings[setting] = binding;
    plugin.queueSave(true);
    if (typeof plugin.applyHotkeys === "function") {
      plugin.applyHotkeys();
    }
    const valueEl = root.querySelector('[data-hotkey-value="' + setting + '"]');
    if (valueEl) {
      valueEl.textContent = binding;
    }
    (0, import_siyuan2.showMessage)(L.hotkeySaved, 2e3);
    stopRecording();
  };
  root.addEventListener("keydown", onRecordKeydown, true);
  const renderUsage = async () => {
    let stats = null;
    try {
      stats = plugin.contentIndex && typeof plugin.contentIndex.diskStats === "function" ? await plugin.contentIndex.diskStats() : null;
    } catch (error) {
      stats = null;
    }
    usage = stats && stats.available ? stats : null;
    if (usageBox) {
      if (!usage) {
        usageBox.textContent = L.contentIndexUsageFailed;
      } else if (!usage.entries) {
        usageBox.textContent = L.contentIndexUsageNone;
      } else {
        usageBox.textContent = fillLabel(L.contentIndexUsageValue, {
          count: usage.entries,
          size: formatBytes(usage.totalBytes),
          bytes: usage.totalBytes
        });
      }
    }
    if (updatedBox) {
      if (!stats || !stats.available) {
        updatedBox.textContent = L.contentIndexUpdatedFailed;
      } else if (!stats.lastWriteAt) {
        updatedBox.textContent = L.contentIndexUpdatedNone;
      } else {
        updatedBox.textContent = fillLabel(L.contentIndexUpdatedValue, {
          time: formatTime2(stats.lastWriteAt)
        });
      }
    }
    return usage;
  };
  root.addEventListener("click", async (event) => {
    const navTarget = event.target instanceof Element ? event.target.closest("[data-settings-nav]") : null;
    if (navTarget) {
      activatePane(navTarget.getAttribute("data-settings-nav"));
      return;
    }
    const target = event.target instanceof Element ? event.target.closest("[data-action]") : null;
    if (!target) {
      return;
    }
    const action = target.getAttribute("data-action");
    if (action === "grant-notify") {
      await requestSystemNotifyPermission();
      renderNotifyState();
      return;
    }
    if (action === "test-notify") {
      const shown = showSystemNotification({ title: L.notifyTestTitle, body: L.notifyTestBody });
      if (shown) {
        (0, import_siyuan2.showMessage)(L.notifyTestSuccess, 2500);
      } else {
        (0, import_siyuan2.showMessage)(L.notifyTestFailed, 4e3, "error");
      }
      return;
    }
    if (action === "notify-toast" || action === "notify-off") {
      settings.completionNotify = action === "notify-toast" ? "toast" : "off";
      settings.completionToast = settings.completionNotify !== "off";
      const select = root.querySelector('[data-setting="completionNotify"]');
      if (select) {
        select.value = settings.completionNotify;
      }
      plugin.queueSave(true);
      renderNotifyState();
      return;
    }
    if (action === "record-hotkey") {
      const setting = target.getAttribute("data-hotkey-setting");
      const definition = HOTKEY_DEFINITIONS.find((item) => item.setting === setting);
      if (!definition) {
        return;
      }
      stopRecording();
      recordingSetting = setting;
      recordingButton = target;
      target.textContent = L.hotkeyRecording;
      if (typeof target.focus === "function") {
        target.focus();
      }
      return;
    }
    if (action === "reset-hotkeys") {
      stopRecording();
      for (const definition of HOTKEY_DEFINITIONS) {
        settings[definition.setting] = definition.defaultBinding;
        const valueEl = root.querySelector('[data-hotkey-value="' + definition.setting + '"]');
        if (valueEl) {
          valueEl.textContent = definition.defaultBinding;
        }
      }
      settings.hotkeyScope = DEFAULT_HOTKEY_SCOPE;
      if (hotkeyScopeSelect) {
        hotkeyScopeSelect.value = settings.hotkeyScope;
      }
      if (typeof plugin.applyHotkeys === "function") {
        plugin.applyHotkeys();
      }
      plugin.queueSave(true);
      (0, import_siyuan2.showMessage)(L.hotkeyResetDone, 2e3);
      return;
    }
    if (action === "hotkey-help") {
      if (typeof plugin.openHotkeyHelp === "function") {
        plugin.openHotkeyHelp();
      }
      return;
    }
    if (action === "diagnose") {
      const diagnostics = plugin.collectDiagnostics();
      diagBox.textContent = diagnostics.text;
      console.log(diagnostics.text);
      return;
    }
    if (action === "clear-content") {
      const confirmed = await confirmClear(L);
      if (!confirmed) {
        return;
      }
      const original = target.textContent;
      target.disabled = true;
      try {
        await plugin.contentIndex.clearDisk();
        settings.persistContentIndex = false;
        const toggle = root.querySelector('[data-setting="persistContentIndex"]');
        if (toggle) {
          toggle.checked = false;
        }
        plugin.queueSave(true);
        target.textContent = L.contentCleared;
        void renderUsage();
      } catch (error) {
        target.textContent = L.contentClearFailed;
      }
      window.setTimeout(() => {
        target.textContent = original;
        target.disabled = false;
      }, 1600);
      return;
    }
    if (action === "copy") {
      const text = diagBox.textContent || "";
      if (!text) {
        return;
      }
      try {
        await navigator.clipboard.writeText(text);
        const original = target.textContent;
        target.textContent = L.diagnoseCopied;
        window.setTimeout(() => {
          target.textContent = original;
        }, 1200);
      } catch (error) {
        (0, import_siyuan2.showMessage)(text, 6e3);
      }
    }
  });
  root.addEventListener("change", async (event) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const key = target.getAttribute("data-setting");
    if (!key) {
      return;
    }
    if (key === "persistContentIndex") {
      if (target.checked) {
        const confirmed = await confirmDialog({
          title: L.persistEnableTitle,
          content: L.persistEnableConfirm,
          cancelLabel: L.cancel,
          okLabel: L.persistEnableOk
        });
        if (!confirmed) {
          target.checked = false;
          return;
        }
        settings.persistContentIndex = true;
        plugin.queueSave(true);
        return;
      }
      settings.persistContentIndex = false;
      plugin.queueSave(true);
      const stats = await renderUsage();
      if (stats && stats.entries > 0) {
        const clear = await confirmDialog({
          title: L.persistDisableTitle,
          content: fillLabel(L.persistDisableConfirm, {
            count: stats.entries,
            size: formatBytes(stats.totalBytes),
            bytes: stats.totalBytes
          }),
          cancelLabel: L.persistDisableKeep,
          okLabel: L.persistDisableClear
        });
        if (clear) {
          try {
            await plugin.contentIndex.clearDisk();
            (0, import_siyuan2.showMessage)(L.contentCleared, 3e3);
          } catch (error) {
            (0, import_siyuan2.showMessage)(L.contentClearFailed, 4e3, "error");
          }
          await renderUsage();
        }
      }
      return;
    }
    if (key === "searchScope") {
      const next = normalizeSearchScope(target.value);
      if (next === "extended" && settings.searchScope !== "extended") {
        const confirmed = await confirmDialog({
          title: L.contentIndexScopeConfirmTitle,
          content: L.contentIndexScopeConfirm,
          cancelLabel: L.cancel,
          okLabel: L.contentIndexScopeConfirmOk
        });
        if (!confirmed) {
          target.value = settings.searchScope;
          return;
        }
      }
      const changed = settings.searchScope !== next;
      settings.searchScope = next;
      target.value = next;
      if (changed) {
        if (plugin.contentIndex && typeof plugin.contentIndex.resetScope === "function") {
          await plugin.contentIndex.resetScope();
        }
        await renderUsage();
      }
      plugin.queueSave(true);
      return;
    }
    if (key === "completionNotify") {
      const value = target.value;
      settings.completionNotify = COMPLETION_NOTIFY_MODES.includes(value) ? value : DEFAULT_SETTINGS.completionNotify;
      settings.completionToast = settings.completionNotify !== "off";
      target.value = settings.completionNotify;
      renderNotifyState();
      plugin.queueSave(true);
      return;
    }
    if (key === "hotkeys") {
      settings.hotkeys = !!target.checked;
      plugin.applyHotkeys();
    } else if (key === "hotkeyScope") {
      settings.hotkeyScope = normalizeHotkeyScope(target.value);
      target.value = settings.hotkeyScope;
      plugin.applyHotkeys();
    } else if (key === "contentScanLimit") {
      settings[key] = normalizeContentScanLimit(target.value);
      target.value = String(settings[key]);
    } else {
      const value = Number(target.value);
      const limits = SETTINGS_LIMITS[key];
      if (!limits || !Number.isFinite(value)) {
        return;
      }
      settings[key] = clamp(Math.round(value), limits[0], limits[1]);
      target.value = String(settings[key]);
      if (key === "pollInterval" && plugin.tabBar) {
        plugin.tabBar.schedule();
      }
      if (key === "maxTabWidth" && plugin.tabBar) {
        plugin.tabBar.render(true);
      }
    }
    plugin.queueSave(true);
  });
  renderNotifyState();
  void renderUsage();
  return dialog;
}
var SETTINGS_ICONS = {
  general: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
  notify: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 9a6 6 0 0 0-12 0c0 6-2.5 7-2.5 8.5h17C20.5 16 18 15 18 9z"/><path d="M10 21h4"/></svg>',
  content: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 12h6M9 16h6"/></svg>',
  hotkeys: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M8 13h8"/></svg>',
  diagnostics: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>'
};
function buildSettingsContent(settings, L, prefix) {
  const navButton = (id, label, active) => '<button type="button" class="agent-tabs-settings__nav-item' + (active ? " is-active" : "") + '" id="' + prefix + "-tab-" + id + '" data-settings-nav="' + id + '" role="tab" aria-selected="' + (active ? "true" : "false") + '" aria-controls="' + prefix + "-pane-" + id + '" tabindex="' + (active ? "0" : "-1") + '"><span class="agent-tabs-settings__nav-icon" aria-hidden="true">' + SETTINGS_ICONS[id] + "</span><span>" + label + "</span></button>";
  const pane = (id, title, body) => '<section class="agent-tabs-settings__pane" id="' + prefix + "-pane-" + id + '" data-settings-pane="' + id + '" role="tabpanel" aria-labelledby="' + prefix + "-tab-" + id + '" tabindex="0"><h3 class="agent-tabs-settings__pane-title">' + title + "</h3>" + body + "</section>";
  const general = pane(
    "general",
    L.settingsNavGeneral,
    '<div class="agent-tabs-settings__group">' + row(
      "pollInterval",
      L.pollInterval,
      '<input class="b3-text-field b3-text-field--text" data-setting="pollInterval" type="number" min="' + SETTINGS_LIMITS.pollInterval[0] + '" max="' + SETTINGS_LIMITS.pollInterval[1] + '" step="5" value="' + settings.pollInterval + '">'
    ) + row(
      "maxTabWidth",
      L.maxTabWidth,
      '<input class="b3-text-field b3-text-field--text" data-setting="maxTabWidth" type="number" min="' + SETTINGS_LIMITS.maxTabWidth[0] + '" max="' + SETTINGS_LIMITS.maxTabWidth[1] + '" step="8" value="' + settings.maxTabWidth + '">'
    ) + '</div><div class="agent-tabs-settings__hint">' + L.hint + "</div>"
  );
  const notify = pane(
    "notify",
    L.settingsNavNotify,
    '<div class="agent-tabs-settings__group">' + row(
      "completionNotify",
      L.completionNotify,
      '<select class="b3-select fn__flex-center" data-setting="completionNotify">' + notifyOption("system", L.completionNotifySystem, settings.completionNotify) + notifyOption("toast", L.completionNotifyToast, settings.completionNotify) + notifyOption("off", L.completionNotifyOff, settings.completionNotify) + "</select>"
    ) + '</div><div class="agent-tabs-settings__hint" data-role="notify-hint"></div><div class="agent-tabs-settings__group">' + row(
      "notifyStatus",
      L.notifyStatus,
      '<span class="agent-tabs-settings__usage" data-role="notify-status"></span>'
    ) + '<div class="agent-tabs-settings__hint" data-role="notify-effective"></div><div class="agent-tabs-settings__actions" data-role="notify-actions"></div></div>'
  );
  const content = pane(
    "content",
    L.settingsNavContent,
    '<div class="agent-tabs-settings__group">' + row(
      "contentScanLimit",
      L.contentScanLimit,
      '<input class="b3-text-field b3-text-field--text" data-setting="contentScanLimit" type="number" min="' + SETTINGS_LIMITS.contentScanLimit[0] + '" max="' + SETTINGS_LIMITS.contentScanLimit[1] + '" step="1" value="' + settings.contentScanLimit + '">'
    ) + row(
      "searchScope",
      L.contentIndexScope,
      '<select class="b3-select fn__flex-center" data-setting="searchScope">' + scopeOption("text", L.contentIndexScopeText, settings.searchScope) + scopeOption("extended", L.contentIndexScopeExtended, settings.searchScope) + "</select>"
    ) + '<div class="agent-tabs-settings__hint" data-role="scope-hint">' + L.contentIndexScopeHint + "</div>" + row(
      "persistContentIndex",
      L.persistContentIndex,
      '<input class="b3-switch fn__flex-center" data-setting="persistContentIndex" type="checkbox"' + (settings.persistContentIndex ? " checked" : "") + ">"
    ) + '<div class="agent-tabs-settings__hint" data-role="persist-hint">' + L.persistHint + "</div>" + row(
      "contentIndexUsage",
      L.contentIndexUsage,
      '<span class="agent-tabs-settings__usage" data-role="content-usage">' + L.contentIndexUsageLoading + "</span>"
    ) + row(
      "contentIndexUpdated",
      L.contentIndexUpdated,
      '<span class="agent-tabs-settings__usage" data-role="content-updated">' + L.contentIndexUpdatedLoading + "</span>"
    ) + '</div><div class="agent-tabs-settings__actions"><button class="b3-button b3-button--outline" data-action="clear-content">' + L.contentClearIndex + "</button></div>"
  );
  const hotkeys = pane(
    "hotkeys",
    L.settingsNavHotkeys,
    '<div class="agent-tabs-settings__group">' + row(
      "hotkeys",
      L.hotkeys,
      '<input class="b3-switch fn__flex-center" data-setting="hotkeys" type="checkbox"' + (settings.hotkeys ? " checked" : "") + ">"
    ) + '<div class="agent-tabs-settings__hint" data-role="hotkey-hint">' + L.arrowHint + "<br>" + L.hotkeyScopeHint + "</div>" + row(
      "hotkeyScope",
      L.hotkeyScope,
      '<select class="b3-select fn__flex-center" data-setting="hotkeyScope"><option value="visible"' + (settings.hotkeyScope === "visible" ? " selected" : "") + ">" + L.hotkeyScopeVisible + '</option><option value="panel"' + (settings.hotkeyScope === "panel" ? " selected" : "") + ">" + L.hotkeyScopePanel + "</option></select>"
    ) + '</div><div class="agent-tabs-settings__group">' + HOTKEY_DEFINITIONS.map((definition) => hotkeyRow(definition, settings, L)).join("") + '</div><div class="agent-tabs-settings__actions"><button class="b3-button b3-button--outline" data-action="reset-hotkeys">' + L.hotkeyReset + '</button><button class="b3-button b3-button--outline" data-action="hotkey-help">' + L.hotkeyHelp + "</button></div>"
  );
  const diagnostics = pane(
    "diagnostics",
    L.settingsNavDiagnostics,
    '<div class="agent-tabs-settings__group"><div class="agent-tabs-settings__actions"><button class="b3-button b3-button--outline" data-action="diagnose">' + L.diagnose + '</button><button class="b3-button b3-button--outline" data-action="copy">' + L.diagnoseCopy + '</button></div><pre class="agent-tabs-settings__diag" data-role="diag"></pre></div>'
  );
  return '<div class="b3-dialog__content agent-tabs-settings"><div class="agent-tabs-settings__layout"><nav class="agent-tabs-settings__nav" role="tablist" aria-label="' + L.settingsNavLabel + '">' + navButton("general", L.settingsNavGeneral, true) + navButton("notify", L.settingsNavNotify, false) + navButton("content", L.settingsNavContent, false) + navButton("hotkeys", L.settingsNavHotkeys, false) + navButton("diagnostics", L.settingsNavDiagnostics, false) + '</nav><div class="agent-tabs-settings__panels">' + general + notify + content + hotkeys + diagnostics + "</div></div></div>";
}
function confirmDialog(options) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) {
        return;
      }
      settled = true;
      dialog.destroy();
      resolve(value);
    };
    const dialog = new import_siyuan2.Dialog({
      title: options.title,
      width: options.width || "360px",
      content: '<div class="b3-dialog__content"><div class="b3-dialog__action">' + options.content + '</div><div class="agent-tabs-settings__actions"><button class="b3-button b3-button--text" data-action="cancel">' + options.cancelLabel + '</button><button class="b3-button b3-button--cancel" data-action="ok">' + options.okLabel + "</button></div></div>"
    });
    dialog.element.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target.closest("[data-action]") : null;
      if (!target) {
        return;
      }
      done(target.getAttribute("data-action") === "ok");
    });
    dialog.element.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        done(false);
      }
    });
  });
}
function confirmClear(L) {
  return confirmDialog({
    title: L.contentClearTitle,
    content: L.contentClearConfirm,
    cancelLabel: L.cancel,
    okLabel: L.confirm
  });
}
function notifyOption(value, label, current) {
  return '<option value="' + value + '"' + (value === current ? " selected" : "") + ">" + label + "</option>";
}
function scopeOption(value, label, current) {
  return '<option value="' + value + '"' + (value === current ? " selected" : "") + ">" + label + "</option>";
}
function hotkeyLabel(definition, L) {
  return definition.labelKey === "hotkeyJump" ? L.hotkeyJump.replace("${n}", String(definition.jumpIndex)) : L[definition.labelKey];
}
function hotkeyRow(definition, settings, L) {
  const raw = settings[definition.setting];
  const binding = raw === "" ? L.hotkeyNoBinding : normalizeHotkey(raw) || definition.defaultBinding;
  return '<div class="agent-tabs-settings__row" data-row="' + definition.setting + '"><span class="agent-tabs-settings__label">' + hotkeyLabel(definition, L) + '</span><span class="agent-tabs-settings__hotkey-control"><code class="agent-tabs-settings__hotkey" data-hotkey-value="' + definition.setting + '">' + binding + '</code><button class="b3-button b3-button--text" data-action="record-hotkey" data-hotkey-setting="' + definition.setting + '">' + L.hotkeyModify + "</button></span></div>";
}
function fillLabel(template, values) {
  return String(template).replace(/\$\{(\w+)\}/g, (match, name) => Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match);
}
function formatTime2(timestamp) {
  const value = Number(timestamp);
  const date = new Date(value);
  if (!Number.isFinite(value) || Number.isNaN(date.getTime())) {
    return String(timestamp);
  }
  const pad = (number) => String(number).padStart(2, "0");
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
}
function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) {
    return value + " B";
  }
  if (value < 1024 * 1024) {
    return (value / 1024).toFixed(1) + " KB";
  }
  return (value / (1024 * 1024)).toFixed(1) + " MB";
}
function row(setting, label, control) {
  return '<div class="agent-tabs-settings__row" data-row="' + setting + '"><span class="agent-tabs-settings__label">' + label + "</span>" + control + "</div>";
}

// src/index.js
var PLUGIN_VERSION = true ? "0.6.0" : "0.0.0-dev";
var SAVE_DEBOUNCE = 400;
var ENSURE_DELAY = 200;
var PANEL_WAIT_MS = 8e3;
var RECENT_CLOSED_LIMIT = 10;
var AgentSessionTabs = class extends import_siyuan3.Plugin {
  async onload() {
    this.destroyed = false;
    this.tabBar = null;
    this.observer = null;
    this.ensureTimer = 0;
    this.saveTimer = 0;
    this.ensureRetry = 0;
    this.lastObserveAt = 0;
    this.hotkeyHandler = null;
    this.compositionStartHandler = null;
    this.compositionEndHandler = null;
    this.imeComposing = false;
    this.saveChain = Promise.resolve();
    this.pinLocks = /* @__PURE__ */ new Map();
    this.pickerOpen = false;
    this.findBar = null;
    this.emptyResetting = false;
    this.emptyResetPromise = null;
    this.closedTabIds = /* @__PURE__ */ new Set();
    this.closedWatchTimer = 0;
    this.closedWatchUntil = 0;
    this.managerPromise = null;
    this.lastManagerResult = null;
    this.recentClosed = [];
    this.panelWaitTimer = 0;
    this.lastNotifyFallback = null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS);
    this.state = {
      pins: [],
      openTabs: [],
      activeTabId: "",
      initialized: false,
      compatNotices: {}
    };
    this.store = new SessionStore();
    this.requester = createRequester(import_siyuan3.fetchPost);
    this.repository = createSessionRepository(this.requester, () => this.isAlive());
    this.storage = createStorage(this);
    this.contentStorage = createContentIndexStorage({
      plugin: this,
      isAlive: () => this.isAlive(),
      warn: (key, ...args) => this.warn("content-" + key, ...args),
      budgetChars: CONTENT_DISK_CHARS,
      budgetEntries: CONTENT_DISK_ENTRIES
    });
    this.contentIndex = createContentIndex({
      repository: createContentRepository(
        this.requester,
        () => this.isAlive(),
        () => this.settings.searchScope
      ),
      storage: this.contentStorage,
      // 传函数而不是值：设置面板改完立刻生效，不用重载插件。
      // 关掉之后既不再读盘也不再写盘，但已经攒着的那批会先落盘再停。
      persist: () => this.settings.persistContentIndex,
      isAlive: () => this.isAlive(),
      warn: (key, ...args) => this.warn("content-" + key, ...args),
      scanLimit: () => this.settings.contentScanLimit,
      scopeSource: () => this.settings.searchScope
    });
    this.adapter = createAgentPanelAdapter({
      getPanel: () => this.panelElement(),
      warn: (key, ...args) => this.warn("adapter-" + key, ...args),
      clearWarn: (key) => this.clearWarn("adapter-" + key),
      alive: () => this.isAlive(),
      getSessions: () => this.store.sessions,
      getTitle: () => this.kernelVersion(),
      // 原生重命名输入框提交/取消后立即同步标题，不再等下一轮轮询。
      onRenameDone: () => {
        if (this.isAlive()) {
          void this.refreshNow();
        }
      }
    });
    this.coordinator = new SwitchCoordinator({
      adapter: this.adapter,
      store: this.store,
      isAlive: () => this.isAlive(),
      onPendingChange: () => {
        if (this.tabBar) {
          this.tabBar.render(false);
        }
      },
      onCommit: (id) => {
        this.onSwitchCommit(id);
      },
      onFailure: (reason) => {
        if (reason === "unconfirmed" || reason === "switch-timeout") {
          return;
        }
        (0, import_siyuan3.showMessage)(this.L.switchFailed, 5e3, "error");
        this.openManager(this.store.activeId);
      },
      requestRefresh: () => {
        void this.refreshNow();
      },
      warn: (key, ...args) => this.warn(key, ...args)
    });
    this.buildLabels();
    await this.loadState();
  }
  onLayoutReady() {
    if (this.destroyed) {
      return;
    }
    this.buildLabels();
    if (this.tabBar) {
      this.tabBar.updateActions();
      this.tabBar.render(true);
    }
    this.startObserver();
    this.ensureTabBar();
    this.bindHotkeys();
    this.startPanelWait();
  }
  onunload() {
    this.destroyed = true;
    if (this.panelWaitTimer) {
      window.clearTimeout(this.panelWaitTimer);
      this.panelWaitTimer = 0;
    }
    if (this.ensureTimer) {
      window.clearTimeout(this.ensureTimer);
      this.ensureTimer = 0;
    }
    if (this.saveTimer) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = 0;
      void this.flushSave();
    }
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    if (this.closedWatchTimer) {
      window.clearTimeout(this.closedWatchTimer);
      this.closedWatchTimer = 0;
    }
    this.closedWatchUntil = 0;
    if (this.tabBar) {
      this.tabBar.destroy();
      this.tabBar = null;
    }
    if (this.findBar) {
      const bar = this.findBar;
      this.findBar = null;
      bar.destroy();
    }
    if (this.contentIndex) {
      this.contentIndex.dispose();
      this.contentIndex = null;
    }
    this.unbindHotkeys();
  }
  isAlive() {
    return !this.destroyed;
  }
  /* ---------- 文案与版本 ---------- */
  buildLabels() {
    const i18n = this.i18n && typeof this.i18n === "object" ? this.i18n : {};
    const labels = {};
    for (const key of Object.keys(FALLBACK_LABELS)) {
      const value = i18n[key];
      labels[key] = typeof value === "string" && value ? value : FALLBACK_LABELS[key];
    }
    this.L = labels;
    this.version = PLUGIN_VERSION;
  }
  kernelVersion() {
    try {
      const config = window.siyuan && window.siyuan.config;
      return config && config.system && config.system.kernelVersion || "";
    } catch (error) {
      return "";
    }
  }
  /* ---------- 警告：类别 + 当前详情 ---------- */
  /**
   * 0.2.x 把错误码/页数拼进 key，同一类故障换个数字就重新提示一次，
   * 而且旧 key 永远清不掉。这里改成「类别进 key，详情进状态」，
   * 恢复时按类别一次性清理。
   */
  warn(category, ...args) {
    this.warnDetails = this.warnDetails || /* @__PURE__ */ new Map();
    this.warnDetails.set(category, args.join(" "));
    if (!this.warnedCategories) {
      this.warnedCategories = /* @__PURE__ */ new Set();
    }
    if (!this.warnedCategories.has(category)) {
      this.warnedCategories.add(category);
      console.warn("[agent-tabs]", category, ...args);
    }
  }
  clearWarn(category) {
    if (this.warnedCategories) {
      this.warnedCategories.delete(category);
    }
    if (this.warnDetails) {
      this.warnDetails.delete(category);
    }
  }
  clearAllWarn() {
    this.warnedCategories = /* @__PURE__ */ new Set();
    this.warnDetails = /* @__PURE__ */ new Map();
  }
  /* ---------- 持久化 ---------- */
  async loadState() {
    try {
      const data = await this.storage.load();
      this.settings = data.settings;
      this.state.pins = data.pins;
      this.state.openTabs = data.openTabs;
      this.state.activeTabId = data.activeTabId;
      this.state.initialized = data.initialized;
      this.state.compatNotices = data.compatNotices && typeof data.compatNotices === "object" ? data.compatNotices : {};
      this.store.restoreUnread(data.unread);
    } catch (error) {
      this.store.saveError = "读取设置失败：" + String(error && error.message ? error.message : error);
      console.warn("[agent-tabs] load state failed:", error);
    }
  }
  snapshot() {
    return {
      settings: this.settings,
      pins: this.state.pins,
      openTabs: this.state.openTabs,
      activeTabId: this.state.activeTabId,
      initialized: this.state.initialized,
      unread: this.store.unreadSnapshot(),
      compatNotices: this.state.compatNotices || {}
    };
  }
  /**
   * 保存。必须 await saveData：0.2.x 用同步 try/catch 只兜得住「调用即抛」，
   * 异步拒绝会变成未处理的 Promise rejection，而且用户完全看不到失败。
   */
  persist() {
    const chain = this.saveChain.then(async () => {
      try {
        await this.storage.save(this.snapshot());
        this.store.saveError = "";
        return true;
      } catch (error) {
        this.store.saveError = String(error && error.message ? error.message : error);
        console.warn("[agent-tabs] save state failed:", error);
        return false;
      }
    });
    this.saveChain = chain.catch(() => false);
    return chain;
  }
  /**
   * 高频状态防抖保存；关键操作（关闭、固定、标已读）直接同步落盘。
   */
  queueSave(immediate) {
    if (this.destroyed) {
      return;
    }
    if (immediate) {
      if (this.saveTimer) {
        window.clearTimeout(this.saveTimer);
        this.saveTimer = 0;
      }
      void this.persist();
      return;
    }
    if (this.saveTimer) {
      return;
    }
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = 0;
      void this.persist();
    }, SAVE_DEBOUNCE);
  }
  async flushSave() {
    await this.persist();
  }
  markInitialized() {
    if (!this.state.initialized) {
      this.state.initialized = true;
      this.queueSave();
    }
  }
  /**
   * 关闭重启恢复：用户或原生已经自己切换过了。
   *
   * 恢复的目标是「上次停在的那个页签」。一旦有人手动切到别处，
   * 再去按磁盘上的旧记录切回来就是跟用户抢控制权，所以这里一次性关死。
   */
  markRestored() {
    restoreStateOf(this).done = true;
  }
  /* ---------- 页签集合 ---------- */
  isPinned(id) {
    return this.state.pins.includes(id);
  }
  removePin(id) {
    const index = this.state.pins.indexOf(id);
    if (index >= 0) {
      this.state.pins.splice(index, 1);
      return true;
    }
    return false;
  }
  addPin(id) {
    if (!this.state.pins.includes(id)) {
      this.state.pins.push(id);
      return true;
    }
    return false;
  }
  isOpen(id) {
    return this.state.openTabs.includes(id);
  }
  openTab(id, explicit) {
    if (explicit) {
      this.forgetClosedTab(id);
    }
    if (!this.isOpen(id)) {
      this.state.openTabs.push(id);
    }
    this.setActiveTab(id);
  }
  /** 标记一个页签已关闭：同步、迟到提交和恢复都不得自动把它加回来。 */
  markClosedTab(id) {
    if (!(this.closedTabIds instanceof Set)) {
      this.closedTabIds = /* @__PURE__ */ new Set();
    }
    this.closedTabIds.add(id);
  }
  isClosedTab(id) {
    return !!(id && this.closedTabIds instanceof Set && this.closedTabIds.has(id));
  }
  forgetClosedTab(id) {
    if (this.closedTabIds instanceof Set) {
      this.closedTabIds.delete(id);
    }
  }
  /**
   * 记住「当前停在哪个页签」。
   *
   * 只为了重启后知道先恢复哪一个：openTabs 只保序，不保「停在哪」。
   * 不写盘也不发通知，保存交给调用方原来的 queueSave。
   */
  setActiveTab(id) {
    const next = String(id || "");
    if (this.state.activeTabId === next) {
      return false;
    }
    this.state.activeTabId = next;
    return true;
  }
  closeTab(id) {
    const index = this.state.openTabs.indexOf(id);
    if (index < 0) {
      return false;
    }
    this.state.openTabs.splice(index, 1);
    this.markClosedTab(id);
    if (this.state.activeTabId === id) {
      this.state.activeTabId = "";
    }
    return true;
  }
  /**
   * 原生面板当前真正显示的会话 id：原生实例优先（正文/滚动区由它驱动），
   * 拿不到实例时退回插件活动页签，最后才看同步确认的 activeId。
   */
  currentDisplayedId() {
    if (this.adapter && typeof this.adapter.instanceSessionId === "function") {
      const nativeId = this.adapter.instanceSessionId();
      if (nativeId) {
        return nativeId;
      }
    }
    return this.state.activeTabId || this.store.activeId || "";
  }
  /**
   * 本次关闭的标签里，是否有正在显示（或插件仍认作活动）的会话。
   * 非当前标签关闭时返回空串，调用方据此保持当前会话不动。
   */
  displayedClosedId(closedIds) {
    const ids = new Set(closedIds);
    const displayed = this.currentDisplayedId();
    if (displayed && ids.has(displayed)) {
      return displayed;
    }
    if (!displayed) {
      const active = this.store.activeId;
      if (active && ids.has(active)) {
        return active;
      }
    }
    return "";
  }
  /**
   * 切换协调器确认切换后提交活动标签。
   * 切换在飞时目标标签被关掉的情况下，迟到的提交绝不能把标签加回来；
   * 当前内容还在已关闭会话上就重新选一个仍打开的标签，否则回空状态。
   */
  onSwitchCommit(id) {
    if (!this.isOpen(id)) {
      this.handleClosedActive(id);
      return false;
    }
    this.openTab(id);
    this.markRestored();
    this.queueSave(true);
    if (this.tabBar) {
      this.tabBar.render(true);
    }
    return true;
  }
  /**
   * 同步/迟到提交发现原生仍停在已关闭的会话上：不要把它加回页签，
   * 清掉指向它的活动记录，并切到仍打开的优先目标（待切换目标、当前页签、首个页签）。
   * 一个打开的页签都没有时回到原生空状态。
   */
  handleClosedActive(closedId) {
    if (!this.isAlive() || this.emptyResetting) {
      return false;
    }
    const remaining = this.tabBar ? this.tabBar.computeTabs() : this.store.sessions.filter((session) => this.isOpen(session.id));
    const store = this.store;
    if (store.lastKnownSessionId === closedId) {
      store.lastKnownSessionId = "";
    }
    if (store.activeId === closedId) {
      store.activeId = "";
    }
    if (store.pendingSwitchId === closedId) {
      store.cancelSwitch();
    }
    if (remaining.length === 0) {
      void this.resetToEmptyState();
      return false;
    }
    const pending = store.pendingSwitchId;
    let target = "";
    if (pending && pending !== closedId && this.isOpen(pending)) {
      target = pending;
    }
    if (!target && this.state.activeTabId && this.state.activeTabId !== closedId && this.isOpen(this.state.activeTabId)) {
      target = this.state.activeTabId;
    }
    if (!target) {
      target = remaining[0].id;
    }
    const current = this.coordinator && this.coordinator.current;
    if (current && current.id === target) {
      return false;
    }
    void this.switchTo(target).then((ok) => {
      if (!ok && this.isAlive()) {
        void this.resetToEmptyState();
      }
    });
    return true;
  }
  /**
   * 关闭当前页签时，原生切换尚未完成，但选中态不应停在已消失的页签上。
   * 先把活动页签和 store 的 activeId 预落到相邻目标，让高亮立即跟上；
   * pending 保留给协调器跟踪，原生确认或失败后再由 commit/reset 收尾。
   */
  previewClosingTarget(id) {
    if (!id || !this.isOpen(id)) {
      return false;
    }
    this.state.activeTabId = id;
    if (this.store && typeof this.store.previewActive === "function") {
      this.store.previewActive(id);
    }
    if (this.tabBar) {
      this.tabBar.render(false);
    }
    return true;
  }
  /**
   * 关闭页签后短时间高频核对原生面板。
   * 原生切换可能串行排队，在关闭之后才落到被关闭的会话上；
   * 同时原生 sessionId 往往先于正文渲染完成，提前核对也能立刻提交活动标签，
   * 不必等 250/750/1500/3000ms 的固定阶梯。
   */
  watchClosedTabs() {
    if (!this.isAlive()) {
      return;
    }
    this.closedWatchUntil = Date.now() + CLOSED_WATCH_WINDOW;
    if (this.closedWatchTimer) {
      return;
    }
    const schedule = typeof window !== "undefined" && typeof window.setTimeout === "function" ? window.setTimeout.bind(window) : setTimeout;
    const tick = () => {
      this.closedWatchTimer = 0;
      if (!this.isAlive() || Date.now() >= this.closedWatchUntil) {
        return;
      }
      if (this.tabBar && typeof this.tabBar.resolveActive === "function" && !this.emptyResetting) {
        try {
          this.tabBar.resolveActive();
        } catch (error) {
          this.warn("closed-watch", "关闭后核对当前会话失败：" + String(error && error.message || error));
        }
      }
      if (!this.isAlive() || Date.now() >= this.closedWatchUntil) {
        return;
      }
      this.closedWatchTimer = schedule(tick, CLOSED_WATCH_INTERVAL);
      if (this.closedWatchTimer && typeof this.closedWatchTimer.unref === "function") {
        this.closedWatchTimer.unref();
      }
    };
    this.closedWatchTimer = schedule(tick, CLOSED_WATCH_INTERVAL);
    if (this.closedWatchTimer && typeof this.closedWatchTimer.unref === "function") {
      this.closedWatchTimer.unref();
    }
  }
  /**
   * 关闭页签后，如果被关掉的正是当前显示的会话，就把原生面板也切走：
   * 还有打开的页签就切到相邻页签（优先右侧，末尾回退左侧）；
   * 一个都不剩就回到原生新会话空状态，避免已关闭会话继续留在正文和滚动区里。
   * 关闭的是非当前页签时不动当前会话。
   */
  settleClosedTabs(closedIds, tabsBefore, anchorId) {
    if (!this.isAlive() || !Array.isArray(closedIds) || closedIds.length === 0) {
      return;
    }
    this.watchClosedTabs();
    const closed = new Set(closedIds);
    const pending = this.store.pendingSwitchId;
    const pendingClosed = !!pending && closed.has(pending);
    if (pendingClosed && this.coordinator && typeof this.coordinator.invalidate === "function") {
      this.coordinator.invalidate();
    }
    const remaining = this.tabBar ? this.tabBar.computeTabs() : this.store.sessions.filter((session) => this.isOpen(session.id));
    if (remaining.length === 0) {
      void this.resetToEmptyState();
      return;
    }
    let anchor = anchorId || this.displayedClosedId(closedIds);
    if (!anchor && pendingClosed) {
      const displayed = this.currentDisplayedId();
      const stillOpen = !!displayed && remaining.some((session) => session.id === displayed);
      if (!stillOpen) {
        anchor = pending;
      }
    }
    if (!anchor) {
      return;
    }
    const previous = Array.isArray(tabsBefore) ? tabsBefore : [];
    const index = previous.findIndex((session) => session.id === anchor);
    const targetIndex = index < 0 ? 0 : Math.max(0, Math.min(index, remaining.length - 1));
    const target = remaining[targetIndex];
    if (!target) {
      return;
    }
    this.previewClosingTarget(target.id);
    void this.switchTo(target.id).then((ok) => {
      if (!ok && this.isAlive()) {
        void this.resetToEmptyState();
      }
    });
  }
  /**
   * 没有可显示的页签时回到原生新会话空状态。
   * 先让原生面板完成清空，成功后才清插件侧活动会话，避免同步周期把刚关闭的会话
   * 又从原生 sessionId 认回来。等待期间设 emptyResetting 守卫，刷新/恢复不得
   * 再把旧页签认回来；同时作废在飞的切换，防止迟到提交重开已关闭标签。
   */
  resetToEmptyState() {
    if (!this.isAlive()) {
      return Promise.resolve(false);
    }
    if (this.emptyResetPromise) {
      return this.emptyResetPromise;
    }
    this.emptyResetting = true;
    const tabsAtStart = this.state.openTabs.slice();
    if (this.coordinator && typeof this.coordinator.invalidate === "function") {
      this.coordinator.invalidate();
    }
    this.emptyResetPromise = (async () => {
      let ok = false;
      try {
        ok = await this.adapter.openEmptyState();
      } catch (error) {
        this.warn("empty-state", "回到空状态失败：" + String(error && error.message || error));
      }
      if (!this.isAlive() || !ok) {
        return false;
      }
      if (this.state.openTabs.some((id) => !tabsAtStart.includes(id))) {
        return false;
      }
      if (typeof this.store.resetActive === "function") {
        this.store.resetActive();
      }
      if (this.state.activeTabId) {
        this.setActiveTab("");
      }
      if (this.tabBar) {
        this.tabBar.render(true);
      }
      this.queueSave(true);
      return true;
    })().finally(() => {
      this.emptyResetting = false;
      this.emptyResetPromise = null;
    });
    return this.emptyResetPromise;
  }
  /**
   * 完整同步里已经不存在的会话：页签与固定记录一并清掉。
   */
  dropSessions(ids) {
    if (!Array.isArray(ids) || ids.length === 0) {
      return;
    }
    for (const id of ids) {
      this.closeTab(id);
      this.removePin(id);
      this.store.markRead(id);
    }
    this.queueSave();
  }
  reorderTabs(dragId, targetId, before) {
    const tabs = this.state.openTabs;
    const from = tabs.indexOf(dragId);
    const to = tabs.indexOf(targetId);
    if (from < 0 || to < 0 || from === to) {
      return;
    }
    tabs.splice(from, 1);
    const targetIndex = tabs.indexOf(targetId);
    tabs.splice(before ? targetIndex : targetIndex + 1, 0, dragId);
  }
  /* ---------- 面板与标签栏 ---------- */
  panelElement() {
    return document.querySelector(PANEL_SELECTOR);
  }
  startObserver() {
    if (this.observer) {
      return;
    }
    this.observer = new MutationObserver(() => {
      if (this.destroyed) {
        return;
      }
      if (this.tabBar && this.tabBar.mounted()) {
        return;
      }
      const now = Date.now();
      if (now - this.lastObserveAt < OBSERVE_THROTTLE) {
        return;
      }
      this.lastObserveAt = now;
      this.scheduleEnsure();
    });
    this.observer.observe(document.body, { childList: true, subtree: true });
  }
  scheduleEnsure() {
    if (this.ensureTimer || this.destroyed) {
      return;
    }
    this.ensureTimer = window.setTimeout(() => {
      this.ensureTimer = 0;
      this.ensureTabBar();
    }, ENSURE_DELAY);
  }
  ensureTabBar() {
    if (this.destroyed) {
      return;
    }
    const panel = this.panelElement();
    if (!panel) {
      if (this.tabBar) {
        this.tabBar.destroy();
        this.tabBar = null;
        this.adapter.resetCache();
      }
      this.ensureRetry = 0;
      return;
    }
    if (this.tabBar && this.tabBar.mounted()) {
      if (this.tabBar.panel !== panel) {
        this.tabBar.destroy();
        this.tabBar = null;
        this.adapter.resetCache();
      } else {
        return;
      }
    }
    if (this.tabBar && !this.tabBar.mounted()) {
      this.tabBar.destroy();
      this.tabBar = null;
    }
    if (this.panelWaitTimer) {
      window.clearTimeout(this.panelWaitTimer);
      this.panelWaitTimer = 0;
    }
    const bar = new TabBar(this.tabContext(panel));
    try {
      if (bar.mount()) {
        this.tabBar = bar;
        this.ensureRetry = 0;
        this.maybeNotifyGuide();
      } else {
        bar.destroy();
        this.retryEnsure();
      }
    } catch (error) {
      bar.destroy();
      console.warn("[agent-tabs] mount tab bar failed:", error);
      this.retryEnsure();
    }
  }
  retryEnsure() {
    this.ensureRetry += 1;
    if (this.ensureRetry > MAX_RETRY) {
      console.warn("[agent-tabs] tab bar mount retries exceeded:", this.ensureRetry);
      this.showCompatibilityNotice("mount-failed");
      return;
    }
    window.setTimeout(() => {
      if (!this.destroyed) {
        this.ensureTabBar();
      }
    }, Math.min(400 * this.ensureRetry, 3e3));
  }
  /** 面板迟迟不出现时，等待超时后给出一次按思源版本去重的提示（M4）。 */
  startPanelWait() {
    if (this.panelWaitTimer || this.destroyed) {
      return;
    }
    this.panelWaitTimer = window.setTimeout(() => {
      this.panelWaitTimer = 0;
      if (this.destroyed || this.tabBar || this.panelElement()) {
        return;
      }
      this.showCompatibilityNotice("panel-missing");
    }, PANEL_WAIT_MS);
  }
  /**
   * 兼容性失配提示：每个思源版本只出现一次，非阻断，指向设置页的
   * 「检查兼容性」与诊断复制入口。
   */
  showCompatibilityNotice(reason) {
    if (this.destroyed) {
      return false;
    }
    const version = this.kernelVersion() || "unknown";
    this.state.compatNotices = this.state.compatNotices || {};
    if (this.state.compatNotices[version]) {
      return false;
    }
    this.state.compatNotices[version] = true;
    this.queueSave(true);
    const text = reason === "panel-missing" ? this.L.compatNoticePanelMissing : this.L.compatNoticeMount;
    (0, import_siyuan3.showMessage)(text, 9e3, "error");
    console.warn("[agent-tabs] compatibility notice:", reason, "SiYuan version:", version);
    return true;
  }
  /** 首次挂载且窗口可见时，对尚未授权的默认系统通知方式给一次非模态引导（M1）。 */
  maybeNotifyGuide() {
    if (!this.isAlive() || this.settings.notifyGuideSeen || this.settings.completionNotify !== "system") {
      return false;
    }
    if (systemNotifyPermission() !== "default") {
      return false;
    }
    const panel = this.panelElement();
    const visible = typeof document === "undefined" || !document.visibilityState || document.visibilityState === "visible";
    if (!panel || panel.clientWidth === 0 || !visible) {
      return false;
    }
    this.settings.notifyGuideSeen = true;
    (0, import_siyuan3.showMessage)(this.L.notifyGuideOnce, 8e3);
    this.queueSave(true);
    return true;
  }
  tabContext(panel) {
    return {
      plugin: this,
      store: this.store,
      panel,
      adapter: this.adapter,
      coordinator: this.coordinator,
      repository: this.repository,
      warn: (category, ...args) => this.warn(category, ...args),
      clearWarn: (category) => this.clearWarn(category),
      onSynced: () => this.afterSync(),
      switchTo: (id) => this.switchTo(id),
      createSession: () => this.createSession(),
      openMoreMenu: (anchor, activeId) => this.openMoreMenu(anchor, activeId),
      openPicker: () => this.openPicker(),
      openCompactMenu: (anchor) => this.openCompactMenu(anchor),
      openTabMenu: (id, event) => this.openTabMenu(id, event)
    };
  }
  /* ---------- 刷新 ---------- */
  /**
   * 立刻同步一轮，返回本轮结果 {status, code, total, complete, at}。
   *
   * 返回值给查找器的「重新加载」用：那边要等这一轮真跑完才重绘，
   * 0.3.1 用固定 400ms 定时器猜结束时间，慢请求时会显示旧数据。
   * 拿不到标签栏时返回 aborted/error，不把「什么都没做」当成成功。
   */
  async refreshNow() {
    if (this.destroyed || !this.tabBar) {
      return { status: "aborted", code: 0, total: 0, complete: false, at: Date.now() };
    }
    const result = await this.tabBar.refresh();
    if (!this.destroyed) {
      this.tabBar.schedule();
    }
    if (result && result.status) {
      return result;
    }
    return { status: "error", code: 0, total: 0, complete: false, at: Date.now() };
  }
  /**
   * 一轮同步结束后处理「完成提醒」。
   *
   * 先把本轮完成的会话取走再判断开关：关掉提醒时也要清掉记录，
   * 否则以后重新打开会把很久以前完成的会话一次性提醒出来。
   * - off：不提醒；
   * - system：后台（页面隐藏或面板不可见）发系统通知，发送失败回退思源内提示；
   *   前台只用思源内提示，避免用户正看着时再弹一次系统通知；
   * - toast：只用思源内提示。
   */
  afterSync() {
    const fresh = this.store.takeCompleted();
    if (fresh.length === 0) {
      return;
    }
    const mode = COMPLETION_NOTIFY_MODES.includes(this.settings.completionNotify) ? this.settings.completionNotify : DEFAULT_SETTINGS.completionNotify;
    if (mode === "off") {
      return;
    }
    const foreground = this.tabBar && typeof this.tabBar.isForeground === "function" ? this.tabBar.isForeground() : typeof document !== "undefined" && document.visibilityState === "visible";
    for (const id of fresh) {
      if (id === this.store.activeId) {
        continue;
      }
      const session = this.store.get(id);
      if (!session) {
        continue;
      }
      const text = this.L.completedToast.replace("${title}", session.title || this.L.untitled);
      if (mode === "system" && !foreground) {
        const shown = showSystemNotification({
          title: "Agent Session Tabs",
          body: text,
          tag: "agent-tabs-" + id,
          onClick: () => {
            void this.switchTo(id);
          }
        });
        if (shown) {
          continue;
        }
        const permission = systemNotifyPermission();
        const reason = permission === "unsupported" ? "unsupported" : permission === "denied" ? "denied" : permission === "default" ? "default" : "sendFailed";
        this.lastNotifyFallback = { reason, at: Date.now() };
        if (typeof this.warn === "function") {
          this.warn("notify-fallback", "system notification fallback:", reason);
        }
      }
      (0, import_siyuan3.showMessage)(text, 4e3);
    }
  }
  /* ---------- 切换 ---------- */
  switchTo(id) {
    return this.coordinator.switchTo(id);
  }
  createSession() {
    if (!this.isAlive()) {
      return;
    }
    const instance = this.adapter.findInstance();
    const panel = this.panelElement();
    if (!panel) {
      (0, import_siyuan3.showMessage)(this.L.panelNotOpen, 4e3, "error");
      return;
    }
    this.adapter.clickNewSession();
    this.store.activeId = "";
    this.store.lastKnownSessionId = "";
    this.store.clearPending();
    if (this.tabBar) {
      window.setTimeout(() => {
        if (this.destroyed) {
          return;
        }
        this.tabBar.render(true);
        void this.refreshNow();
      }, 300);
    }
    if (!instance) {
      this.warn("create-no-instance", "新建会话后没有找到面板实例，等待下一轮同步校准");
    }
  }
  /* ---------- 菜单 ---------- */
  /** 当前显示的会话（只有在会话列表中且非空时才算）。 */
  currentSessionId() {
    const id = this.store.activeId;
    return id && this.store.has(id) ? id : "";
  }
  /** 某动作当前生效的键位文本；总开关关闭返回空串。 */
  shortcutFor(setting) {
    if (!this.settings.hotkeys) {
      return "";
    }
    const raw = this.settings[setting];
    if (raw === "") {
      return "";
    }
    const normalized = normalizeHotkey(raw);
    if (normalized) {
      return normalized;
    }
    const definition = HOTKEY_DEFINITIONS.find((item) => item.setting === setting);
    return definition ? definition.defaultBinding : "";
  }
  withShortcut(label, setting) {
    const binding = this.shortcutFor(setting);
    return binding ? label + " (" + binding + ")" : label;
  }
  openCompactMenu(anchor) {
    const L = this.L;
    if (!this.tabBar) {
      return;
    }
    const tabs = this.tabBar.computeTabs();
    const menu = new import_siyuan3.Menu("agent-tabs-compact");
    for (const session of tabs) {
      const title = session.title || L.untitled;
      const unread = this.store.isUnread(session.id);
      const prefix = session.agentRunning ? "● " : unread ? "✓ " : "";
      menu.addItem({
        icon: this.tabBar.isPinnedTab(session) ? "iconPin" : void 0,
        label: escapeHtml(prefix + title),
        current: session.id === this.store.activeId,
        click: () => void this.switchTo(session.id)
      });
    }
    menu.addSeparator();
    if (this.currentSessionId() && !this.isOpen(this.currentSessionId())) {
      menu.addItem({
        icon: "iconAdd",
        label: L.joinCurrentMenu,
        click: () => this.joinCurrentTab()
      });
    }
    menu.addItem({
      icon: "iconAdd",
      label: this.withShortcut(L.newSession, "hotkeyNewSession"),
      click: () => this.createSession()
    });
    menu.addItem({
      icon: "iconSearch",
      label: L.picker,
      click: () => this.openPicker()
    });
    menu.addItem({
      icon: "iconFolderClock",
      label: L.openInManager,
      click: () => this.openManager(this.store.activeId)
    });
    menu.addItem({
      icon: "iconUndo",
      label: this.withShortcut(L.reopenClosed, "hotkeyReopenClosed"),
      disabled: !this.canUndoClose(),
      click: () => {
        this.undoClose();
      }
    });
    menu.addItem({
      icon: "iconInfo",
      label: L.hotkeyHelp,
      click: () => this.openHotkeyHelp()
    });
    menu.addItem({
      icon: "iconSettings",
      label: L.settings,
      click: () => this.openSettings()
    });
    openMenuAt(menu, anchor);
  }
  openMoreMenu(anchor) {
    const L = this.L;
    const menu = new import_siyuan3.Menu("agent-tabs-more");
    menu.addItem({
      icon: "iconSearch",
      label: L.picker,
      click: () => this.openPicker()
    });
    menu.addItem({
      // 和上面「查找会话」的 iconSearch 区分开：那是跨会话找标题，
      // 这个是钻进当前会话正文里定位。iconZoomIn 放大镜带加号，
      // 两个入口一眼能分辨。
      icon: "iconZoomIn",
      label: L.findInSession,
      click: () => void this.openFindFromMenu()
    });
    menu.addItem({
      icon: "iconRefresh",
      label: L.refreshNow,
      click: () => void this.refreshFromMenu()
    });
    if (this.store.unreadCount() > 0) {
      menu.addItem({
        icon: "iconCheck",
        label: L.markAllRead,
        click: () => this.markAllRead()
      });
    }
    menu.addSeparator();
    const currentId = this.currentSessionId();
    menu.addItem({
      icon: "iconAdd",
      label: L.joinCurrentMenu,
      disabled: !currentId || this.isOpen(currentId),
      click: () => this.joinCurrentTab()
    });
    menu.addItem({
      icon: "iconUndo",
      label: this.withShortcut(L.reopenClosed, "hotkeyReopenClosed"),
      disabled: !this.canUndoClose(),
      click: () => {
        this.undoClose();
      }
    });
    menu.addItem({
      icon: "iconInfo",
      label: L.hotkeyHelp,
      click: () => this.openHotkeyHelp()
    });
    menu.addSeparator();
    menu.addItem({
      icon: "iconFolderClock",
      label: L.openInManager,
      click: () => this.openManager(this.store.activeId)
    });
    menu.addItem({
      icon: "iconSettings",
      label: L.settings,
      click: () => this.openSettings()
    });
    openMenuAt(menu, anchor);
  }
  /** 快捷键帮助浮层（O2）：列出当前键位、关闭状态与忽略规则。 */
  openHotkeyHelp() {
    const L = this.L;
    const rows = HOTKEY_DEFINITIONS.map((definition) => {
      const label = definition.labelKey === "hotkeyJump" ? L.hotkeyJump.replace("${n}", String(definition.jumpIndex)) : L[definition.labelKey];
      const binding = this.settings.hotkeys ? this.shortcutFor(definition.setting) || L.hotkeyNoBinding : L.hotkeyOff;
      return "<tr><td>" + escapeHtml(label) + "</td><td><code>" + escapeHtml(binding) + "</code></td></tr>";
    }).join("");
    const disabled = this.settings.hotkeys ? "" : '<p class="agent-tabs__help-warn">' + escapeHtml(L.hotkeyHelpDisabled) + "</p>";
    const html = '<div class="agent-tabs__help">' + disabled + '<table class="agent-tabs__help-table"><tbody>' + rows + '</tbody></table><p class="agent-tabs__help-note">' + escapeHtml(L.hotkeyHelpRules) + '</p><p class="agent-tabs__help-note">' + escapeHtml(L.hotkeyHelpRelation) + '</p><div class="agent-tabs__settings-actions"><button class="b3-button b3-button--cancel" data-action="hotkey-help-close">' + escapeHtml(L.hotkeyHelpClose) + "</button></div></div>";
    const dialog = new import_siyuan3.Dialog({
      title: L.hotkeyHelpTitle,
      width: "560px",
      content: html
    });
    const close = dialog.element.querySelector('[data-action="hotkey-help-close"]');
    if (close) {
      close.addEventListener("click", () => dialog.destroy());
    }
  }
  openTabMenu(id, event) {
    if (!id || !this.tabBar) {
      return;
    }
    const L = this.L;
    const tabs = this.tabBar.computeTabs();
    const session = tabs.find((item) => item.id === id) || this.store.get(id);
    const pinned = !!session && this.tabBar.isPinnedTab(session);
    const index = tabs.findIndex((item) => item.id === id);
    const unread = this.store.isUnread(id);
    const menu = new import_siyuan3.Menu("agent-tabs-item");
    menu.addItem({
      icon: pinned ? "iconUnpin" : "iconPin",
      label: this.withShortcut(pinned ? L.unpin : L.pin, "hotkeyPinCurrent"),
      click: () => void this.togglePin(id)
    });
    if (unread) {
      menu.addItem({
        icon: "iconCheck",
        label: L.markRead,
        click: () => {
          this.store.markRead(id);
          this.queueSave(true);
          if (this.tabBar) {
            this.tabBar.render(true);
          }
        }
      });
    }
    menu.addItem({
      icon: "iconEdit",
      label: L.rename,
      click: () => void this.nativeAction(id, "rename")
    });
    menu.addSeparator();
    menu.addItem({
      icon: "iconClose",
      label: L.closeLeft,
      disabled: index <= 0,
      click: () => this.closeSiblings(id, "left")
    });
    menu.addItem({
      icon: "iconClose",
      label: L.closeRight,
      disabled: index < 0 || index >= tabs.length - 1,
      click: () => this.closeSiblings(id, "right")
    });
    menu.addItem({
      icon: "iconClose",
      label: L.closeOthers,
      disabled: tabs.length <= 1,
      click: () => this.closeSiblings(id, "others")
    });
    menu.addItem({
      icon: "iconClose",
      label: L.closeAll,
      disabled: tabs.length === 0,
      click: () => this.closeSiblings(id, "all")
    });
    menu.addItem({
      icon: "iconClose",
      label: this.withShortcut(L.close, "hotkeyCloseCurrent"),
      click: () => this.closeTabById(id)
    });
    menu.addSeparator();
    menu.addItem({
      icon: "iconUndo",
      label: this.withShortcut(L.reopenClosed, "hotkeyReopenClosed"),
      disabled: !this.canUndoClose(),
      click: () => {
        this.undoClose();
      }
    });
    menu.addItem({
      icon: "iconFolderClock",
      label: L.openInManager,
      click: () => this.openManager(id)
    });
    menu.addItem({
      icon: "iconTrashcan",
      label: L.remove,
      click: () => this.confirmDelete(id)
    });
    menu.open({ x: event.clientX, y: event.clientY });
  }
  /* ---------- 固定 ---------- */
  /**
   * 固定切换统一使用思源原生置顶状态为唯一事实来源（M5 实机复现裁决）。
   * 固定与取消固定都调用原生 setPinned 并串行化；失败时本地不动并刷新核实。
   * 0.5.0 之前的插件本地 pins 仅作为降级兼容镜像同步，不再独立决定页签的固定状态。
   */
  async togglePin(id) {
    if (!id) {
      return;
    }
    const previous = this.pinLocks.get(id) || Promise.resolve();
    const task = previous.then(() => this.runTogglePin(id)).catch((error) => {
      console.warn("[agent-tabs] toggle pin failed:", error);
      return false;
    });
    this.pinLocks.set(id, task);
    const result = await task;
    if (this.pinLocks.get(id) === task) {
      this.pinLocks.delete(id);
    }
    return result;
  }
  async runTogglePin(id) {
    const session = this.store.get(id);
    const nativePinned = !!(session && session.pinnedAt > 0);
    const target = !nativePinned;
    const response = await this.requester(API + "/setPinned", { id, pinned: target });
    if (!response || !response.ok) {
      (0, import_siyuan3.showMessage)(this.L.pinFailed, 4e3, "error");
      void this.refreshNow();
      return false;
    }
    if (session) {
      session.pinnedAt = target ? Date.now() : 0;
    }
    if (target) {
      this.addPin(id);
    } else {
      this.removePin(id);
    }
    this.queueSave(true);
    if (this.tabBar) {
      this.tabBar.render(true);
    }
    void this.refreshNow();
    return true;
  }
  /* ---------- 关闭 ---------- */
  /* ---------- 关闭与撤销 ---------- */
  /** 记录一次关闭操作的页签快照（含关闭前在 openTabs 中的原始下标）。 */
  recordClosedBatch(ids) {
    if (!Array.isArray(ids) || ids.length === 0) {
      return;
    }
    const wanted = new Set(ids);
    const items = [];
    this.state.openTabs.forEach((id, index) => {
      if (wanted.has(id)) {
        items.push({ id, index });
      }
    });
    if (items.length === 0) {
      return;
    }
    if (!Array.isArray(this.recentClosed)) {
      this.recentClosed = [];
    }
    this.recentClosed.push({ items, at: Date.now() });
    while (this.recentClosed.length > RECENT_CLOSED_LIMIT) {
      this.recentClosed.shift();
    }
  }
  canUndoClose() {
    return Array.isArray(this.recentClosed) && this.recentClosed.length > 0;
  }
  /**
   * 撤销最近一次关闭：只恢复页签（按关闭前的相对位置），不切换会话、
   * 不重新请求会话，也不新增重复页签。关闭左右/其他/全部是一整个撤销单元。
   */
  undoClose() {
    if (!this.canUndoClose()) {
      return false;
    }
    const batch = this.recentClosed.pop();
    const items = (batch && Array.isArray(batch.items) ? batch.items : []).slice().sort((a, b) => a.index - b.index);
    let restored = 0;
    for (const item of items) {
      if (!item || typeof item.id !== "string" || this.isOpen(item.id)) {
        continue;
      }
      if (!this.store.has(item.id)) {
        continue;
      }
      const index = Math.min(Math.max(Number(item.index) || 0, 0), this.state.openTabs.length);
      this.state.openTabs.splice(index, 0, item.id);
      this.forgetClosedTab(item.id);
      restored += 1;
    }
    if (restored > 0) {
      this.queueSave(true);
      if (this.tabBar) {
        this.tabBar.render(true);
      }
      (0, import_siyuan3.showMessage)(this.L.reopenedCount.replace("${count}", String(restored)), 2e3);
      return true;
    }
    return false;
  }
  /**
   * 把当前显示的会话重新加入标签栏（M3）：不改变当前会话，
   * 若它已在标签栏则只校正激活页签，不产生重复页签。
   */
  joinCurrentTab() {
    const id = this.store.activeId;
    if (!id || !this.store.has(id)) {
      return false;
    }
    const added = !this.isOpen(id);
    if (added) {
      this.openTab(id, true);
    } else {
      this.setActiveTab(id);
    }
    this.queueSave(true);
    if (this.tabBar) {
      this.tabBar.render(true);
    }
    if (added) {
      (0, import_siyuan3.showMessage)(this.L.joinedCurrent, 2e3);
    }
    return added;
  }
  closeTabById(id) {
    if (!id || !this.isOpen(id)) {
      return;
    }
    const anchorId = this.displayedClosedId([id]);
    const tabsBefore = this.tabBar ? this.tabBar.computeTabs() : [];
    this.recordClosedBatch([id]);
    if (this.closeTab(id)) {
      this.store.markRead(id);
      this.queueSave(true);
      if (this.tabBar) {
        this.tabBar.render(false);
      }
      this.settleClosedTabs([id], tabsBefore, anchorId);
    }
  }
  /**
   * 批量关闭：合并成一次状态提交、一次保存、一次渲染，并作为一个撤销单元记录。
   */
  closeSiblings(id, mode) {
    if (!this.tabBar) {
      return;
    }
    const L = this.L;
    const tabs = this.tabBar.computeTabs();
    const index = tabs.findIndex((item) => item.id === id);
    let targets = [];
    if (mode === "left") {
      targets = tabs.slice(0, Math.max(index, 0));
    } else if (mode === "right") {
      targets = index >= 0 ? tabs.slice(index + 1) : [];
    } else if (mode === "others") {
      targets = tabs.filter((item) => item.id !== id);
    } else if (mode === "all") {
      targets = tabs.slice();
    }
    if (targets.length === 0) {
      return;
    }
    const anchorId = this.displayedClosedId(targets.map((session) => session.id));
    this.recordClosedBatch(targets.map((session) => session.id));
    const closedIds = [];
    for (const session of targets) {
      if (this.closeTab(session.id)) {
        closedIds.push(session.id);
      }
    }
    this.queueSave(true);
    if (this.tabBar) {
      this.tabBar.render(true);
    }
    if (closedIds.length > 0) {
      this.settleClosedTabs(closedIds, tabs, anchorId);
    }
    if (mode === "all") {
      (0, import_siyuan3.showMessage)(L.closeAllDone, 3e3);
    } else {
      (0, import_siyuan3.showMessage)(L.closedCount.replace("${count}", String(targets.length)), 2e3);
    }
  }
  markAllRead() {
    const count = this.store.markAllRead();
    if (count === 0) {
      return;
    }
    this.queueSave(true);
    if (this.tabBar) {
      this.tabBar.render(true);
    }
    (0, import_siyuan3.showMessage)(this.L.markedAllRead.replace("${count}", String(count)), 2e3);
  }
  /* ---------- 删除 ---------- */
  confirmDelete(id) {
    const L = this.L;
    const dialog = new import_siyuan3.Dialog({
      title: L.remove,
      width: "460px",
      content: '<div class="b3-dialog__content">' + escapeHtml(L.deleteConfirm) + '</div><div class="b3-dialog__action"><button class="b3-button b3-button--cancel" data-role="cancel">' + escapeHtml(L.cancel) + '</button><div class="fn__space"></div><button class="b3-button b3-button--text" data-role="ok">' + escapeHtml(L.confirm) + "</button></div>"
    });
    const root = dialog.element;
    root.querySelector('[data-role="cancel"]').addEventListener("click", () => dialog.destroy());
    root.querySelector('[data-role="ok"]').addEventListener("click", () => {
      dialog.destroy();
      void this.nativeAction(id, "delete");
    });
  }
  /* ---------- 复用原生交互 ---------- */
  /**
   * 打开原生会话管理并定位。
   *
   * options.source 由入口声明（查找器传 "picker"），适配层据此决定浮层定位：
   * 从查找器进入时浮层居中，其他入口保留原生锚点、仅在异常时兜底。
   *
   * 返回 Promise<{ok, fail, located}>，不再把结果丢掉：
   * 0.3.1 的查找器是先销毁自己再 fire-and-forget，原生浮层没打开时用户
   * 只看到查找器消失、没有任何反馈。
   *
   * 并发入口（页签菜单、更多菜单、切换失败提示）共用同一个 managerPromise，
   * 避免等待期间重复点原生按钮。
   */
  openManager(id, options) {
    if (this.managerPromise) {
      return this.managerPromise;
    }
    const source = options && options.source || "";
    if (!this.isAlive()) {
      return Promise.resolve({ ok: false, fail: ADAPTER_FAIL.ABORTED, located: false, source });
    }
    if (!this.panelElement()) {
      (0, import_siyuan3.showMessage)(this.L.panelNotOpen, 4e3, "error");
      return Promise.resolve({ ok: false, fail: ADAPTER_FAIL.NO_PANEL, located: false, source });
    }
    const promise = this.adapter.revealInManager(id, options || {}).catch((error) => {
      this.warn("manager-open", "打开会话管理时抛错：" + String(error && error.message || error).slice(0, 160));
      return { ok: false, fail: ADAPTER_FAIL.NO_POPUP, located: false, source };
    }).then((result) => {
      if (result && result.ok === false && result.fail !== ADAPTER_FAIL.ABORTED) {
        this.lastManagerResult = result;
      }
      return result;
    }).finally(() => {
      if (this.managerPromise === promise) {
        this.managerPromise = null;
      }
    });
    this.managerPromise = promise;
    return promise;
  }
  async nativeAction(id, action) {
    if (!this.isAlive()) {
      return;
    }
    const L = this.L;
    const result = await this.adapter.nativeAction(id, action);
    if (result.ok) {
      this.clearWarn("native-action");
      return;
    }
    if (result.fail === ADAPTER_FAIL.NO_RENAME) {
      (0, import_siyuan3.showMessage)(L.renameUnavailable, 5e3, "error");
    } else if (result.fail === ADAPTER_FAIL.NO_DELETE) {
      (0, import_siyuan3.showMessage)(L.deleteUnavailable, 5e3, "error");
    } else if (result.fail === ADAPTER_FAIL.ABORTED) {
      return;
    } else {
      (0, import_siyuan3.showMessage)(L.notFound, 4e3, "error");
    }
    void this.refreshNow();
  }
  /* ---------- 查找器与设置 ---------- */
  openPicker() {
    if (this.pickerOpen || !this.isAlive()) {
      return;
    }
    this.pickerOpen = true;
    const dialog = openSessionPicker({
      plugin: this,
      store: this.store,
      contentIndex: this.contentIndex,
      switchTo: (id) => this.switchTo(id),
      openManager: (id, options) => this.openManager(id, options),
      openFind: (options) => this.openFind(options)
    });
    const originalDestroy = dialog.destroy.bind(dialog);
    dialog.destroy = () => {
      this.pickerOpen = false;
      return originalDestroy();
    };
  }
  /**
   * 在会话正文里打开查找条。
   *
   * 从查找器带关键词进来时，切换是异步的：会话内容要等原生面板渲染完才有。
   * 这里不猜时间，轮询等「面板里出现了目标会话的消息容器」再开条。
   *
   * 返回 true 表示查找条已经打开。返回 false 只有两种原因：面板根本没开，
   * 或者已经开着一个了 —— 调用方据此给用户说清是哪一种，不能静默失败。
   */
  async openFind(options) {
    if (!this.isAlive()) {
      return false;
    }
    if (this.findBar) {
      return false;
    }
    const keyword = String(options && options.keyword || "");
    const panel = await this.waitForChartedPanel(options && options.after);
    if (!panel) {
      return false;
    }
    this.findBar = openFindBar({
      plugin: this,
      panel,
      keyword,
      onClose: () => {
        this.findBar = null;
      }
    });
    return true;
  }
  /**
   * 等原生面板进入可查找的状态。
   *
   * 有 after 这个 Promise 就先等它（切换完成），再等容器里出现消息。
   * 每 100ms 看一次，最多 3 秒。
   *
   * 关键是最后那一档兜底：等满 3 秒还没消息，只要面板和消息容器都在，
   * 仍然把面板交出去 —— 空会话本来就一条消息都没有，此时「找不到关键字」
   * 是正确结果；此前这里一律返回 null，用户在空会话里点菜单会毫无反应。
   * 面板本身不在，才真的返回 null。
   */
  async waitForChartedPanel(after) {
    if (after) {
      try {
        await after;
      } catch (error) {
      }
    }
    const deadline = Date.now() + 3e3;
    let fallback = null;
    while (Date.now() < deadline && this.isAlive()) {
      const panel = this.panelElement();
      const messages = panel && panel.querySelector(".agent-chat__messages");
      if (messages) {
        if (messages.querySelector(".agent-chat__msg")) {
          return panel;
        }
        fallback = panel;
      }
      await sleep(100);
    }
    return fallback;
  }
  /**
   * 菜单里的「在会话里查找」。
   *
   * openFind 是给查找器（带关键词、带切换 Promise）用的通用入口，
   * 失败时只能返回 false，因为它不知道调用方是谁。菜单这一侧必须
   * 有可见反馈：面板没开、面板里还没有消息，都是用户点完「什么都没
   * 发生」的典型场景，此前就是这样静默失败的。
   */
  async openFindFromMenu() {
    if (!this.isAlive()) {
      return;
    }
    if (this.findBar) {
      (0, import_siyuan3.showMessage)(this.L.findAlreadyOpen, 3e3);
      return;
    }
    (0, import_siyuan3.showMessage)(this.L.findOpening, 2e3);
    const done = await this.openFind({});
    if (!done && this.isAlive()) {
      (0, import_siyuan3.showMessage)(this.L.panelNotOpen, 4e3, "error");
    }
  }
  /**
   * 菜单里的「立即刷新」。
   *
   * refreshNow 有返回值但此前没人消费，点完界面上一点动静都没有。
   * 这里做三件事：立刻提示「正在刷新」、跑完按 status 报结果、
   * 异常兜住也报出来——用户必须知道这一下到底成没成。
   */
  async refreshFromMenu() {
    if (!this.isAlive()) {
      return;
    }
    if (this.refreshPending) {
      (0, import_siyuan3.showMessage)(this.L.refreshing, 2e3);
      return;
    }
    this.refreshPending = true;
    (0, import_siyuan3.showMessage)(this.L.refreshing, 4e3);
    let result = null;
    try {
      result = await this.refreshNow();
    } catch (error) {
      if (this.isAlive()) {
        this.warn("menu-refresh", "手动刷新抛错：" + String(error && error.message || error).slice(0, 160));
      }
    }
    this.refreshPending = false;
    if (!this.isAlive()) {
      return;
    }
    const feedback = refreshFeedbackOf(result, this.L);
    if (feedback.kind) {
      (0, import_siyuan3.showMessage)(feedback.text, feedback.duration, feedback.kind);
    } else {
      (0, import_siyuan3.showMessage)(feedback.text, feedback.duration);
    }
  }
  openSettings() {
    openSettingsDialog(this);
  }
  /**
   * 思源原生设置入口：集市齿轮、顶栏菜单和原生设置窗口宿主都调用这里。
   */
  openSetting() {
    return this.openSettings();
  }
  /* ---------- 快捷键 ---------- */
  applyHotkeys() {
    this.unbindHotkeys();
    this.bindHotkeys();
  }
  bindHotkeys() {
    if (!this.settings.hotkeys || this.hotkeyHandler) {
      return;
    }
    if (!this.compositionStartHandler) {
      this.compositionStartHandler = () => {
        this.imeComposing = true;
      };
      this.compositionEndHandler = () => {
        this.imeComposing = false;
      };
      window.addEventListener("compositionstart", this.compositionStartHandler, true);
      window.addEventListener("compositionend", this.compositionEndHandler, true);
    }
    this.hotkeyHandler = (event) => {
      if (!this.settings.hotkeys || this.destroyed) {
        return;
      }
      if (this.imeComposing || event.isComposing || event.keyCode === 229 || event.key === "Process") {
        return;
      }
      if (this.isEditableTarget(event.target) || this.isInsideDialog(event.target)) {
        return;
      }
      if (typeof document !== "undefined") {
        if (document.visibilityState && document.visibilityState !== "visible") {
          return;
        }
        if (document.hidden) {
          return;
        }
      }
      const panel = this.panelElement();
      if (!panel || panel.clientWidth === 0 || !this.tabBar) {
        return;
      }
      if (this.settings.hotkeyScope === "panel") {
        const active = typeof document !== "undefined" ? document.activeElement : null;
        const targetInPanel = !!(event.target && typeof panel.contains === "function" && panel.contains(event.target));
        const activeInPanel = !!(active && typeof panel.contains === "function" && panel.contains(active));
        if (!targetInPanel && !activeInPanel) {
          return;
        }
      }
      if (!event.ctrlKey && !event.altKey && !event.metaKey && event.key === "?") {
        event.preventDefault();
        this.openHotkeyHelp();
        return;
      }
      for (const definition of HOTKEY_DEFINITIONS) {
        const binding = this.shortcutFor(definition.setting);
        if (!binding) {
          continue;
        }
        if (matchHotkey(event, binding)) {
          event.preventDefault();
          this.runHotkeyAction(definition.action);
          return;
        }
      }
    };
    window.addEventListener("keydown", this.hotkeyHandler, true);
  }
  isEditableTarget(target) {
    if (!target || typeof target.closest !== "function") {
      return false;
    }
    if (target.closest("input, textarea, select")) {
      return true;
    }
    const editable = target.closest("[contenteditable]");
    return !!(editable && editable.getAttribute("contenteditable") !== "false");
  }
  isInsideDialog(target) {
    if (!target || typeof target.closest !== "function") {
      return false;
    }
    return !!target.closest(".b3-dialog, .b3-dialog__container, [role='dialog'], dialog");
  }
  runHotkeyAction(action) {
    if (action === "prev") {
      this.step(-1);
    } else if (action === "next") {
      this.step(1);
    } else if (action === "newSession") {
      this.createSession();
    } else if (action === "reopenClosed") {
      this.undoClose();
    } else if (action === "closeCurrent") {
      const active = this.store.activeId;
      if (active && this.isOpen(active)) {
        this.closeTabById(active);
      }
    } else if (action === "pinCurrent") {
      const current = this.currentSessionId();
      if (current) {
        void this.togglePin(current);
      }
    } else if (/^jump[1-9]$/.test(action)) {
      this.jump(Number(action.slice(4)) - 1);
    }
  }
  unbindHotkeys() {
    if (this.hotkeyHandler) {
      window.removeEventListener("keydown", this.hotkeyHandler, true);
      this.hotkeyHandler = null;
    }
    if (this.compositionStartHandler) {
      window.removeEventListener("compositionstart", this.compositionStartHandler, true);
      this.compositionStartHandler = null;
    }
    if (this.compositionEndHandler) {
      window.removeEventListener("compositionend", this.compositionEndHandler, true);
      this.compositionEndHandler = null;
    }
    this.imeComposing = false;
  }
  step(delta) {
    if (!this.tabBar) {
      return;
    }
    const tabs = this.tabBar.computeTabs();
    if (tabs.length === 0) {
      return;
    }
    let index = tabs.findIndex((session) => session.id === this.store.activeId);
    if (index < 0) {
      index = 0;
    }
    const next = (index + delta + tabs.length) % tabs.length;
    void this.switchTo(tabs[next].id);
  }
  jump(index) {
    if (!this.tabBar) {
      return;
    }
    const tabs = this.tabBar.computeTabs();
    if (index < 0 || index >= tabs.length) {
      return;
    }
    void this.switchTo(tabs[index].id);
  }
  /* ---------- 诊断 ---------- */
  /**
   * 兼容性结论（M4）：把面板不存在、选择器命中不足、标签栏未挂载、
   * 会话接口异常分别归类，供诊断列表与问题反馈直接给出具体失败类型。
   */
  compatibilityDiagnosis() {
    const panel = this.panelElement();
    if (!panel) {
      return { code: "panel-missing", labelKey: "diagCompatPanelMissing", level: "info" };
    }
    const header = panel.querySelector(HEADER_SELECTOR);
    const titleEl = panel.querySelector(TITLE_SELECTOR);
    const menuBtn = panel.querySelector(MENU_BTN_SELECTOR);
    const newBtn = panel.querySelector(NEW_BTN_SELECTOR);
    if (!header || !titleEl || !menuBtn || !newBtn) {
      return { code: "selector-missing", labelKey: "diagCompatSelectorMissing", level: "fail" };
    }
    if (!this.tabBar) {
      return { code: "tab-bar", labelKey: "diagCompatTabBar", level: "warn" };
    }
    const last = this.store.lastFetch;
    if (last && last.at && (last.code !== 0 || last.status === "error")) {
      return { code: "api-error", labelKey: "diagCompatApiError", level: "warn" };
    }
    return { code: "ok", labelKey: "diagCompatOk", level: "ok" };
  }
  addNotifyLines(add, L) {
    const permission = systemNotifyPermission();
    const permissionKey = permission === "granted" ? "diagNotifyGranted" : permission === "denied" ? "diagNotifyDenied" : permission === "default" ? "diagNotifyDefault" : "diagNotifyUnsupported";
    add(
      L.diagNotifyPermission,
      L[permissionKey],
      permission === "granted" ? "ok" : permission === "default" ? "info" : "warn"
    );
    const mode = COMPLETION_NOTIFY_MODES.includes(this.settings.completionNotify) ? this.settings.completionNotify : DEFAULT_SETTINGS.completionNotify;
    let effectiveKey;
    if (mode === "off") {
      effectiveKey = "diagNotifyEffectiveOff";
    } else if (mode === "toast") {
      effectiveKey = "diagNotifyEffectiveToast";
    } else if (permission === "granted") {
      effectiveKey = "diagNotifyEffectiveSystem";
    } else {
      effectiveKey = "diagNotifyEffectiveFallback";
    }
    add(
      L.diagNotifyEffective,
      L[effectiveKey],
      mode === "system" && permission !== "granted" ? "warn" : "ok"
    );
    const fallback = this.lastNotifyFallback;
    if (fallback && fallback.reason) {
      const fallbackKeys = {
        unsupported: "diagNotifyFallbackUnsupported",
        denied: "diagNotifyFallbackDenied",
        default: "diagNotifyFallbackDefault",
        sendFailed: "diagNotifyFallbackSendFailed"
      };
      add(L.diagNotifyFallback, L[fallbackKeys[fallback.reason]] || fallback.reason, "warn");
    } else {
      add(L.diagNotifyFallback, L.diagNotifyNoFallback, "ok");
    }
  }
  collectDiagnostics() {
    const L = this.L;
    const lines = [];
    const add = (label, value, level) => {
      lines.push({
        label,
        value: value === void 0 || value === null ? "" : String(value),
        level: level === void 0 ? "ok" : level
      });
    };
    const panel = this.panelElement();
    add(L.diagPanel, panel ? L.diagYes : L.diagNo, panel ? "ok" : "info");
    const compat = this.compatibilityDiagnosis();
    add(L.diagCompat, L[compat.labelKey], compat.level);
    if (!panel) {
      this.addSyncLines(add, L);
      this.addNotifyLines(add, L);
      return { lines, text: this.formatDiagnostics(lines) };
    }
    const header = panel.querySelector(".block__icons");
    add(L.diagHeader, header ? L.diagYes : L.diagNo, header ? "ok" : "fail");
    const titleEl = panel.querySelector(".agent-chat__title");
    add(
      L.diagTitleEl,
      titleEl && titleEl.textContent ? titleEl.textContent.trim() : L.diagNo,
      titleEl ? "ok" : "fail"
    );
    const menuBtn = panel.querySelector(MENU_BTN_SELECTOR);
    add(L.diagMenuBtn, menuBtn ? L.diagYes : L.diagNo, menuBtn ? "ok" : "fail");
    const newBtn = panel.querySelector('.block__icon[data-type="new-session"]');
    add(L.diagNewBtn, newBtn ? L.diagYes : L.diagNo, newBtn ? "ok" : "fail");
    const popup = document.querySelector(POPUP_SELECTOR);
    add(L.diagPopup, popup ? L.diagYes : L.diagPopupClosed, popup ? "ok" : "info");
    const instance = this.adapter.findInstance();
    if (instance) {
      const sessionId = this.adapter.instanceSessionId();
      const known = sessionId && this.store.has(sessionId);
      add(
        L.diagInstance,
        (sessionId || L.diagNone) + (known ? "" : "（" + L.diagUnsaved + "）"),
        known ? "ok" : "warn"
      );
    } else {
      add(L.diagInstance, L.diagNo, "warn");
    }
    const activeId = this.tabBar ? this.tabBar.detectActiveId() : this.store.lastKnownSessionId;
    add(L.diagActive, activeId || L.diagNone, activeId ? "ok" : "warn");
    add(
      L.diagPending,
      this.store.pendingSwitchId || L.diagNone,
      this.store.pendingSwitchId ? "warn" : "ok"
    );
    const manager = this.lastManagerResult;
    if (manager) {
      const parts = [manager.fail || L.diagNone];
      if (manager.stage) {
        parts.push("@" + manager.stage);
      }
      if (typeof manager.waited === "number") {
        parts.push(manager.waited + "ms");
      }
      if (manager.rect) {
        parts.push(manager.rect);
      }
      if (manager.layout) {
        parts.push(manager.layout);
      }
      add(L.diagManager, parts.join(" · "), "warn");
    } else {
      add(L.diagManager, L.diagNone, "ok");
    }
    this.addSyncLines(add, L);
    if (this.store.saveError) {
      add(L.diagSaveError, this.store.saveError, "fail");
    } else {
      add(L.diagSaveError, L.diagNone, "ok");
    }
    this.addNotifyLines(add, L);
    return { lines, text: this.formatDiagnostics(lines) };
  }
  /**
   * 同步状态的四档：完整 / 部分 / 失败 / 尚未同步，各自有独立文案，
   * 不把「没开面板」「接口没给 total」这类正常情况标成 fail。
   */
  addSyncLines(add, L) {
    const last = this.store.lastFetch;
    if (!last || !last.at) {
      add(L.diagSessions, L.diagNone, "info");
    } else {
      const parts = [this.store.sessions.length + " / " + last.total];
      if (!last.complete) {
        parts.push(L.diagPartial + " " + last.pages + "p");
      }
      if (!last.hasTotal) {
        parts.push(L.diagNoTotal);
      }
      parts.push("code " + last.code);
      let level = "ok";
      if (last.code !== 0) {
        level = "fail";
      } else if (!last.complete) {
        level = "warn";
      }
      add(L.diagSessions, parts.join(" · "), level);
    }
    const completeAt = this.store.lastCompleteAt;
    if (completeAt) {
      const ago = Math.max(0, Math.round((Date.now() - completeAt) / 1e3));
      add(
        L.diagLastSuccess,
        ago < 60 ? L.syncJustNow : L.syncMinutesAgo.replace("${count}", String(Math.round(ago / 60))),
        ago < 300 ? "ok" : "warn"
      );
    } else {
      add(L.diagLastSuccess, L.diagNone, "info");
    }
    const interval = this.tabBar ? Math.round(this.tabBar.pollMillis() / 1e3) : 0;
    add(L.diagBackoff, interval ? interval + "s / fail " + (this.tabBar ? this.tabBar.failStreak : 0) : L.diagNone, this.tabBar && this.tabBar.failStreak > 0 ? "warn" : "ok");
  }
  formatDiagnostics(lines) {
    const head = "[agent-tabs] " + this.L.diagTitle + " · SiYuan " + this.kernelVersion() + " · plugin " + this.version;
    const body = lines.map((line) => {
      const tag = line.level === "fail" ? "  [fail] " : line.level === "warn" ? "  [warn] " : line.level === "info" ? "  [info] " : "  [ok]   ";
      return tag + line.label + ": " + line.value;
    }).join("\n");
    return head + "\n" + body;
  }
};
function openMenuAt(menu, anchor) {
  if (!anchor || typeof anchor.getBoundingClientRect !== "function") {
    menu.open({ x: 0, y: 0 });
    return;
  }
  const rect = anchor.getBoundingClientRect();
  menu.open({ x: rect.left, y: rect.bottom });
}
module.exports = module.exports.default;
