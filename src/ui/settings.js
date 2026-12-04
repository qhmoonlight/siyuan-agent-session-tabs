/**
 * 设置面板。
 *
 * 设置项与 0.2.x 完全一致，只多了一个「其他会话完成时弹出提示」。
 * 诊断文本走同一个方法渲染，复制失败时保留文本让用户自己选中。
 */
import {Dialog, showMessage} from "siyuan";
import {SETTINGS_LIMITS, normalizeContentScanLimit} from "../constants.js";
import {clamp} from "../utils/dom.js";

export function openSettingsDialog(plugin) {
    const L = plugin.L;
    const settings = plugin.settings;

    const dialog = new Dialog({
        title: L.settings,
        width: "480px",
        content: '<div class="b3-dialog__content agent-tabs-settings">' +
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
            row("hotkeys", L.hotkeys,
                '<input class="b3-switch fn__flex-center" data-setting="hotkeys" type="checkbox"' +
                (settings.hotkeys ? " checked" : "") + ">") +
            row("completionToast", L.completionToast,
                '<input class="b3-switch fn__flex-center" data-setting="completionToast" type="checkbox"' +
                (settings.completionToast ? " checked" : "") + ">") +
            row("contentScanLimit", L.contentScanLimit,
                '<input class="b3-text-field b3-text-field--text" data-setting="contentScanLimit"' +
                ' type="number" min="' + SETTINGS_LIMITS.contentScanLimit[0] + '"' +
                ' max="' + SETTINGS_LIMITS.contentScanLimit[1] + '" step="1"' +
                ' value="' + settings.contentScanLimit + '">') +
            row("persistContentIndex", L.persistContentIndex,
                '<input class="b3-switch fn__flex-center" data-setting="persistContentIndex"' +
                ' type="checkbox"' + (settings.persistContentIndex ? " checked" : "") + ">") +
            '<div class="agent-tabs-settings__hint">' + L.hint + "<br>" + L.arrowHint + "</div>" +
            '<div class="agent-tabs-settings__actions">' +
            '<button class="b3-button b3-button--outline" data-action="diagnose">' + L.diagnose + "</button>" +
            '<button class="b3-button b3-button--outline" data-action="copy">' + L.diagnoseCopy + "</button>" +
            '<button class="b3-button b3-button--outline" data-action="clear-content">' + L.contentClearIndex + "</button>" +
            "</div>" +
            '<pre class="agent-tabs-settings__diag" data-role="diag"></pre>' +
            "</div>",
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

    root.addEventListener("change", (event) => {
        const target = event.target;
        if (!(target instanceof Element)) {
            return;
        }
        const key = target.getAttribute("data-setting");
        if (!key) {
            return;
        }
        if (key === "hotkeys" || key === "completionToast" || key === "persistContentIndex") {
            settings[key] = !!target.checked;
            if (key === "hotkeys") {
                plugin.applyHotkeys();
            }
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

    return dialog;
}

/**
 * 确认对话框。思源的 confirm 没有 Promise 版本，这里自己搭一个：
 * 只在点「清除」按钮时自己关，点遮罩或 Esc 都算取消。
 */
function confirmClear(L) {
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
            title: L.contentClearTitle,
            width: "360px",
            content: '<div class="b3-dialog__content">' +
                '<div class="b3-dialog__action">' + L.contentClearConfirm + "</div>" +
                '<div class="agent-tabs-settings__actions">' +
                '<button class="b3-button b3-button--text" data-action="cancel">' + L.cancel + "</button>" +
                '<button class="b3-button b3-button--cancel" data-action="ok">' + L.confirm + "</button>" +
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

function row(setting, label, control) {
    return '<div class="agent-tabs-settings__row" data-row="' + setting + '">' +
        '<span class="agent-tabs-settings__label">' + label + "</span>" +
        control +
        "</div>";
}
