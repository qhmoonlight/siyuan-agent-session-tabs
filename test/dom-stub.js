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

/**
 * 只取元素子节点。
 *
 * 真实 DOM 里 `children` 只含元素节点，文本节点在 `childNodes` 里；
 * 桩如果两者返回同一个数组，靠 `children` 遍历的代码会把文本节点也算进去，
 * 在测试里过、到实机上因为拿不到文本节点而失效。所以这里必须分开。
 */
/** 只含元素节点的只读视图，语义对齐真实 DOM 的 HTMLCollection。 */
class StubCollection {
    constructor(nodes) {
        this._list = nodes;
        this.length = nodes.length;
        for (let index = 0; index < nodes.length; index++) {
            this[index] = nodes[index];
        }
    }

    item(index) {
        return this._list[index] || null;
    }

    namedItem() {
        return null;
    }

    /**
     * NodeList 在实机上有 forEach，所以桩也保留它——
     * 这是唯一一个能让「照实机写」的代码在桩里同样跑通的数组式方法。
     * slice/map/filter/indexOf 一律不提供：实机的 NodeList 和
     * HTMLCollection 都没有这些，桩里提供就等于放行 bug。
     */
    forEach(callback, thisArg) {
        for (let index = 0; index < this._list.length; index++) {
            callback.call(thisArg, this._list[index], index, this);
        }
    }

    * [Symbol.iterator]() {
        for (const node of this._list) {
            yield node;
        }
    }
}

function elementNodes(element) {
    if (!element) {
        return new StubCollection([]);
    }
    return new StubCollection((element._nodes || []).filter((node) => node.nodeType === 1));
}

/** 从父节点上摘掉，不接 parentElement。 */
function detach(node) {
    const parent = node.parentElement;
    if (!parent) {
        return;
    }
    parent._nodes = (parent._nodes || []).filter((item) => item !== node);
    node.parentElement = null;
}

export class StubText {
    constructor(text) {
        this.nodeType = 3;
        this.textContent = String(text);
        this.parentElement = null;
    }

    // 真实 DOM 的文本节点也有 childNodes，只是永远为空。
    // 走 childNodes 遍历的代码（比如正文查找）遇到 undefined 会直接崩。
    get childNodes() {
        return [];
    }

    /**
     * 在 offset 处把文本节点切成两段，返回后半段。
     *
     * 会话内查找要把命中那一段单独包进 <mark>，靠的就是这个：
     * 先在起点切一刀、再在长度处切一刀，中间那段正好是命中文字。
     * 桩里也得有，否则包裹逻辑在测试里走不到。
     */
    splitText(offset) {
        const text = String(this.textContent || "");
        const at = Math.max(0, Math.min(offset, text.length));
        const head = text.slice(0, at);
        const tail = text.slice(at);
        const node = new StubText(tail);
        node.ownerDocument = this.ownerDocument;
        this.textContent = head;
        const parent = this.parentElement;
        if (parent) {
            const index = parent.childNodes.indexOf(this);
            parent.childNodes.splice(index < 0 ? parent.childNodes.length : index + 1, 0, node);
            node.parentElement = parent;
        }
        return node;
    }
}

