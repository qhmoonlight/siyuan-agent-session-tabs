/**
 * 极简 DOM 实现，仅供测试使用。
 *
 * 只实现插件真正用到的部分：元素树、classList、属性、一个够用的
 * 选择器子集（tag / .class / [attr] / [attr="v"] / 组合 / 逗号并列）、
 * closest、事件派发、focus 与滚动属性。
 *
 * 故意不追求完整：不实现布局、不实现 CSS 级联、不实现真实的
 * innerHTML 解析错误恢复。够用就好——测试要守的是插件行为，不是浏览器。
 */

export class StubClassList {
    constructor(element) {
        this.element = element;
        this.set = new Set();
    }

    add(...names) {
        for (const name of names) {
            if (name) {
                this.set.add(name);
            }
        }
        this.sync();
    }

    remove(...names) {
        for (const name of names) {
            this.set.delete(name);
        }
        this.sync();
    }

    toggle(name, force) {
        const on = force === undefined ? !this.set.has(name) : !!force;
        if (on) {
            this.set.add(name);
        } else {
            this.set.delete(name);
        }
        this.sync();
        return on;
    }

    contains(name) {
        return this.set.has(name);
    }

    sync() {
        this.element._className = Array.from(this.set).join(" ");
    }

    static from(element, text) {
        const list = new StubClassList(element);
        for (const name of String(text || "").split(/\s+/)) {
            if (name) {
                list.set.add(name);
            }
        }
        return list;
    }
}

export class StubText {
    constructor(text) {
        this.nodeType = 3;
        this.textContent = String(text);
        this.parentElement = null;
    }
}

export class StubElement {
    constructor(tagName) {
        this.nodeType = 1;
        this.tagName = String(tagName || "div").toUpperCase();
        this.children = [];
        this.parentElement = null;
        this.attributes = new Map();
        this.classList = new StubClassList(this);
        this._className = "";
        this._innerHTML = "";
        this.style = {};
        this.hidden = false;
        this.listeners = new Map();
        this.title = "";
        this.value = "";
        this.checked = false;
        this.focused = false;
        this.scrollLeft = 0;
        this.scrollWidth = 0;
        this.clientWidth = 0;
        this.ownerDocument = null;
        this.textContent_ = "";
    }

    get className() {
        return this._className;
    }

    set className(value) {
        this.classList = StubClassList.from(this, value);
        this._className = String(value || "");
    }

    get innerHTML() {
        return this._innerHTML;
    }

    set innerHTML(value) {
        this._innerHTML = String(value == null ? "" : value);
        this.children = [];
        for (const node of parseHTML(this._innerHTML)) {
            this.appendChild(node);
        }
    }

    get isConnected() {
        let node = this;
        while (node.parentElement) {
            node = node.parentElement;
        }
        return node === this.ownerDocument || node.__isRoot === true || this.__connected === true;
    }

    get textContent() {
        const parts = [];
        const walk = (node) => {
            if (node.nodeType === 3) {
                parts.push(node.textContent);
                return;
            }
            if (node.__text !== undefined && node.children.length === 0) {
                parts.push(node.__text);
                return;
            }
            for (const child of node.children) {
                walk(child);
            }
        };
        walk(this);
        return parts.join("");
    }

    set textContent(value) {
        this.children = [];
        this.__text = String(value == null ? "" : value);
    }

    get firstChild() {
        return this.children[0] || null;
    }

    get lastElementChild() {
        return this.children.length ? this.children[this.children.length - 1] : null;
    }

    get previousElementSibling() {
        if (!this.parentElement) {
            return null;
        }
        const siblings = this.parentElement.children;
        const index = siblings.indexOf(this);
        return index > 0 ? siblings[index - 1] : null;
    }

    appendChild(node) {
        if (node.parentElement) {
            node.parentElement.children = node.parentElement.children.filter((item) => item !== node);
        }
        node.parentElement = this;
        node.ownerDocument = this.ownerDocument || this;
        this.children.push(node);
        return node;
    }

    insertBefore(node, reference) {
        if (!reference) {
            return this.appendChild(node);
        }
        if (node.parentElement) {
            node.parentElement.children = node.parentElement.children.filter((item) => item !== node);
        }
        node.parentElement = this;
        node.ownerDocument = this.ownerDocument || this;
        const index = this.children.indexOf(reference);
        this.children.splice(index < 0 ? this.children.length : index, 0, node);
        return node;
    }

    removeChild(node) {
        this.children = this.children.filter((item) => item !== node);
        node.parentElement = null;
        return node;
    }

    remove() {
        if (this.parentElement) {
            this.parentElement.removeChild(this);
        }
    }

    replaceWith(node) {
        const parent = this.parentElement;
        if (!parent) {
            return;
        }
        const index = parent.children.indexOf(this);
        parent.children[index] = node;
        node.parentElement = parent;
        node.ownerDocument = parent.ownerDocument;
        this.parentElement = null;
    }

    after(node) {
        const parent = this.parentElement;
        if (!parent) {
            return;
        }
        const index = parent.children.indexOf(this);
        parent.children.splice(index + 1, 0, node);
        node.parentElement = parent;
        node.ownerDocument = parent.ownerDocument;
    }

