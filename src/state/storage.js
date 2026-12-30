/**
 * 存储层：把内存状态读出来、写回去。
 *
 * 两条硬要求：
 * 1. 读的时候能认 0.2.x 的老数据（没有 schemaVersion，没有 unread）；
 * 2. 写的时候不能丢老字段，降级回 0.2.2 时页签顺序和设置要还在。
 *
 * 保存函数必须是 async 的：saveData 返回 Promise，0.2.x 里用同步 try/catch
 * 只兜得住"调用即抛"，兜不住异步拒绝，失败会变成未处理的 Promise rejection。
 */
import {
    COMPLETION_NOTIFY_MODES,
    DEFAULT_SETTINGS,
    SCHEMA_VERSION,
    STORAGE_NAME,
    normalizeContentScanLimit,
    normalizeSearchScope,
} from "../constants.js";
import {
    HOTKEY_DEFINITIONS,
    normalizeHotkey,
    normalizeHotkeyScope,
} from "../utils/hotkeys.js";

function sanitizeIds(list) {
    const result = [];
    const seen = new Set();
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
    // 0.4.0 只有 completionToast（true = 其他会话完成时弹思源内提示）。
    // 升级时把它翻译成新的提醒方式：原来开启过的升级为系统通知（前台仍是思源内提示），
    // 原来关闭的保持不提醒；只有从来没有这个字段的新安装才用默认的 system。
    if (raw.completionNotify === undefined && typeof raw.completionToast === "boolean") {
        settings.completionNotify = raw.completionToast ? "system" : "off";
    }
    // 旧字段只为降级兼容而保留，始终与新的提醒方式保持一致。
    settings.completionToast = settings.completionNotify !== "off";
    // 数值型设置只过了 typeof，脏值照样能进来：磁盘上的 contentScanLimit
    // 可能是 0、-1、3.5 或者超出范围。它们不会让插件崩，
    // 但会让正文搜索静默失效或者一次扫几千个会话，所以统一规整。
    settings.contentScanLimit = normalizeContentScanLimit(settings.contentScanLimit);
    // 0.6.0：搜索范围。0.5.2 及更早的存储没有该字段，保留默认的正文范围；
    // 未知值同样回退默认，避免升级后行为变化。
    settings.searchScope = normalizeSearchScope(settings.searchScope);
    // 0.5.0：快捷键键位与作用域。旧版本没有这些字段时保留默认值；
    // 非法值回退默认，同一作用域内的重复键位回退冲突项默认键位，保证可保存的配置始终有效。
    settings.hotkeyScope = normalizeHotkeyScope(settings.hotkeyScope);
    const usedBindings = new Set();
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

/**
 * 把磁盘上的原始数据解析成内部结构。
 * 没有 schemaVersion 的一律按 v1（0.2.x）处理，字段语义相同，只是少了未读。
 */
export function parseState(raw) {
    const empty = {
        schemaVersion: SCHEMA_VERSION,
        settings: Object.assign({}, DEFAULT_SETTINGS),
        pins: [],
        openTabs: [],
        activeTabId: "",
        initialized: false,
        unread: {},
        compatNotices: {},
    };
    if (!raw || typeof raw !== "object") {
        return empty;
    }
    const isV1 = raw.schemaVersion === undefined;
    const state = {
        schemaVersion: SCHEMA_VERSION,
        settings: sanitizeSettings(raw.settings),
        pins: sanitizeIds(raw.pins),
        openTabs: sanitizeIds(raw.openTabs),
        // 上次退出时停在哪个页签。重启后用它决定先恢复到哪一个，
        // 没有这个字段（老版本写的盘）就退回 openTabs[0]。
        activeTabId: typeof raw.activeTabId === "string" ? raw.activeTabId.trim() : "",
        // v1 里 initialized 从来没被写进磁盘，靠「openTabs 存在」推断。
        initialized: typeof raw.initialized === "boolean" ? raw.initialized
            : (Array.isArray(raw.openTabs) ? true : false),
        unread: {},
        // 0.5.0：兼容性提示按思源版本去重（版本号 -> true）；旧数据没有该字段。
        compatNotices: {},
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

export function createStorage(plugin) {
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
                compatNotices: snapshot.compatNotices || {},
            };
            return plugin.saveData(STORAGE_NAME, payload);
        },
    };
}