export class StubElement {
    constructor(tagName) {
        this.nodeType = 1;
        this.tagName = String(tagName || "div").toUpperCase();
        this._nodes = [];
        this.parentElement = null;
        this.attributes = new Map();
        this.classList = new StubClassList(this);
        this._className = "";
        this._innerHTML = "";
        this.style = {};
        this.hidden = false;
        this.listeners = new Map();
        this.title = "";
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
        this._nodes = [];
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
            if (node.__text !== undefined && node.childNodes.length === 0) {
                parts.push(node.__text);
                return;
            }
            for (const child of node.childNodes) {
                walk(child);
            }
        };
        walk(this);
        return parts.join("");
    }

    set textContent(value) {
        this._nodes = [];
        this.__text = String(value == null ? "" : value);
    }

    get childNodes() {
        return this._nodes;
    }

    /** 只含元素节点，和真实 DOM 的 HTMLCollection 语义一致。 */
    get children() {
        return elementNodes(this);
    }

    get firstChild() {
        return this._nodes[0] || null;
    }

    get lastElementChild() {
        return this._nodes.length ? this._nodes[this._nodes.length - 1] : null;
    }

    get previousElementSibling() {
        if (!this.parentElement) {
            return null;
        }
        const siblings = elementNodes(this.parentElement);
        let previous = null;
        for (let index = 0; index < siblings.length; index++) {
            if (siblings[index] === this) {
                return previous;
            }
            previous = siblings[index];
        }
        return null;
    }

    appendChild(node) {
        if (node.parentElement) {
            detach(node);
        }
        node.parentElement = this;
        node.ownerDocument = this.ownerDocument || this;
        this._nodes.push(node);
        return node;
    }

    insertBefore(node, reference) {
        if (!reference) {
            return this.appendChild(node);
        }
        if (node.parentElement) {
            detach(node);
        }
        node.parentElement = this;
        node.ownerDocument = this.ownerDocument || this;
        const index = this._nodes.indexOf(reference);
        this._nodes.splice(index < 0 ? this._nodes.length : index, 0, node);
        return node;
    }

    removeChild(node) {
        this._nodes = this._nodes.filter((item) => item !== node);
        node.parentElement = null;
        return node;
    }

    replaceChild(node, reference) {
        const index = this._nodes.indexOf(reference);
        if (index < 0) {
            return reference;
        }
        if (node.parentElement) {
            detach(node);
        }
        this._nodes[index] = node;
        node.parentElement = this;
        node.ownerDocument = this.ownerDocument || this;
        reference.parentElement = null;
        return reference;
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
        const index = parent.childNodes.indexOf(this);
        parent.childNodes[index] = node;
        node.parentElement = parent;
        node.ownerDocument = parent.ownerDocument;
        this.parentElement = null;
    }

    after(node) {
        const parent = this.parentElement;
        if (!parent) {
            return;
        }
        const index = parent.childNodes.indexOf(this);
        parent.childNodes.splice(index + 1, 0, node);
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
        // 真实浏览器会把 style="a:b;c:d" 解析进 element.style，
        // 桩不解析的话，靠 inline style 判断隐藏的逻辑就永远读不到值。
        if (name === "style") {
            applyInlineStyle(this.style, value);
        }
        // 真实浏览器里 <input value="60"> 会把 value 属性映射成 property，
        // 桩不映射的话，读 input.value 永远拿到空串，测设置面板就只能测个寂寞。
        // 注意 tagName 在桩里是大写（跟真实 DOM 一致），不能写 "input"。
        if (name === "value" && (this.tagName === "INPUT" || this.tagName === "SELECT" || this.tagName === "OPTION")) {
            this.value = String(value);
        }
        if (name === "checked" && this.tagName === "INPUT") {
            this.checked = value !== null && value !== "false";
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

    getClientRects() {
        // display:none 的元素没有布局盒，浏览器返回空列表。
        if (this.style.display === "none" || this.__computedDisplay === "none") {
            return [];
        }
        return [this.getBoundingClientRect()];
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
        return parseSelector(selector).some((parts) => matchesComplexSelector(this, parts));
    }

    closest(selector) {
        const selectors = parseSelector(selector);
        let node = this;
        while (node && node.nodeType === 1) {
            if (selectors.some((parts) => matchesComplexSelector(node, parts))) {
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
        const selectors = parseSelector(selector);
        const result = [];
        const walk = (node) => {
            for (const child of node.childNodes) {
                if (child.nodeType !== 1) {
                    continue;
                }
                if (selectors.some((parts) => matchesComplexSelector(child, parts))) {
                    result.push(child);
                }
                walk(child);
            }
        };
        walk(this);
        // 实机的 querySelectorAll 返回 NodeList：有 length、下标、forEach、
        // Symbol.iterator，但没有 slice/map/filter/indexOf。之前这里返回的是
        // 真数组，测试里写 .filter() 也能过，到了实机就炸——现在收回到
        // StubCollection，把这个后门堵上。
        return new StubCollection(result);
    }
}

/* ---------- 选择器 ---------- */

function parseSelector(selector) {
    return String(selector).split(",").map((piece) => {
        const text = piece.trim();
        // 支持后代组合器（以空白分隔的简单选择器序列）。目前用不到
        // 属性值里带空格的写法，和真实浏览器一样从右往左匹配。
        return text.split(/\s+/).filter(Boolean).map((part) => parseSimpleSelector(part));
    }).filter((parts) => parts.length > 0);
}

function parseSimpleSelector(text) {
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
}

function matchesComplexSelector(element, parts) {
    let index = parts.length - 1;
    if (index < 0 || !matchesPart(element, parts[index])) {
        return false;
    }
    index -= 1;
    let node = element.parentElement;
    while (index >= 0 && node) {
        if (node.nodeType === 1 && matchesPart(node, parts[index])) {
            index -= 1;
        }
        node = node.parentElement;
    }
    return index < 0;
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

/**
 * 把 style="display: none; visibility: hidden" 解析进桩元素的 style 对象。
 *
 * 只处理声明式写法，不处理 !important 与自定义属性——测试里用不到。
 */
function applyInlineStyle(style, value) {
    const text = String(value == null ? "" : value);
    for (const chunk of text.split(";")) {
        const at = chunk.indexOf(":");
        if (at < 0) {
            continue;
        }
        const rawName = chunk.slice(0, at).trim();
        const rawValue = chunk.slice(at + 1).trim();
        if (!rawName || !rawValue) {
            continue;
        }
        // CSS 里的 display 与 JS 里的 style.display 都是小驼峰，跟着转一下。
        const name = rawName.replace(/-([a-z])/g, (all, letter) => letter.toUpperCase());
        style[name] = rawValue;
    }
}

function parseHTML(html) {
    // 解析用的临时根，结构要跟 StubElement 的存储对齐：
    // 内容是 _nodes，children 只是「元素子节点」的视图。
    const root = {nodeType: 1, _nodes: []};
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
        if (!parent._nodes) {
            parent._nodes = [];
        }
        parent._nodes.push(element);
        element.parentElement = parent.nodeType === 1 ? parent : null;
        if (element.parentElement) {
            element.ownerDocument = parent.ownerDocument || element.ownerDocument;
        }
        if (!selfClosing && !VOID_TAGS.has(tagName)) {
            stack.push(element);
        }
    }

    return root._nodes;
}

/**
 * 把 HTML 实体还原成文本。
 *
 * 真实浏览器解析 innerHTML 时会把 &lt; 之类还原成对应字符，
 * textContent 读到的就是原始文本。桩如果只保留 &lt; 原文，
 * 断言「尖括号不能被当成标签」时就会两头都错：既不是标签，也不是原文。
 * 这里只处理转义最常见的五个实体。
 */
function decodeEntities(value) {
    return String(value)
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, "&");
}

function pushText(parent, value) {
    const trimmed = decodeEntities(String(value));
    if (trimmed.trim() === "" && parent.__text !== undefined) {
        return;
    }
    const node = new StubText(trimmed);
    node.parentElement = parent.nodeType === 1 ? parent : null;
    if (node.parentElement) {
        node.ownerDocument = parent.ownerDocument || node.ownerDocument;
    }
    if (!parent._nodes) {
        parent._nodes = [];
    }
    parent._nodes.push(node);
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
    // 查找条要往 head 里注入 ::highlight() 规则，真实 document 一定有 head，
    // 桩里没有的话 ensureHighlightStyles 会一路失败，测不出注入是否发生。
    doc.head = new StubElement("head");
    doc.head.ownerDocument = doc;
    doc.head.__connected = true;
    doc.appendChild(doc.head);
    doc.body = new StubElement("body");
    doc.body.ownerDocument = doc;
    doc.body.__connected = true;
    doc.appendChild(doc.body);
    // 只有三个工厂方法是不够的：find-mark 用 getElementById 判断样式注入
    // 是否做过，缺了它就永远重新注入一遍。
    // Range：find-mark 的主路径要把命中转成 Range 交给 CSS.highlights。
    // 桩只记起止位置，够断言「挂上去的是不是这一处」用。
    doc.createRange = () => ({
        startContainer: null,
        startOffset: 0,
        endContainer: null,
        endOffset: 0,
        collapsed: true,
        setStart(node, offset) {
            this.startContainer = node;
            this.startOffset = offset;
            this.collapsed = this.startContainer === this.endContainer
                && this.startOffset === this.endOffset;
        },
        setEnd(node, offset) {
            this.endContainer = node;
            this.endOffset = offset;
            this.collapsed = this.startContainer === this.endContainer
                && this.startOffset === this.endOffset;
        },
        toString() {
            const node = this.startContainer;
            if (!node || typeof node.textContent !== "string") {
                return "";
            }
            return node.textContent.slice(this.startOffset, this.endOffset);
        },
    });
    doc.getElementById = (id) => {
        const wanted = String(id);
        let found = null;
        const walk = (node) => {
            if (found) {
                return;
            }
            for (const child of node.childNodes) {
                if (child.nodeType !== 1) {
                    continue;
                }
                if (child.id === wanted || child.getAttribute("id") === wanted) {
                    found = child;
                    return;
                }
                walk(child);
            }
        };
        walk(doc);
        return found;
    };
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
