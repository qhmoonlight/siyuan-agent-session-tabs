/**
 * 会话正文里的查找条。
 *
 * 交互照浏览器的页内查找：输入框、Aa（区分大小写）、ab（全词）、
 * "2/7" 计数、上/下一处、命中列表、关闭。回车是下一处，Shift+回车是上一处，
 * Esc 关闭。
 *
 * 两个和界面观感直接相关的决定：
 *
 * 1. **不用 Dialog，用非模态浮层**。思源的 Dialog 是模态的：它铺一层
 *    全屏 .b3-dialog（position:fixed + 满屏），再压一个 .b3-dialog__scrim
 *    遮罩（background: var(--b3-mask-background)）。对话框一开，整个会话
 *    界面就被盖住压暗，看起来就是「发灰」。而且高亮画在遮罩下面的正文上，
 *    透不过来——命中有几个、界面却一处都看不见。参考的 highlight-search
 *    也是非模态浮层，固定在右上角，不挡正文。
 *
 * 2. **高亮用 DOM 包裹，不用 CSS Custom Highlight API**。::highlight()
 *    依赖渲染器支持，思源自己的搜索是靠动态注入带 .protyle-content
 *    前缀的规则才生效的；本插件试过无宿主规则 + CSS.highlights 挂 Range
 *    这条路线，实机上命中数正常但一个像素都不显示。包 <mark> 是任何
 *    内核都画得出来的，也是参考插件之外唯一的保底。包裹会改 DOM，
 *    所以要配一套「自己改的别当外部变更」的机制，见 mutating。
 *
 * 滚动只在用户主动跳转时发生（首次打开、回车、点箭头、点命中列表）。
 * 重扫只更新标记，不动滚动位置，否则每轮重算都把画面平滑地推一下。
 */
import {
    findAllMatches,
    matchCounterText,
    messageElementOf,
    nextMatchIndex,
} from "./find-match.js";
import {
    clearMarks,
    markMatches,
    setCurrentMark,
    strayMarks,
} from "./find-mark.js";
import {escapeHtml} from "../utils/dom.js";

const MESSAGES_SELECTOR = ".agent-chat__messages";
/** 原生消息块闪烁类，和原生 jumpToMessage 用同一个，视觉上一致。 */
const JUMPED_CLASS = "agent-chat__msg--jumped";
const JUMPED_MS = 1500;
/** 面板轮询刷新的间隔量级，重扫防抖取同一档，避免长会话反复全量扫。 */
const RESCAN_DELAY = 120;

/* ---------- 浮动容器 ---------- */

/**
 * 把查找条放进一个非模态浮层。
 *
 * 挂到 document.body 而不是面板里面：面板带 .file-tree，思源的基础样式
 * 对里面的东西有不少 display/hover 规则，塞进去会被牵连（0.3.2 那次
 * 「打开会话管理」被判布局未就绪就是这类问题）。浮层用 position:fixed
 * 钉在右上角，z-index 取一个高于面板、低于思源自己弹窗的值。
 */
function createOverlay(doc, labels) {
    const element = doc.createElement("div");
    element.className = "agent-tabs-find";
    element.setAttribute("role", "search");
    element.setAttribute("aria-label", labels.findTitle);
    element.innerHTML = '<div class="agent-tabs-find__row">' +
        '<input class="b3-text-field b3-text-field--text agent-tabs-find__input" data-role="query"' +
        ' type="text" placeholder="' + escapeHtml(labels.findPlaceholder) + '">' +
        '<button class="b3-button b3-button--outline agent-tabs-find__toggle" data-toggle="case"' +
        ' title="' + escapeHtml(labels.findCaseSensitive) + '">Aa</button>' +
        '<button class="b3-button b3-button--outline agent-tabs-find__toggle" data-toggle="word"' +
        ' title="' + escapeHtml(labels.findWholeWord) + '">ab</button>' +
        '<span class="agent-tabs-find__count" data-role="count">0/0</span>' +
        '<button class="b3-button b3-button--outline agent-tabs-find__nav" data-action="prev"' +
        ' title="' + escapeHtml(labels.findPrev) + '">︿</button>' +
        '<button class="b3-button b3-button--outline agent-tabs-find__nav" data-action="next"' +
        ' title="' + escapeHtml(labels.findNext) + '">﹀</button>' +
        '<button class="b3-button b3-button--outline agent-tabs-find__nav" data-action="list"' +
        ' title="' + escapeHtml(labels.findList) + '">≡</button>' +
        '<button class="b3-button b3-button--outline agent-tabs-find__nav" data-action="close"' +
        ' title="' + escapeHtml(labels.findClose) + '">×</button>' +
        "</div>" +
        '<div class="agent-tabs-find__list fn__none" data-role="list"></div>';
    const host = doc.body || doc.documentElement;
    if (host && typeof host.appendChild === "function") {
        host.appendChild(element);
    }
    return element;
}