    /**
     * 只实现插件用到的 beforeend / afterend 两种位置。
     *
     * 查找器的状态区是一段段拼出来的（文字 + 分隔符 + 文字），
     * 真实浏览器里 insertAdjacentHTML 会解析 HTML，这里复用同一个解析器。
     */
    insertAdjacentHTML(position, html) {
        const nodes = parseHTML(String(html == null ? "" : html));
        if (position === "beforeend") {
            for (const node of nodes) {
                this.appendChild(node);
            }
            return;
        }
        if (position === "afterend") {
            for (const node of nodes) {
                this.after(node);
            }
            return;
        }
        throw new Error("dom-stub: 未实现的 insertAdjacentHTML 位置 " + position);
    }

    setAttribute(name, value) {
        this.attributes.set(String(name), String(value));
        if (name === "class") {
            this.className = value;
        }
    }

    getAttribute(name) {
        return this.attributes.has(String(name)) ? this.attributes.get(String(name)) : null;
    }

    hasAttribute(name) {
        return this.attributes.has(String(name));
    }

    removeAttribute(name) {
        this.attributes.delete(String(name));
    }

    addEventListener(type, handler) {
        if (!this.listeners.has(type)) {
            this.listeners.set(type, []);
        }
        this.listeners.get(type).push(handler);
    }

    removeEventListener(type, handler) {
        if (!this.listeners.has(type)) {
            return;
        }
        this.listeners.set(type, this.listeners.get(type).filter((item) => item !== handler));
    }

    dispatchEvent(event) {
        event.target = event.target || this;
        const stack = [];
        let node = this;
        while (node) {
            stack.push(node);
            node = node.parentElement;
        }
        for (const current of stack) {
            const handlers = current.listeners.get(event.type) || [];
            for (const handler of handlers.slice()) {
                handler.call(current, event);
                if (event.__stop) {
                    return !event.defaultPrevented;
                }
            }
        }
        return !event.defaultPrevented;
    }

    click() {
        this.dispatchEvent(makeEvent("click", {}));
    }

    focus() {
        if (this.ownerDocument) {
            if (this.ownerDocument.activeElement && this.ownerDocument.activeElement !== this) {
                this.ownerDocument.activeElement.focused = false;
            }
            this.ownerDocument.activeElement = this;
        }
        this.focused = true;
    }

    blur() {
        this.focused = false;
        if (this.ownerDocument && this.ownerDocument.activeElement === this) {
            this.ownerDocument.activeElement = null;
        }
    }

    select() {
        this.selected = true;
    }

    scrollIntoView() {
        this.scrolledIntoView = (this.scrolledIntoView || 0) + 1;
    }

    getBoundingClientRect() {
        // 定位相关的用例需要真实尺寸（面板/按钮/浮层各不相同），
        // 默认给一个非零矩形，用例里可用 setRect 覆盖。
        if (this.rect) {
            const rect = this.rect;
            return {
                left: rect.left,
                top: rect.top,
                right: rect.left + rect.width,
                bottom: rect.top + rect.height,
                width: rect.width,
                height: rect.height,
            };
        }
        return {left: 0, top: 0, right: 100, bottom: 20, width: 100, height: 20};
    }

    /** 只有测试会调用：显式指定尺寸与位置，用来模拟面板展开中/离屏等情况。 */
    setRect(left, top, width, height) {
        this.rect = {left, top, width, height};
        return this;
    }

    get offsetWidth() {
        return this.rect ? this.rect.width : 0;
    }

    get offsetHeight() {
        return this.rect ? this.rect.height : 0;
    }

    contains(node) {
        let current = node;
        while (current) {
            if (current === this) {
                return true;
            }
            current = current.parentElement;
        }
        return false;
    }

    matches(selector) {
        return parseSelector(selector).some((part) => matchesPart(this, part));
    }

    closest(selector) {
        const parts = parseSelector(selector);
        let node = this;
        while (node && node.nodeType === 1) {
            if (parts.some((part) => matchesPart(node, part))) {
                return node;
            }
            node = node.parentElement;
        }
        return null;
    }

    querySelector(selector) {
        return this.querySelectorAll(selector)[0] || null;
    }

    querySelectorAll(selector) {
        const parts = parseSelector(selector);
        const result = [];
        const walk = (node) => {
            for (const child of node.children) {
                if (child.nodeType !== 1) {
                    continue;
                }
                if (parts.some((part) => matchesPart(child, part))) {
                    result.push(child);
                }
                walk(child);
            }
        };
        walk(this);
        result.forEach = Array.prototype.forEach.bind(result);
        return result;
    }
}

/* ---------- 选择器 ---------- */

