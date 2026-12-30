/**
 * 设置面板。
 *
 * 0.4.1 起：
 * - 「其他会话完成时的提醒方式」三选一（系统通知 / 仅思源内提示 / 不提醒）；
 * - 「保留正文索引」默认关闭，开启前必须明确确认正文会明文落盘并随思源同步；
 *   关闭时若磁盘上还有旧索引，提示条数与占用，并可一并清除；
 * - 设置页展示正文索引当前占用的会话条数与空间。
 * 诊断文本走同一个方法渲染，复制失败时保留文本让用户自己选中。
 */
import {Dialog, showMessage} from "siyuan";
import {
    COMPLETION_NOTIFY_MODES,
    DEFAULT_SETTINGS,
    SETTINGS_LIMITS,
    normalizeContentScanLimit,
    normalizeSearchScope,
} from "../constants.js";
import {clamp} from "../utils/dom.js";
import {
    requestSystemNotifyPermission,
    showSystemNotification,
    systemNotifyPermission,
} from "../utils/notify.js";
import {
    DEFAULT_HOTKEY_SCOPE,
    HOTKEY_DEFINITIONS,
    checkHotkeyConflict,
    hotkeyFromEvent,
    normalizeHotkey,
    normalizeHotkeyScope,
} from "../utils/hotkeys.js";
import {FALLBACK_LABELS} from "../utils/labels.js";

/** 当前打开的设置对话框；重复点击齿轮或菜单只复用它。 */
let activeDialog = null;
/** 每开一次设置对话框都生成独立的 ARIA id，避免关闭动画期间出现重复 id。 */
let settingsDialogSeq = 0;

