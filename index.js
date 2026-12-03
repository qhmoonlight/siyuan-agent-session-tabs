/* 本文件由 scripts/build.mjs 从 src/ 构建生成，请勿直接编辑。版本 0.3.2 */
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
var SWITCH_TIMEOUT = 8e3;
var SWITCH_CONFIRM_TIMEOUT = 1600;
var SCHEMA_VERSION = 2;
var DEFAULT_SETTINGS = {
  pollInterval: 15,
  hotkeys: true,
  maxTabWidth: 168,
  // 非当前会话运行结束时是否弹一条思源内提示。默认关闭：
  // 后台会话完成属于"知道就好"，默认弹窗会变成打扰。
  completionToast: false
};
var SETTINGS_LIMITS = {
  pollInterval: [5, 60],
  maxTabWidth: [96, 260]
};
var PICKER_RENDER_LIMIT = 100;
var PICKER_DEBOUNCE = 120;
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
    for (let page = 1; page <= SESSIONS_MAX_PAGES; page++) {
      if (!alive()) {
        stoppedEarly = true;
        break;
      }
      let response = null;
      let failed = false;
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
        failed = true;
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
      if (failed) {
        code = 0;
      }
      pages = page;
      const data = response.data || {};
      const list = Array.isArray(data.sessions) ? data.sessions : [];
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
      if (!list.length || !added || hasTotal && collected.size >= total) {
        endedNaturally = true;
        break;
      }
    }
    const sessions = Array.from(collected.values());
    const complete = hasTotal ? sessions.length >= total : endedNaturally;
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
          if (input) {
            input.focus();
            input.select();
          }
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
    this.chain = Promise.resolve();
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
    const previous = this.chain;
    const task = (async () => {
      try {
        await previous;
      } catch (error) {
      }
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
    this.chain = task.catch(() => false);
    return task;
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
    }
    this.unread.delete(id);
    return changed;
  }
  /**
   * 记录一次「用户请求切换」。它只是请求，不改变 activeId。
   */
  requestSwitch(id) {
    this.pendingSwitchId = id || "";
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
  return settings;
}
function parseState(raw) {
  const empty = {
    schemaVersion: SCHEMA_VERSION,
    settings: Object.assign({}, DEFAULT_SETTINGS),
    pins: [],
    openTabs: [],
    initialized: false,
    unread: {}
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
    // v1 里 initialized 从来没被写进磁盘，靠「openTabs 存在」推断。
    initialized: typeof raw.initialized === "boolean" ? raw.initialized : Array.isArray(raw.openTabs) ? true : false,
    unread: {}
  };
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
        initialized: !!snapshot.initialized,
        unread: snapshot.unread || {}
      };
      return plugin.saveData(STORAGE_NAME, payload);
    }
  };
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
    this.toggleLabel = null;
    this.toggleBadge = null;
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
    el.innerHTML = '<div class="agent-tabs__toggle" data-action="toggle" role="button" tabindex="-1" aria-haspopup="menu"><svg class="agent-tabs__toggle-icon agent-tabs__toggle-menu"><use xlink:href="#iconMenu"></use></svg><span class="agent-tabs__toggle-label"></span><span class="agent-tabs__toggle-badge" hidden></span><svg class="agent-tabs__toggle-icon agent-tabs__toggle-arrow"><use xlink:href="#iconDown"></use></svg></div><div class="agent-tabs__scroll" role="tablist" aria-orientation="horizontal"></div><div class="agent-tabs__actions"><button class="agent-tabs__btn" type="button" data-action="new"></button><button class="agent-tabs__btn" type="button" data-action="picker"></button><button class="agent-tabs__btn" type="button" data-action="more" aria-haspopup="menu"></button></div>';
    this.el = el;
    this.scroller = el.querySelector(".agent-tabs__scroll");
    this.toggleLabel = el.querySelector(".agent-tabs__toggle-label");
    this.toggleBadge = el.querySelector(".agent-tabs__toggle-badge");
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
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      void this.tick();
    }, wait);
  }
  pollMillis() {
    const base = clamp(Number(this.settings.pollInterval) || 15, 5, 60) * 1e3;
    if (!this.failStreak) {
      return base;
    }
    const steps = [15, 30, 60];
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
    if (document.visibilityState === "visible" && this.panel && this.panel.isConnected && this.panel.clientWidth > 0) {
      await this.refresh();
    }
    if (this.destroyed) {
      return;
    }
    this.schedule();
  }
  onVisibilityChange() {
    if (this.destroyed || document.visibilityState !== "visible") {
      return;
    }
    this.schedule(0);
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
      store.lastKnownSessionId = instanceId;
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
      store.lastKnownSessionId = popupId;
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
    const next = this.detectActiveId();
    if (!next) {
      return false;
    }
    this.store.lastKnownSessionId = next;
    const changed = this.store.activeId !== next;
    if (changed) {
      this.plugin.openTab(next);
    }
    this.store.commitActive(next);
    return changed;
  }
  /* ---------- 页签集合 ---------- */
  isPinnedTab(session) {
    return this.plugin.isPinned(session.id) || session.pinnedAt > 0;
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
    set("new", L.newSession, "iconAdd");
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
    this.el.classList.toggle("agent-tabs--compact", compact);
    this.updateToggleLabel(tabs);
    this.updateUnreadBadge();
    const key = tabs.map((session) => [
      session.id,
      session.title,
      session.agentRunning ? 1 : 0,
      this.isPinnedTab(session) ? 1 : 0,
      this.store.activeId === session.id ? 1 : 0,
      this.store.isUnread(session.id) ? 1 : 0,
      this.store.pendingSwitchId === session.id ? 1 : 0
    ].join("")).join("") + "@" + compact + "@" + maxWidth;
    if (!force && key === this.renderedKey) {
      return;
    }
    this.renderedKey = key;
    const scrollLeft = this.scroller.scrollLeft || 0;
    if (tabs.length === 0) {
      this.nodes.clear();
      this.renderedIds = [];
      this.scroller.innerHTML = '<div class="agent-tabs__empty">' + escapeHtml(L.noOpenTabs) + "</div>";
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
      const current = this.scroller.children[index];
      if (current !== node) {
        this.scroller.insertBefore(node, current || null);
      }
    }
    while (this.scroller.children.length > children.length) {
      this.scroller.removeChild(this.scroller.lastElementChild);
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
    return [
      session.title,
      session.agentRunning ? 1 : 0,
      this.isPinnedTab(session) ? 1 : 0,
      this.store.activeId === session.id ? 1 : 0,
      this.store.isUnread(session.id) ? 1 : 0,
      this.store.pendingSwitchId === session.id ? 1 : 0,
      maxWidth,
      this.compact ? 1 : 0
    ].join("|");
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
    const node = document.createElement("div");
    node.className = "agent-tabs__item" + (active ? " agent-tabs__item--active" : "") + (pinned ? " agent-tabs__item--pinned" : "") + (pending ? " agent-tabs__item--pending" : "");
    node.setAttribute("role", "tab");
    node.setAttribute("data-id", session.id);
    node.setAttribute("draggable", "true");
    node.setAttribute("aria-selected", active ? "true" : "false");
    node.setAttribute("tabindex", focusable ? "0" : "-1");
    node.setAttribute("title", title);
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
    node.innerHTML = '<span class="' + dotClass + '"></span>' + (pinned ? '<svg class="agent-tabs__pin"><use xlink:href="#iconPin"></use></svg>' : "") + '<span class="agent-tabs__label">' + escapeHtml(title) + '</span><button class="agent-tabs__close" type="button" tabindex="-1" aria-label="' + escapeHtml(title + " · " + L.close) + '"><svg><use xlink:href="#iconClose"></use></svg></button>';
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
      this.plugin.closeTab(itemEl.getAttribute("data-id"));
      this.store.markRead(itemEl.getAttribute("data-id"));
      this.plugin.queueSave(true);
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
        this.plugin.closeTab(id);
        this.store.markRead(id);
        this.plugin.queueSave(true);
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
    this.store.requestSwitch(id);
    this.plugin.openTab(id);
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
  return '<div class="agent-tabs-picker__item' + (options.index === options.activeIndex ? " is-active" : "") + '" role="option" aria-selected="' + (options.index === options.activeIndex) + '" data-id="' + escapeHtml(session.id) + '" data-index="' + options.index + '"><span class="agent-tabs-picker__title">' + escapeHtml(title) + "</span>" + (meta.length > 0 ? '<span class="agent-tabs-picker__meta">' + meta.join("") + "</span>" : "") + "</div>";
}

// src/ui/session-picker.js
var FILTERS = ["all", "running", "unread"];
function openSessionPicker(context) {
  const L = context.plugin.L;
  const store = context.store;
  let filter = "all";
  let activeIndex = 0;
  let visible = [];
  let debounceTimer = 0;
  let notice = null;
  let busy = "";
  const dialog = new import_siyuan.Dialog({
    title: L.pickerTitle,
    width: pickerDialogWidth(),
    content: '<div class="b3-dialog__content agent-tabs-picker"><input class="b3-text-field fn__block" data-role="search" type="text" placeholder="' + escapeHtml(L.pickerPlaceholder) + '" aria-label="' + escapeHtml(L.pickerTitle) + '"><div class="agent-tabs-picker__filters" role="tablist">' + FILTERS.map((key) => '<button type="button" class="b3-button b3-button--outline fn__size200" data-filter="' + key + '" role="tab" aria-selected="' + (key === filter) + '">' + escapeHtml(labelOf(L, key)) + "</button>").join("") + '</div><div class="agent-tabs-picker__status" data-role="status" aria-live="polite"></div><div class="agent-tabs-picker__list" data-role="list" role="listbox" aria-label="' + escapeHtml(L.pickerTitle) + '"></div><div class="agent-tabs-picker__footer"><button type="button" class="b3-button b3-button--outline" data-action="retry">' + escapeHtml(L.pickerRetry) + '</button><button type="button" class="b3-button b3-button--outline" data-action="manager">' + escapeHtml(L.pickerOpenManager) + '</button><span class="agent-tabs-picker__hint">' + escapeHtml(L.keyboardHint) + "</span></div></div>"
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
  function matches(session, keyword) {
    if (filter === "running" && !session.agentRunning) {
      return false;
    }
    if (filter === "unread" && !store.isUnread(session.id)) {
      return false;
    }
    if (!keyword) {
      return true;
    }
    return (session.title || "").toLowerCase().includes(keyword);
  }
  function compute() {
    const keyword = (input.value || "").trim().toLowerCase();
    const all = store.sessions.filter((session) => matches(session, keyword));
    all.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    visible = all.slice(0, PICKER_RENDER_LIMIT);
    return all.length;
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
      parts.push(escapeHtml(L.pickerEmpty));
    } else {
      parts.push(escapeHtml(L.pickerTotal.replace("${count}", String(total))));
      if (total > visible.length) {
        parts.push(escapeHtml(L.pickerLimited.replace("${shown}", String(visible.length))));
      }
      if (store.lastFetch.status === "partial") {
        parts.push(escapeHtml(L.pickerIncomplete));
      }
    }
    status.textContent = "";
    for (let index = 0; index < parts.length; index++) {
      if (index > 0) {
        status.appendChild(document.createTextNode(" · "));
      }
      status.insertAdjacentHTML("beforeend", parts[index]);
    }
    if (visible.length === 0) {
      list.innerHTML = '<div class="agent-tabs-picker__empty">' + escapeHtml(L.pickerEmpty) + "</div>";
      return;
    }
    list.innerHTML = visible.map((session, index) => pickerItemHtml({
      session,
      L,
      index,
      activeIndex,
      running: session.agentRunning,
      unread: store.isUnread(session.id),
      pinned: context.plugin.isPinned(session.id) || session.pinnedAt > 0
    })).join("");
    const active = list.querySelector(".agent-tabs-picker__item.is-active");
    if (active && typeof active.scrollIntoView === "function") {
      active.scrollIntoView({ block: "nearest" });
    }
  }
  function choose(index) {
    const session = visible[index];
    if (!session) {
      return;
    }
    context.plugin.openTab(session.id);
    store.markRead(session.id);
    context.plugin.queueSave(true);
    void context.switchTo(session.id);
    dialog.destroy();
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
    render();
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
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      activeIndex = 0;
      render();
    }, PICKER_DEBOUNCE);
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
      activeIndex = 0;
      render();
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
  render();
  window.setTimeout(() => {
    if (input.isConnected) {
      input.focus();
      input.select();
    }
  }, 30);
  return dialog;
}

// src/ui/settings.js
var import_siyuan2 = require("siyuan");
function openSettingsDialog(plugin) {
  const L = plugin.L;
  const settings = plugin.settings;
  const dialog = new import_siyuan2.Dialog({
    title: L.settings,
    width: "480px",
    content: '<div class="b3-dialog__content agent-tabs-settings">' + row(
      "pollInterval",
      L.pollInterval,
      '<input class="b3-text-field b3-text-field--text" data-setting="pollInterval" type="number" min="' + SETTINGS_LIMITS.pollInterval[0] + '" max="' + SETTINGS_LIMITS.pollInterval[1] + '" step="5" value="' + settings.pollInterval + '">'
    ) + row(
      "maxTabWidth",
      L.maxTabWidth,
      '<input class="b3-text-field b3-text-field--text" data-setting="maxTabWidth" type="number" min="' + SETTINGS_LIMITS.maxTabWidth[0] + '" max="' + SETTINGS_LIMITS.maxTabWidth[1] + '" step="8" value="' + settings.maxTabWidth + '">'
    ) + row(
      "hotkeys",
      L.hotkeys,
      '<input class="b3-switch fn__flex-center" data-setting="hotkeys" type="checkbox"' + (settings.hotkeys ? " checked" : "") + ">"
    ) + row(
      "completionToast",
      L.completionToast,
      '<input class="b3-switch fn__flex-center" data-setting="completionToast" type="checkbox"' + (settings.completionToast ? " checked" : "") + ">"
    ) + '<div class="agent-tabs-settings__hint">' + L.hint + "<br>" + L.arrowHint + '</div><div class="agent-tabs-settings__actions"><button class="b3-button b3-button--outline" data-action="diagnose">' + L.diagnose + '</button><button class="b3-button b3-button--outline" data-action="copy">' + L.diagnoseCopy + '</button></div><pre class="agent-tabs-settings__diag" data-role="diag"></pre></div>'
  });
  const root = dialog.element;
  const diagBox = root.querySelector('[data-role="diag"]');
  root.addEventListener("click", async (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-action]") : null;
    if (!target) {
      return;
    }
    const action = target.getAttribute("data-action");
    if (action === "diagnose") {
      const diagnostics = plugin.collectDiagnostics();
      diagBox.textContent = diagnostics.text;
      console.log(diagnostics.text);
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
  root.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const key = target.getAttribute("data-setting");
    if (!key) {
      return;
    }
    if (key === "hotkeys" || key === "completionToast") {
      settings[key] = !!target.checked;
      if (key === "hotkeys") {
        plugin.applyHotkeys();
      }
    } else {
      const value = Number(target.value);
      const limits = SETTINGS_LIMITS[key];
      if (!limits || !Number.isFinite(value)) {
        return;
      }
      settings[key] = clamp(Math.round(value), limits[0], limits[1]);
      target.value = settings[key];
      if (key === "pollInterval" && plugin.tabBar) {
        plugin.tabBar.schedule();
      }
      if (key === "maxTabWidth" && plugin.tabBar) {
        plugin.tabBar.render(true);
      }
    }
    plugin.queueSave(true);
  });
  return dialog;
}
function row(setting, label, control) {
  return '<div class="agent-tabs-settings__row" data-row="' + setting + '"><span class="agent-tabs-settings__label">' + label + "</span>" + control + "</div>";
}

// src/utils/labels.js
var FALLBACK_LABELS = {
  noOpenTabs: "暂无打开的页签",
  untitled: "未命名会话",
  newSession: "新建会话",
  more: "更多操作",
  settings: "标签栏设置",
  pin: "固定",
  unpin: "取消固定",
  openInManager: "在会话管理中定位",
  switchFailed: "切换会话失败，请在会话管理中手动选择",
  panelNotOpen: "请先打开智能体面板",
  pollInterval: "状态刷新间隔（秒）",
  maxTabWidth: "页签最大宽度（像素）",
  hotkeys: "启用键盘快捷键",
  completionToast: "其他会话完成时弹出提示",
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
  arrowHint: "Ctrl+Alt+←/→ 切换页签，Ctrl+Alt+1~9 跳转，Ctrl+Alt+T 新建会话",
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
  pickerPlaceholder: "输入会话标题搜索…",
  pickerEmpty: "没有匹配的会话",
  pickerAll: "全部",
  pickerRunning: "运行中",
  pickerUnread: "未读",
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
  keyboardHint: "方向键切换，Enter 打开，Shift+F10 打开菜单"
};

// src/index.js
var PLUGIN_VERSION = true ? "0.3.2" : "0.0.0-dev";
var SAVE_DEBOUNCE = 400;
var ENSURE_DELAY = 200;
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
    this.saveChain = Promise.resolve();
    this.pinLocks = /* @__PURE__ */ new Map();
    this.pickerOpen = false;
    this.managerPromise = null;
    this.lastManagerResult = null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS);
    this.state = { pins: [], openTabs: [], initialized: false };
    this.store = new SessionStore();
    this.requester = createRequester(import_siyuan3.fetchPost);
    this.repository = createSessionRepository(this.requester, () => this.isAlive());
    this.storage = createStorage(this);
    this.adapter = createAgentPanelAdapter({
      getPanel: () => this.panelElement(),
      warn: (key, ...args) => this.warn("adapter-" + key, ...args),
      clearWarn: (key) => this.clearWarn("adapter-" + key),
      alive: () => this.isAlive(),
      getSessions: () => this.store.sessions,
      getTitle: () => this.kernelVersion()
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
        this.openTab(id);
        this.queueSave(true);
        if (this.tabBar) {
          this.tabBar.render(true);
        }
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
  }
  onunload() {
    this.destroyed = true;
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
    if (this.tabBar) {
      this.tabBar.destroy();
      this.tabBar = null;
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
      this.state.initialized = data.initialized;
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
      initialized: this.state.initialized,
      unread: this.store.unreadSnapshot()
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
  openTab(id) {
    if (!this.isOpen(id)) {
      this.state.openTabs.push(id);
    }
  }
  closeTab(id) {
    const index = this.state.openTabs.indexOf(id);
    if (index < 0) {
      return false;
    }
    this.state.openTabs.splice(index, 1);
    return true;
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
    const bar = new TabBar(this.tabContext(panel));
    try {
      if (bar.mount()) {
        this.tabBar = bar;
        this.ensureRetry = 0;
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
      return;
    }
    window.setTimeout(() => {
      if (!this.destroyed) {
        this.ensureTabBar();
      }
    }, Math.min(400 * this.ensureRetry, 3e3));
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
   * 一轮同步结束后处理「完成提醒」：只在设置开启、且该会话不是当前会话时提示。
   */
  afterSync() {
    if (!this.settings.completionToast) {
      return;
    }
    const fresh = this.store.takeCompleted();
    for (const id of fresh) {
      if (id === this.store.activeId) {
        continue;
      }
      const session = this.store.get(id);
      if (!session) {
        continue;
      }
      (0, import_siyuan3.showMessage)(this.L.completedToast.replace("${title}", session.title || this.L.untitled), 4e3);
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
  openCompactMenu(anchor) {
    const L = this.L;
    if (!this.tabBar) {
      return;
    }
    const tabs = this.tabBar.computeTabs();
    if (tabs.length === 0) {
      (0, import_siyuan3.showMessage)(L.noOpenTabs, 3e3);
      return;
    }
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
    menu.addItem({
      icon: "iconAdd",
      label: L.newSession,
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
      icon: "iconRefresh",
      label: L.refreshNow,
      click: () => void this.refreshNow()
    });
    if (this.store.unreadCount() > 0) {
      menu.addItem({
        icon: "iconCheck",
        label: L.markAllRead,
        click: () => this.markAllRead()
      });
    }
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
      label: pinned ? L.unpin : L.pin,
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
      label: L.close,
      click: () => this.closeTabById(id)
    });
    menu.addSeparator();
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
   * 固定切换是「原生置顶 + 插件固定」两个开关，必须原子。
   *
   * 0.2.x 先删本地固定再发请求，请求失败时本地已经丢了，页签高亮和实际状态就错开了。
   * 现在的顺序是：先让原生成功，再动本地；失败就整体回滚并刷新核实。
   * 同一会话的固定操作串行化，避免快速双击把两次操作叠成反向结果。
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
    const localPinned = this.isPinned(id);
    if (localPinned || nativePinned) {
      if (nativePinned) {
        const response = await this.requester(API + "/setPinned", { id, pinned: false });
        if (!response || !response.ok) {
          (0, import_siyuan3.showMessage)(this.L.pinFailed, 4e3, "error");
          void this.refreshNow();
          return false;
        }
        if (session) {
          session.pinnedAt = 0;
        }
      }
      this.removePin(id);
    } else {
      this.addPin(id);
    }
    this.queueSave(true);
    if (this.tabBar) {
      this.tabBar.render(true);
    }
    void this.refreshNow();
    return true;
  }
  /* ---------- 关闭 ---------- */
  closeTabById(id) {
    if (this.closeTab(id)) {
      this.queueSave(true);
      if (this.tabBar) {
        this.tabBar.render(false);
      }
    }
  }
  /**
   * 批量关闭：合并成一次状态提交、一次保存、一次渲染。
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
    for (const session of targets) {
      this.closeTab(session.id);
    }
    this.queueSave(true);
    if (this.tabBar) {
      this.tabBar.render(true);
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
      switchTo: (id) => this.switchTo(id),
      openManager: (id, options) => this.openManager(id, options)
    });
    const originalDestroy = dialog.destroy.bind(dialog);
    dialog.destroy = () => {
      this.pickerOpen = false;
      return originalDestroy();
    };
  }
  openSettings() {
    openSettingsDialog(this);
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
    this.hotkeyHandler = (event) => {
      if (!event.ctrlKey || !event.altKey || event.shiftKey || event.metaKey) {
        return;
      }
      const panel = this.panelElement();
      if (!panel || panel.clientWidth === 0 || !this.tabBar) {
        return;
      }
      const key = event.key;
      const code = event.code;
      if (key === "ArrowLeft") {
        event.preventDefault();
        this.step(-1);
        return;
      }
      if (key === "ArrowRight") {
        event.preventDefault();
        this.step(1);
        return;
      }
      if (key === "t" || key === "T" || code === "KeyT") {
        event.preventDefault();
        this.createSession();
        return;
      }
      const digitMatch = /^[1-9]$/.test(key) ? key : /^Digit([1-9])$/.test(code) ? code.slice(5) : "";
      if (digitMatch) {
        event.preventDefault();
        this.jump(Number(digitMatch) - 1);
      }
    };
    window.addEventListener("keydown", this.hotkeyHandler, true);
  }
  unbindHotkeys() {
    if (this.hotkeyHandler) {
      window.removeEventListener("keydown", this.hotkeyHandler, true);
      this.hotkeyHandler = null;
    }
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
    if (!panel) {
      this.addSyncLines(add, L);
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
        ago < 60 ? L.syncJustNow.replace("", "") : L.syncMinutesAgo.replace("${count}", String(Math.round(ago / 60))),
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