function parseSelector(selector) {
    return String(selector).split(",").map((piece) => {
        const text = piece.trim();
        const part = {tag: "", classes: [], attrs: []};
        const classRe = /\.([a-zA-Z0-9_-]+)/g;
        let match;
        while ((match = classRe.exec(text)) !== null) {
            part.classes.push(match[1]);
        }
        const attrRe = /\[([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g;
        while ((match = attrRe.exec(text)) !== null) {
            part.attrs.push({name: match[1], value: match[2] !== undefined ? match[2]
                : (match[3] !== undefined ? match[3] : match[4])});
        }
        const tagMatch = /^([a-zA-Z][a-zA-Z0-9]*)/.exec(text);
        if (tagMatch) {
            part.tag = tagMatch[1].toUpperCase();
        }
        return part;
    });
}

function matchesPart(element, part) {
    if (part.tag && element.tagName !== part.tag) {
        return false;
    }
    for (const name of part.classes) {
        if (!element.classList.contains(name)) {
            return false;
        }
    }
    for (const attr of part.attrs) {
        if (!element.attributes.has(attr.name)) {
            return false;
        }
        if (attr.value !== undefined && element.attributes.get(attr.name) !== attr.value) {
            return false;
        }
    }
    return true;
}

/* ---------- 极简 HTML 解析 ---------- */

const VOID_TAGS = new Set(["br", "img", "input", "hr", "meta", "link", "use", "path"]);

function parseHTML(html) {
    const root = {children: []};
    const stack = [root];
    let index = 0;
    const text = String(html);

    while (index < text.length) {
        const lt = text.indexOf("<", index);
        if (lt < 0) {
            pushText(stack[stack.length - 1], text.slice(index));
            break;
        }
        if (lt > index) {
            pushText(stack[stack.length - 1], text.slice(index, lt));
        }
        const gt = text.indexOf(">", lt);
        if (gt < 0) {
            break;
        }
        const raw = text.slice(lt + 1, gt).trim();
        index = gt + 1;
        if (!raw) {
            continue;
        }
        if (raw.startsWith("/")) {
            if (stack.length > 1) {
                stack.pop();
            }
            continue;
        }
        const selfClosing = raw.endsWith("/");
        const body = selfClosing ? raw.slice(0, -1).trim() : raw;
        const spaceAt = body.search(/\s/);
        const tagName = (spaceAt < 0 ? body : body.slice(0, spaceAt)).toLowerCase();
        if (!tagName || tagName === "!doctype") {
            continue;
        }
        const element = new StubElement(tagName);
        const attrText = spaceAt < 0 ? "" : body.slice(spaceAt);
        const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
        let attrMatch;
        while ((attrMatch = attrRe.exec(attrText)) !== null) {
            const name = attrMatch[1];
            const value = attrMatch[2] !== undefined ? attrMatch[2]
                : (attrMatch[3] !== undefined ? attrMatch[3] : (attrMatch[4] !== undefined ? attrMatch[4] : ""));
            element.setAttribute(name, value);
        }
        // 注意：这里必须把 parentElement 接上，不能只 push 进 children。
        // 事件冒泡、isConnected、closest 都靠这条父链；漏接的话
        // 解析出来的子节点会变成孤岛，往容器上挂的监听永远收不到。
        const parent = stack[stack.length - 1];
        parent.children.push(element);
        element.parentElement = parent.nodeType === 1 ? parent : null;
        if (element.parentElement) {
            element.ownerDocument = parent.ownerDocument || element.ownerDocument;
        }
        if (!selfClosing && !VOID_TAGS.has(tagName)) {
            stack.push(element);
        }
    }

    return root.children;
}

function pushText(parent, value) {
    const trimmed = String(value);
    if (trimmed.trim() === "" && parent.__text !== undefined) {
        return;
    }
    const node = new StubText(trimmed);
    node.parentElement = parent.nodeType === 1 ? parent : null;
    if (node.parentElement) {
        node.ownerDocument = parent.ownerDocument || node.ownerDocument;
    }
    parent.children.push(node);
}

/* ---------- 事件 ---------- */

export function makeEvent(type, options) {
    const event = Object.assign({
        type,
        target: null,
        defaultPrevented: false,
        preventDefault() {
            this.defaultPrevented = true;
        },
        stopPropagation() {
            this.__stop = true;
        },
    }, options || {});
    return event;
}

/* ---------- document ---------- */

export function createDocument() {
    const doc = new StubElement("#document");
    doc.nodeType = 9;
    doc.__isRoot = true;
    doc.ownerDocument = doc;
    doc.activeElement = null;
    doc.visibilityState = "visible";
    // 真实 document 上的这两个工厂方法，插件里到处在用。
    doc.createElement = (tagName) => {
        const el = new StubElement(tagName);
        el.ownerDocument = doc;
        return el;
    };
    doc.createElementNS = (namespace, tagName) => doc.createElement(tagName);
    doc.createTextNode = (text) => {
        const node = new StubText(text);
        node.ownerDocument = doc;
        return node;
    };
    doc.body = new StubElement("body");
    doc.body.ownerDocument = doc;
    doc.body.__connected = true;
    doc.appendChild(doc.body);
    return doc;
}

export function createElementFactory(doc) {
    return (tagName) => {
        const el = new StubElement(tagName);
        el.ownerDocument = doc;
        return el;
    };
}

export function createEventClass() {
    return function StubMouseEvent(type, options) {
        return makeEvent(type, options || {});
    };
}

export {StubElement as Element};
