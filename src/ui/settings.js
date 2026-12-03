/**
 * 设置面板。
 *
 * 设置项与 0.2.x 完全一致，只多了一个「其他会话完成时弹出提示」。
 * 诊断文本走同一个方法渲染，复制失败时保留文本让用户自己选中。
 */
import {Dialog, showMessage} from "siyuan";
import {SETTINGS_LIMITS} from "../constants.js";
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
            '<div class="agent-tabs-settings__hint">' + L.hint + "<br>" + L.arrowHint + "</div>" +
            '<div class="agent-tabs-settings__actions">' +
            '<button class="b3-button b3-button--outline" data-action="diagnose">' + L.diagnose + "</button>" +
            '<button class="b3-button b3-button--outline" data-action="copy">' + L.diagnoseCopy + "</button>" +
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
    return '<div class="agent-tabs-settings__row" data-row="' + setting + '">' +
        '<span class="agent-tabs-settings__label">' + label + "</span>" +
        control +
        "</div>";
}
