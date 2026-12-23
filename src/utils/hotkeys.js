/**
 * 标签栏快捷键的配置、规范化与事件匹配（0.5.0）。
 *
 * 键位统一用可读的规范字符串存储（如 "Ctrl+Alt+ArrowLeft"），
 * 设置页编辑、帮助浮层展示和事件匹配共用同一份解析结果。
 * 该模块不依赖其他源码，避免 constants.js 与存储层的循环引用。
 */

/** 快捷键作用域：visible = 面板可见时全局生效；panel = 仅焦点在面板内时生效。 */
export const HOTKEY_SCOPES = ["visible", "panel"];
export const DEFAULT_HOTKEY_SCOPE = "visible";

/** 可配置动作与默认键位。jump1~jump9 的标签共用 hotkeyJump + 序号。 */
export const HOTKEY_DEFINITIONS = Object.freeze([
    {action: "prev", setting: "hotkeyPrev", labelKey: "hotkeyPrev", defaultBinding: "Ctrl+Alt+ArrowLeft"},
    {action: "next", setting: "hotkeyNext", labelKey: "hotkeyNext", defaultBinding: "Ctrl+Alt+ArrowRight"},
    {action: "newSession", setting: "hotkeyNewSession", labelKey: "hotkeyNewSession", defaultBinding: "Ctrl+Alt+T"},
    {action: "closeCurrent", setting: "hotkeyCloseCurrent", labelKey: "hotkeyCloseCurrent", defaultBinding: "Ctrl+Alt+W"},
    {action: "pinCurrent", setting: "hotkeyPinCurrent", labelKey: "hotkeyPinCurrent", defaultBinding: "Ctrl+Alt+P"},
    {action: "reopenClosed", setting: "hotkeyReopenClosed", labelKey: "hotkeyReopenClosed", defaultBinding: "Ctrl+Shift+T"},
    {action: "jump1", setting: "hotkeyJump1", labelKey: "hotkeyJump", jumpIndex: 1, defaultBinding: "Ctrl+Alt+1"},
    {action: "jump2", setting: "hotkeyJump2", labelKey: "hotkeyJump", jumpIndex: 2, defaultBinding: "Ctrl+Alt+2"},
    {action: "jump3", setting: "hotkeyJump3", labelKey: "hotkeyJump", jumpIndex: 3, defaultBinding: "Ctrl+Alt+3"},
    {action: "jump4", setting: "hotkeyJump4", labelKey: "hotkeyJump", jumpIndex: 4, defaultBinding: "Ctrl+Alt+4"},
    {action: "jump5", setting: "hotkeyJump5", labelKey: "hotkeyJump", jumpIndex: 5, defaultBinding: "Ctrl+Alt+5"},
    {action: "jump6", setting: "hotkeyJump6", labelKey: "hotkeyJump", jumpIndex: 6, defaultBinding: "Ctrl+Alt+6"},
    {action: "jump7", setting: "hotkeyJump7", labelKey: "hotkeyJump", jumpIndex: 7, defaultBinding: "Ctrl+Alt+7"},
    {action: "jump8", setting: "hotkeyJump8", labelKey: "hotkeyJump", jumpIndex: 8, defaultBinding: "Ctrl+Alt+8"},
    {action: "jump9", setting: "hotkeyJump9", labelKey: "hotkeyJump", jumpIndex: 9, defaultBinding: "Ctrl+Alt+9"},
].map((item) => Object.freeze(item)));

/** 默认键位的扁平映射，供 DEFAULT_SETTINGS 直接展开。 */
export const DEFAULT_HOTKEY_BINDINGS = Object.freeze(Object.fromEntries(
    HOTKEY_DEFINITIONS.map((item) => [item.setting, item.defaultBinding])));

const MODIFIER_KEYS = {
    ctrl: "ctrl", control: "ctrl", "⌃": "ctrl",
    alt: "alt", option: "alt", opt: "alt", "⌥": "alt",
    shift: "shift", "⇧": "shift",
    meta: "meta", cmd: "meta", command: "meta", win: "meta", super: "meta", "⌘": "meta",
};