/* ---------- 主体 ---------- */

/**
 * 打开查找条。
 *
 * options:
 * - plugin: 插件实例（要 L 与 warn）
 * - panel: 会话面板元素，正文从这里找
 * - keyword: 预填的关键字（从查找器带着命中进来时用）
 * - onClose: 关闭时回调
 *
 * 返回一个带 element / destroy 的对象，和以前用 Dialog 时的形状一致，
 * 调用方（src/index.js 的 openFind）不用改。
 */
export function openFindBar(options) {
    const plugin = options.plugin;
    const L = plugin.L;
    const panel = options.panel;
    const onClose = typeof options.onClose === "function" ? options.onClose : () => {};

    let keyword = String(options.keyword || "");
    let caseSensitive = false;
    let wholeWord = false;
    let matches = [];
    let current = 0;
    let marks = null;
    let timer = 0;
    /** 核对观察目标用的低频定时器（面板重绘会换掉容器）。 */
    let watchTimer = 0;
    let closed = false;    /**
     * 包裹 <mark> 期间置真，观察器回调看到它就跳过。
     *
     * 没有这个标记会死循环：包裹 → MutationObserver 观察到 → 重扫 →
     * 先还原再包裹 → 又观察到 → ……，120ms 一轮就是肉眼看到的闪烁。
     */
    let mutating = false;

    const doc = (panel && panel.ownerDocument) || globalThis.document;
    const element = createOverlay(doc, L);
    const input = element.querySelector('[data-role="query"]');
    const countBox = element.querySelector('[data-role="count"]');
    const listBox = element.querySelector('[data-role="list"]');

    if (input) {
        input.value = keyword;
    }

    /**
     * 当前还在页面上的面板。
     *
     * 不能一直用打开查找条时那个引用：思源的停靠面板在布局切换、页面
     * 重绘时会被整个换掉，旧元素一旦脱离文档，messagesRoot() 就永远
     * 返回 null——查找条还开着，却再也扫不到东西，点哪儿都没反应。
     * 所以每次取面板时先确认它还在文档里，不在就重新找。
     */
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

    /**
     * 把浮层钉在正文容器右上角内侧。
     *
     * 直接拿正文容器的矩形算，而不是用 CSS 变量把「工具栏 + 面板顶栏 +
     * 标签栏」的高度加起来：加法的结果取决于思源版本的变量取值和面板
     * 到底停靠在哪一侧，算错一点就压在标签栏上；右侧停靠栏的宽度也未必
     * 只由 --b3-dock-right-width 决定。正文容器的上边界天然在所有这些东西
     * 下面，右边界天然在右侧停靠栏左边，用它当基准不会错。
     *
     * 量不到尺寸（元素还没布局、或者测试桩里没有布局信息）就什么都不做，
     * 交给 CSS 里的兜底定位。
     */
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
        // 视口宽度优先取 innerWidth；取不到就退回文档根元素的 clientWidth。
        // 两个都拿不到时右侧距离不动，交给 CSS 兜底。
        const docEl = doc && doc.documentElement;
        const viewWidth = Number(globalThis.innerWidth)
            || Number(docEl && docEl.clientWidth)
            || 0;
        if (rect.top > 0) {
            element.style.top = Math.round(rect.top + gap) + "px";
        }
        if (viewWidth > 0 && rect.right > 0 && rect.right <= viewWidth) {
            element.style.right = Math.max(gap, Math.round(viewWidth - rect.right + gap)) + "px";
        }
        element.style.width = Math.round(Math.min(460, Math.max(260, rect.width - gap * 2))) + "px";
    }

    /** 撤掉所有标记，退出、重扫前都要走。 */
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
            return '<div class="agent-tabs-find__item' + (index === current ? " is-active" : "") + '"' +
                ' data-index="' + index + '">' +
                '<span class="agent-tabs-find__item-index">' + (index + 1) + "</span>" +
                '<span class="agent-tabs-find__item-text">' + label + escapeHtml(snippetOf(match)) + "</span>" +
                "</div>";
        });
        listBox.innerHTML = items.join("");
    }

    /** 命中所属消息是用户还是助手，和查找器的角色前缀保持一致。 */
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

    /** 命中附近的文字，前后各留一点，截断加省略号。 */
    function snippetOf(match) {
        // 用扫描时记下的原文，而不是现场读节点：命中已经被 <mark> 包走，
        // 现场读只能读到前半截。
        const text = String(match.nodeText || (match.node && match.node.textContent) || "")
            .replace(/\s+/g, " ");
        const start = Math.max(0, match.offset - 18);
        const end = Math.min(text.length, match.offset + match.length + 18);
        return (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
    }

    /**
     * 滚到第 index 个命中（0 起算）并闪一下。
     *
     * 只在用户主动跳转时调用：首次打开、回车、点箭头、点命中列表。
     * 重扫时绝不能调——每轮重算都滚一次，画面就会一直平滑地动。
     */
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
                scroller.scrollIntoView({behavior: "smooth", block: "center"});
            } catch (error) {
                // 老内核不认对象参数，退化成无参调用。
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

    /** 命中所在的块级元素，拿不到时返回 null。 */
    function scrollerOf(match) {
        const start = match && match.mark ? match.mark : match && match.node;
        let element = start && start.parentElement ? start.parentElement : null;
        while (element && element.parentElement) {
            const tag = String(element.tagName || "").toUpperCase();
            if (tag === "P" || tag === "LI" || tag === "PRE" || tag === "TD" || tag === "BLOCKQUOTE"
                || (element.classList && element.classList.contains("agent-chat__body"))) {
                return element;
            }
            element = element.parentElement;
        }
        return start && start.parentElement ? start.parentElement : null;
    }

    /**
     * 重算命中。
     *
     * keepIndex 有值时停在第几处；没有时尽量停在原来那一处附近
     * （面板重绘后保留用户当前的位置，不能打回开头）。
     *
     * 这一步不滚动：它会被面板轮询、观察器反复触发。
     */
    function rescan(keepIndex, options) {
        if (closed) {
            return;
        }
        const previous = current;
        cleanup();
        const target = messagesRoot();
        matches = target ? findAllMatches(target, keyword, {caseSensitive, wholeWord}) : [];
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
        // 面板可能在两次重扫之间换了位置（标签栏高度变了、右侧停靠栏开了
        // 或关了），顺手重新贴一次。只改自己的 style，不碰会话正文。
        place();
        mutating = true;
        try {
            // 正文里可能还留着上一轮没清干净的 mark（面板只重绘了一部分）。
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
        if (options && options.reveal && matches.length > 0) {
            reveal(current);
        }
    }

    function step(delta) {
        if (matches.length === 0) {
            return;
        }
        current = nextMatchIndex(matches.length ? current + 1 : 0, matches.length, delta) - 1;
        // 只切当前项的类名，不重新包裹：DOM 结构不变，画面不动。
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
        // cleanup 要扫正文、拆 mark，任何一步抛错都不能把浮层留在页面上——
        // 否则 closed 已经是 true，再点 × 会在这里直接 return，浮层永久关不掉。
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
        // 用 closest 的能力判断，而不是 instanceof Element：桩环境和某些
        // 宿主实现里 event.target 未必是本窗口的 Element 实例。
        const target = event.target && typeof event.target.closest === "function"
            ? event.target
            : null;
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

    // 面板内容会因为轮询刷新而重绘，命中位置随之失效。盯着会话容器，
    // 变了就重扫；包裹期间（mutating）跳过，避免观察到自己改的 DOM。
    //
    // 观察目标不能只在打开时挂一次：面板重绘会连容器一起换掉，旧容器的
    // 观察器此后收不到任何事件，表现为「面板更新了，查找条还停在旧结果」。
    // 用一个低频定时器核对目标，换了就重挂并重扫一次。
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
        observer.observe(target, {childList: true, subtree: true, characterData: true});
    }

    function watch() {
        if (closed || typeof MutationObserver !== "function") {
            return;
        }
        const target = messagesRoot();
        if (target && target !== observed) {
            attach(target);
            // 换到新容器上时，旧结果已经作废，立刻按新正文重算一次。
            scheduleRescan();
            return;
        }
        if (!target && observed) {
            // 容器暂时不在（面板正在重建），先断开，等它回来再挂。
            observer.disconnect();
            observer = null;
            observed = null;
        }
    }

    watch();
    // 空会话里打开时容器还没有内容，也不一定有 .agent-chat__messages；
    // 没有这条兜底，之后来了内容也不会自动重扫。
    watchTimer = window.setInterval(watch, 500);

    if (keyword) {
        // 首次打开要滚过去，否则用户看不到当前命中在哪。
        rescan(0, {reveal: true});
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
        },
    };
}