export function openSettingsDialog(plugin) {
    // 思源的 Dialog.destroy() 在下一轮事件循环里才移除元素；关闭动画期间的
    // 旧对话框虽然还连着 DOM，但已经不能复用，否则刚关就点齿轮会没有反应。
    if (activeDialog && activeDialog.element && activeDialog.element.isConnected &&
        activeDialog.element.dataset?.dialogClosing !== "true") {
        return activeDialog;
    }
    const L = Object.assign({}, FALLBACK_LABELS, plugin.L || {});
    const settings = plugin.settings;
    // 原生齿轮是普通 <span>，点击不会成为 activeElement；先记下它，
    // 等思源销毁对话框时把焦点还回去。
    const gear = plugin.name
        ? Array.from(document.querySelectorAll(
            `.b3-card[data-name="${CSS.escape(plugin.name)}"] [data-type="setting"]`
        )).find((el) => el.isConnected && el.getClientRects().length > 0) || null
        : null;
    if (gear && !gear.hasAttribute("tabindex")) {
        gear.setAttribute("tabindex", "-1");
    }

    const dialogId = "agent-tabs-settings-" + (++settingsDialogSeq);
    const dialog = new Dialog({
        title: L.settings,
        width: "860px",
        content: buildSettingsContent(settings, L, dialogId),
        destroyCallback: () => {
            // 旧对话框关闭动画结束前可能已经打开了新对话框；这时不能再把
            // 焦点从新对话框抢回齿轮。
            const wasActive = activeDialog === dialog;
            if (wasActive) {
                activeDialog = null;
            }
            if (typeof stopRecording === "function") {
                stopRecording();
            }
            if (wasActive && gear && gear.isConnected && gear.getClientRects().length > 0 &&
                (typeof plugin.isAlive !== "function" || plugin.isAlive())) {
                gear.focus({preventScroll: true});
            }
        },
    });
    activeDialog = dialog;

    const root = dialog.element;
    root.classList.add("agent-tabs-settings-dialog");
    const dialogContainer = root.classList.contains("b3-dialog__container")
        ? root
        : root.querySelector(".b3-dialog__container");
    if (dialogContainer) {
        dialogContainer.classList.add("agent-tabs-settings-dialog__container");
    }
    const navItems = Array.from(root.querySelectorAll("[data-settings-nav]"));
    const panes = Array.from(root.querySelectorAll("[data-settings-pane]"));

    /** 切换设置分类：只显示当前分类的内容区，所有控件仍保留在 DOM 中。 */
    const activatePane = (name) => {
        const targetName = navItems.some((item) => item.getAttribute("data-settings-nav") === name)
            ? name
            : (navItems[0] ? navItems[0].getAttribute("data-settings-nav") : "");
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
        const target = event.target instanceof Element
            ? event.target.closest("[data-settings-nav]")
            : null;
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

    /** 最近一次读到的磁盘占用；null 表示读取失败或当前环境不提供。 */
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

    /**
     * 通知状态（M1）：权限四态、当前实际出口与可用操作。
     * 只有点击授权按钮才请求权限，切换提醒方式不会隐式弹权限请求。
     */
    const renderNotifyState = () => {
        const permission = systemNotifyPermission();
        const mode = COMPLETION_NOTIFY_MODES.includes(settings.completionNotify)
            ? settings.completionNotify
            : DEFAULT_SETTINGS.completionNotify;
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
            notifyStatus.textContent = permission === "granted"
                ? L.notifyStatusGranted
                : (permission === "denied"
                    ? L.notifyStatusDenied
                    : (permission === "unsupported" ? L.notifyStatusUnsupported : L.notifyStatusDefault));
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
                buttons += '<button class="b3-button b3-button--outline" data-action="grant-notify">' +
                    L.notifyGrant + "</button>";
            }
            if (permission === "granted") {
                buttons += '<button class="b3-button b3-button--outline" data-action="test-notify">' +
                    L.notifyTest + "</button>";
            }
            if (mode === "system" && (permission === "denied" || permission === "unsupported")) {
                buttons += '<button class="b3-button b3-button--outline" data-action="notify-toast">' +
                    L.notifySwitchToast + "</button>" +
                    '<button class="b3-button b3-button--outline" data-action="notify-off">' +
                    L.notifySwitchOff + "</button>";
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
            showMessage(L.hotkeyInvalid, 3000, "error");
            stopRecording();
            return;
        }
        const setting = recordingSetting;
        if (checkHotkeyConflict(settings, setting, binding)) {
            const name = findConflictName(setting, binding) || L.hotkeySettings;
            showMessage(L.hotkeyDuplicate.replace("${name}", name), 3000, "error");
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
        showMessage(L.hotkeySaved, 2000);
        stopRecording();
    };
    root.addEventListener("keydown", onRecordKeydown, true);

    /**
     * 读取并展示正文索引的条数与占用空间。
     * 读取失败只影响这一行文字，不影响设置面板其余功能。
     */
    const renderUsage = async () => {
        let stats = null;
        try {
            stats = plugin.contentIndex && typeof plugin.contentIndex.diskStats === "function"
                ? await plugin.contentIndex.diskStats()
                : null;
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
                    bytes: usage.totalBytes,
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
                    time: formatTime(stats.lastWriteAt),
                });
            }
        }
        return usage;
    };

    root.addEventListener("click", async (event) => {
        const navTarget = event.target instanceof Element
            ? event.target.closest("[data-settings-nav]")
            : null;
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
            // 权限请求只在用户点击授权按钮时发生。
            await requestSystemNotifyPermission();
            renderNotifyState();
            return;
        }
        if (action === "test-notify") {
            const shown = showSystemNotification({title: L.notifyTestTitle, body: L.notifyTestBody});
            if (shown) {
                showMessage(L.notifyTestSuccess, 2500);
            } else {
                showMessage(L.notifyTestFailed, 4000, "error");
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
            showMessage(L.hotkeyResetDone, 2000);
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
            // 清除是破坏性操作，必须问一次。清完把开关也关掉，
            // 否则下一轮搜索又会把正文重新写回去，用户会以为没清干净。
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
                // 剪贴板不可用时不清空，让用户手动选中复制。
                showMessage(text, 6000);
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
                // 首次落盘前明确询问：正文会以明文 JSON 落盘，并随思源备份与云同步。
                const confirmed = await confirmDialog({
                    title: L.persistEnableTitle,
                    content: L.persistEnableConfirm,
                    cancelLabel: L.cancel,
                    okLabel: L.persistEnableOk,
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
                // 关掉开关不会自动删除旧文件：先提示条数与占用，再让用户决定是否一并清除。
                const clear = await confirmDialog({
                    title: L.persistDisableTitle,
                    content: fillLabel(L.persistDisableConfirm, {
                        count: stats.entries,
                        size: formatBytes(stats.totalBytes),
                        bytes: stats.totalBytes,
                    }),
                    cancelLabel: L.persistDisableKeep,
                    okLabel: L.persistDisableClear,
                });
                if (clear) {
                    try {
                        await plugin.contentIndex.clearDisk();
                        showMessage(L.contentCleared, 3000);
                    } catch (error) {
                        showMessage(L.contentClearFailed, 4000, "error");
                    }
                    await renderUsage();
                }
            }
            return;
        }
        if (key === "searchScope") {
            const next = normalizeSearchScope(target.value);
            if (next === "extended" && settings.searchScope !== "extended") {
                // 扩展范围会读取工具输出和附件文件名，可能落盘的内容比默认范围多：
                // 未确认前不生效，选择框回到原值。
                const confirmed = await confirmDialog({
                    title: L.contentIndexScopeConfirmTitle,
                    content: L.contentIndexScopeConfirm,
                    cancelLabel: L.cancel,
                    okLabel: L.contentIndexScopeConfirmOk,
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
            settings.completionNotify = COMPLETION_NOTIFY_MODES.includes(value)
                ? value
                : DEFAULT_SETTINGS.completionNotify;
            settings.completionToast = settings.completionNotify !== "off";
            target.value = settings.completionNotify;
            // M1：切换提醒方式只保存状态，不隐式请求权限；授权由常驻按钮触发。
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
            // 这一项和上面几个不一样：填错了不是「不改」，而是明确回退到默认值。
            // 候选上限是正文搜索的闸门，留空或填成 0 会让搜索静默失效，
            // 而用户看不出任何异常——所以宁可把输入框改回 60 让他看见。
            settings[key] = normalizeContentScanLimit(target.value);
            // 真实浏览器里 input.value 赋值会隐式转字符串，这里显式写 String()
            // 不依赖那层隐式转换，测试里装的 DOM 桩也就不用跟着模拟。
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

/** 设置分类图标：纯内联 SVG，跟随思源主题色，不依赖外部资源。 */
const SETTINGS_ICONS = {
    general: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
    notify: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 9a6 6 0 0 0-12 0c0 6-2.5 7-2.5 8.5h17C20.5 16 18 15 18 9z"/><path d="M10 21h4"/></svg>',
    content: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 12h6M9 16h6"/></svg>',
    hotkeys: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M8 13h8"/></svg>',
    diagnostics: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>',
};

/**
 * 设置面板内容：宽屏为左侧分类导航 + 右侧分类内容卡片，窄屏由 CSS 切成
 * 顶部横向分类 + 单列滚动。所有控件始终保留在 DOM 中，切换分类只切换
 * hidden / is-active，既有设置逻辑与测试选择器保持不变。
 */
function buildSettingsContent(settings, L, prefix) {
    const navButton = (id, label, active) =>
        '<button type="button" class="agent-tabs-settings__nav-item' + (active ? " is-active" : "") + '"' +
        ' id="' + prefix + '-tab-' + id + '" data-settings-nav="' + id + '" role="tab"' +
        ' aria-selected="' + (active ? "true" : "false") + '" aria-controls="' + prefix + '-pane-' + id + '"' +
        ' tabindex="' + (active ? "0" : "-1") + '">' +
        '<span class="agent-tabs-settings__nav-icon" aria-hidden="true">' + SETTINGS_ICONS[id] + '</span>' +
        '<span>' + label + '</span></button>';

    const pane = (id, title, body) =>
        '<section class="agent-tabs-settings__pane" id="' + prefix + '-pane-' + id + '"' +
        ' data-settings-pane="' + id + '" role="tabpanel" aria-labelledby="' + prefix + '-tab-' + id + '"' +
        ' tabindex="0">' +
        '<h3 class="agent-tabs-settings__pane-title">' + title + '</h3>' + body + '</section>';

    const general = pane("general", L.settingsNavGeneral,
        '<div class="agent-tabs-settings__group">' +
        row("pollInterval", L.pollInterval,
            '<input class="b3-text-field b3-text-field--text" data-setting="pollInterval"' +
            ' type="number" min="' + SETTINGS_LIMITS.pollInterval[0] + '"' +
            ' max="' + SETTINGS_LIMITS.pollInterval[1] + '" step="5"' +
            ' value="' + settings.pollInterval + '">') +
        row("maxTabWidth", L.maxTabWidth,
            '<input class="b3-text-field b3-text-field--text" data-setting="maxTabWidth"' +
            ' type="number" min="' + SETTINGS_LIMITS.maxTabWidth[0] + '"' +
            ' max="' + SETTINGS_LIMITS.maxTabWidth[1] + '" step="8"' +
            ' value="' + settings.maxTabWidth + '">') +
        "</div>" +
        '<div class="agent-tabs-settings__hint">' + L.hint + "</div>");

    const notify = pane("notify", L.settingsNavNotify,
        '<div class="agent-tabs-settings__group">' +
        row("completionNotify", L.completionNotify,
            '<select class="b3-select fn__flex-center" data-setting="completionNotify">' +
            notifyOption("system", L.completionNotifySystem, settings.completionNotify) +
            notifyOption("toast", L.completionNotifyToast, settings.completionNotify) +
            notifyOption("off", L.completionNotifyOff, settings.completionNotify) +
            "</select>") +
        "</div>" +
        '<div class="agent-tabs-settings__hint" data-role="notify-hint"></div>' +
        '<div class="agent-tabs-settings__group">' +
        row("notifyStatus", L.notifyStatus,
            '<span class="agent-tabs-settings__usage" data-role="notify-status"></span>') +
        '<div class="agent-tabs-settings__hint" data-role="notify-effective"></div>' +
        '<div class="agent-tabs-settings__actions" data-role="notify-actions"></div>' +
        "</div>");

    const content = pane("content", L.settingsNavContent,
        '<div class="agent-tabs-settings__group">' +
        row("contentScanLimit", L.contentScanLimit,
            '<input class="b3-text-field b3-text-field--text" data-setting="contentScanLimit"' +
            ' type="number" min="' + SETTINGS_LIMITS.contentScanLimit[0] + '"' +
            ' max="' + SETTINGS_LIMITS.contentScanLimit[1] + '" step="1"' +
            ' value="' + settings.contentScanLimit + '">') +
        row("searchScope", L.contentIndexScope,
            '<select class="b3-select fn__flex-center" data-setting="searchScope">' +
            scopeOption("text", L.contentIndexScopeText, settings.searchScope) +
            scopeOption("extended", L.contentIndexScopeExtended, settings.searchScope) +
            "</select>") +
        '<div class="agent-tabs-settings__hint" data-role="scope-hint">' + L.contentIndexScopeHint + "</div>" +
        row("persistContentIndex", L.persistContentIndex,
            '<input class="b3-switch fn__flex-center" data-setting="persistContentIndex"' +
            ' type="checkbox"' + (settings.persistContentIndex ? " checked" : "") + ">") +
        '<div class="agent-tabs-settings__hint" data-role="persist-hint">' + L.persistHint + "</div>" +
        row("contentIndexUsage", L.contentIndexUsage,
            '<span class="agent-tabs-settings__usage" data-role="content-usage">' +
            L.contentIndexUsageLoading + "</span>") +
        row("contentIndexUpdated", L.contentIndexUpdated,
            '<span class="agent-tabs-settings__usage" data-role="content-updated">' +
            L.contentIndexUpdatedLoading + "</span>") +
        "</div>" +
        '<div class="agent-tabs-settings__actions">' +
        '<button class="b3-button b3-button--outline" data-action="clear-content">' + L.contentClearIndex + "</button>" +
        "</div>");

    const hotkeys = pane("hotkeys", L.settingsNavHotkeys,
        '<div class="agent-tabs-settings__group">' +
        row("hotkeys", L.hotkeys,
            '<input class="b3-switch fn__flex-center" data-setting="hotkeys" type="checkbox"' +
            (settings.hotkeys ? " checked" : "") + ">") +
        '<div class="agent-tabs-settings__hint" data-role="hotkey-hint">' +
        L.arrowHint + "<br>" + L.hotkeyScopeHint + "</div>" +
        row("hotkeyScope", L.hotkeyScope,
            '<select class="b3-select fn__flex-center" data-setting="hotkeyScope">' +
            '<option value="visible"' + (settings.hotkeyScope === "visible" ? " selected" : "") + ">" +
            L.hotkeyScopeVisible + "</option>" +
            '<option value="panel"' + (settings.hotkeyScope === "panel" ? " selected" : "") + ">" +
            L.hotkeyScopePanel + "</option></select>") +
        "</div>" +
        '<div class="agent-tabs-settings__group">' +
        HOTKEY_DEFINITIONS.map((definition) => hotkeyRow(definition, settings, L)).join("") +
        "</div>" +
        '<div class="agent-tabs-settings__actions">' +
        '<button class="b3-button b3-button--outline" data-action="reset-hotkeys">' + L.hotkeyReset + "</button>" +
        '<button class="b3-button b3-button--outline" data-action="hotkey-help">' + L.hotkeyHelp + "</button>" +
        "</div>");

    const diagnostics = pane("diagnostics", L.settingsNavDiagnostics,
        '<div class="agent-tabs-settings__group">' +
        '<div class="agent-tabs-settings__actions">' +
        '<button class="b3-button b3-button--outline" data-action="diagnose">' + L.diagnose + "</button>" +
        '<button class="b3-button b3-button--outline" data-action="copy">' + L.diagnoseCopy + "</button>" +
        "</div>" +
        '<pre class="agent-tabs-settings__diag" data-role="diag"></pre>' +
        "</div>");

    return '<div class="b3-dialog__content agent-tabs-settings">' +
        '<div class="agent-tabs-settings__layout">' +
        '<nav class="agent-tabs-settings__nav" role="tablist" aria-label="' + L.settingsNavLabel + '">' +
        navButton("general", L.settingsNavGeneral, true) +
        navButton("notify", L.settingsNavNotify, false) +
        navButton("content", L.settingsNavContent, false) +
        navButton("hotkeys", L.settingsNavHotkeys, false) +
        navButton("diagnostics", L.settingsNavDiagnostics, false) +
        "</nav>" +
        '<div class="agent-tabs-settings__panels">' +
        general + notify + content + hotkeys + diagnostics +
        "</div>" +
        "</div></div>";
}

/**
 * 确认对话框。思源的 confirm 没有 Promise 版本，这里自己搭一个：
 * 只在点确认按钮时返回 true，点遮罩或 Esc 都算取消。
 */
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
        const dialog = new Dialog({
            title: options.title,
            width: options.width || "360px",
            content: '<div class="b3-dialog__content">' +
                '<div class="b3-dialog__action">' + options.content + "</div>" +
                '<div class="agent-tabs-settings__actions">' +
                '<button class="b3-button b3-button--text" data-action="cancel">' + options.cancelLabel + "</button>" +
                '<button class="b3-button b3-button--cancel" data-action="ok">' + options.okLabel + "</button>" +
                "</div></div>",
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
        okLabel: L.confirm,
    });
}

function notifyOption(value, label, current) {
    return '<option value="' + value + '"' + (value === current ? " selected" : "") + ">" + label + "</option>";
}

function scopeOption(value, label, current) {
    return '<option value="' + value + '"' + (value === current ? " selected" : "") + ">" + label + "</option>";
}

function hotkeyLabel(definition, L) {
    return definition.labelKey === "hotkeyJump"
        ? L.hotkeyJump.replace("${n}", String(definition.jumpIndex))
        : L[definition.labelKey];
}

function hotkeyRow(definition, settings, L) {
    const raw = settings[definition.setting];
    const binding = raw === ""
        ? L.hotkeyNoBinding
        : (normalizeHotkey(raw) || definition.defaultBinding);
    return '<div class="agent-tabs-settings__row" data-row="' + definition.setting + '">' +
        '<span class="agent-tabs-settings__label">' + hotkeyLabel(definition, L) + "</span>" +
        '<span class="agent-tabs-settings__hotkey-control">' +
        '<code class="agent-tabs-settings__hotkey" data-hotkey-value="' + definition.setting + '">' +
        binding + "</code>" +
        '<button class="b3-button b3-button--text" data-action="record-hotkey" data-hotkey-setting="' +
        definition.setting + '">' + L.hotkeyModify + "</button></span></div>";
}

/** 把 ${name} 占位符替换成对应文本；没给值的占位符原样保留。 */
function fillLabel(template, values) {
    return String(template).replace(/\$\{(\w+)\}/g, (match, name) =>
        Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match);
}

/** 时间戳转成稳定的本地时间文本；无效时间原样返回。 */
function formatTime(timestamp) {
    const value = Number(timestamp);
    const date = new Date(value);
    if (!Number.isFinite(value) || Number.isNaN(date.getTime())) {
        return String(timestamp);
    }
    const pad = (number) => String(number).padStart(2, "0");
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
        " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
}

/** 字节数转成便于阅读的大小。 */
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
    return '<div class="agent-tabs-settings__row" data-row="' + setting + '">' +
        '<span class="agent-tabs-settings__label">' + label + "</span>" +
        control +
        "</div>";
}