const NAMED_KEYS = {
    arrowleft: "ArrowLeft", arrowright: "ArrowRight", arrowup: "ArrowUp", arrowdown: "ArrowDown",
    home: "Home", end: "End", pageup: "PageUp", pagedown: "PageDown",
    space: "Space", spacebar: "Space", enter: "Enter", return: "Enter", tab: "Tab",
    backspace: "Backspace", delete: "Delete", del: "Delete",
    escape: "Escape", esc: "Escape", insert: "Insert",
};

const NAMED_KEYS_BY_CODE = {
    Space: "Space", Enter: "Enter", NumpadEnter: "Enter", Tab: "Tab",
    Backspace: "Backspace", Delete: "Delete", Escape: "Escape", Insert: "Insert",
    Home: "Home", End: "End", PageUp: "PageUp", PageDown: "PageDown",
    ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", ArrowUp: "ArrowUp", ArrowDown: "ArrowDown",
};

const MODIFIER_ORDER = [
    {name: "ctrl", label: "Ctrl"},
    {name: "alt", label: "Alt"},
    {name: "shift", label: "Shift"},
    {name: "meta", label: "Meta"},
];

/** 把一个 key 部分规范成标准键名；无法识别返回空串。 */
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

/** 解析规范键位字符串；非法、缺少非 Shift 修饰键或多个主键返回 null。 */
export function parseHotkey(value) {
    if (typeof value !== "string") {
        return null;
    }
    const parts = value.split("+").map((part) => part.trim()).filter(Boolean);
    if (parts.length < 2) {
        return null;
    }
    const mods = {ctrl: false, alt: false, shift: false, meta: false};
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
    if (!key || (!mods.ctrl && !mods.alt && !mods.meta)) {
        return null;
    }
    return {ctrl: mods.ctrl, alt: mods.alt, shift: mods.shift, meta: mods.meta, key};
}

/** 把解析后的键位写回规范字符串（修饰键顺序固定，便于查重）。 */
export function formatHotkey(parsed) {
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

/** 规范键位字符串；非法返回空串。 */
export function normalizeHotkey(value) {
    return formatHotkey(parseHotkey(value));
}

/** 规范化作用域，非法值回退到默认 visible。 */
export function normalizeHotkeyScope(value) {
    return HOTKEY_SCOPES.includes(value) ? value : DEFAULT_HOTKEY_SCOPE;
}

/** 从 settings 中读出所有键位的规范值；缺失或非法时回退默认键位。 */
export function normalizeHotkeySettings(settings) {
    const out = {};
    for (const definition of HOTKEY_DEFINITIONS) {
        const raw = settings && typeof settings === "object" ? settings[definition.setting] : "";
        out[definition.setting] = normalizeHotkey(raw) || definition.defaultBinding;
    }
    return out;
}

/** 从事件里取出标准键名：优先 event.key，必要时回退 event.code（数字键/字母键布局）。 */
export function eventKeyToken(event) {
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

/** 事件的修饰键与主键是否匹配给定键位字符串。 */
export function matchHotkey(event, binding) {
    const parsed = parseHotkey(binding);
    if (!parsed || !event) {
        return false;
    }
    return !!event.ctrlKey === parsed.ctrl &&
        !!event.altKey === parsed.alt &&
        !!event.shiftKey === parsed.shift &&
        !!event.metaKey === parsed.meta &&
        eventKeyToken(event) === parsed.key;
}

/**
 * 检查某个设置项的候选键位是否合法、是否与其他动作重复。
 * 返回 "invalid" / "duplicate" / ""。
 */
export function checkHotkeyConflict(settings, setting, value) {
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

/** 从事件中读取规范键位字符串；不能作为全局快捷键时返回空串。 */
export function hotkeyFromEvent(event) {
    const key = eventKeyToken(event);
    if (!key) {
        return "";
    }
    const parsed = {
        ctrl: !!event.ctrlKey,
        alt: !!event.altKey,
        shift: !!event.shiftKey,
        meta: !!event.metaKey,
        key,
    };
    if (!parsed.ctrl && !parsed.alt && !parsed.meta) {
        return "";
    }
    return formatHotkey(parsed);
}
