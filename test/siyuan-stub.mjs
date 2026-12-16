/**
 * 测试用的最小 siyuan 模块替身。
 *
 * 查找器直接 import "siyuan" 拿 Dialog，Node 里没有这个包，
 * 所以测试用 module.registerHooks 把解析结果指到这里（见 picker-actions.test.js）。
 *
 * 只实现插件真正用到的那几个成员：Dialog / showMessage / Plugin / Menu / fetchPost。
 */

/** 记下每一次对话框实例，测试里要按顺序断言「谁先销毁、谁后打开」。 */
export const dialogs = [];
export const messages = [];

export class Dialog {
    constructor(options) {
        const opts = options || {};
        this.options = opts;
        this.destroyed = false;
        this.title = opts.title || "";
        // 真实的 Dialog 会把 content 挂到 .b3-dialog__content 下；
        // 这里用一个普通的 div 顶上，测试自己把它接进 document。
        const doc = globalThis.document;
        this.element = doc ? doc.createElement("div") : null;
        if (this.element) {
            this.element.innerHTML = '<div class="b3-dialog__content">' +
                String(opts.content || "") + "</div>";
            // 真 Dialog 会把元素挂进 document；这里也挂上，
            // 否则 isConnected 恒为真，测不出「销毁后不该再动 DOM」。
            if (doc.body) {
                doc.body.appendChild(this.element);
            }
        }
        this.content = this.element ? this.element.querySelector(".b3-dialog__content") : null;
        dialogs.push(this);
    }

    destroy() {
        this.destroyed = true;
        if (this.element) {
            this.element.remove();
        }
        this.options.destroyCallback?.(this.options);
    }
}

export function showMessage(message) {
    messages.push(String(message == null ? "" : message));
}

export class Plugin {
    constructor() {}

    onload() {}

    onunload() {}

    onLayoutReady() {}

    openSetting() {
        this.baseOpenSettingCalled = true;
    }
}

export class Menu {
    constructor() {
        this.items = [];
    }

    addItem(item) {
        this.items.push(item);
        return this;
    }

    addSeparator() {
        return this;
    }

    open() {}
}

export function fetchPost() {
    return Promise.resolve({code: 0, data: {}});
}

/** 每轮测试开头清一遍，避免跨用例互相污染。 */
export function resetStub() {
    dialogs.length = 0;
    messages.length = 0;
}

export default {Dialog, showMessage, Plugin, Menu, fetchPost};
