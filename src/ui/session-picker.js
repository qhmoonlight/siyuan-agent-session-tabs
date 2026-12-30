/**
 * 会话查找器。
 *
 * 搜两样东西：会话标题，以及（可选）会话正文。
 * 标题是本地数据，跟着输入立即出结果；正文要按 id 调 getSession，
 * 所以是渐进的：标题命中先显示，正文命中逐批补进来，状态区一直报告扫到哪了。
 *
 * 三条边界写死在这里：
 * - 空关键词和单字符不发任何 getSession；
 * - 正文扫描有候选数上限，超了就明说「只扫了前 N 个」；
 * - 关闭查找器只是让当前查询作废，插件级正文缓存留着给下次复用。
 *
 * 结果一次最多画 PICKER_RENDER_LIMIT 条，其余用总数说明。
 * 选中后统一走 SwitchCoordinator，不在这里另写一套原生点击。
 */
import {Dialog, showMessage} from "siyuan";
import {CONTENT_DEBOUNCE, CONTENT_MIN_QUERY, PICKER_DEBOUNCE, PICKER_RENDER_LIMIT} from "../constants.js";
import {escapeHtml} from "../utils/dom.js";
import {ADAPTER_FAIL} from "../native/agent-panel-adapter.js";
import {normalizeQuery, scoreCandidate, sortResults} from "../search/query.js";
import {pickerDialogWidth, pickerItemHtml} from "./picker-view.js";

const FILTERS = ["all", "running", "unread"];
const PIN_FILTERS = ["all", "pinned", "unpinned"];
const TIME_FILTERS = ["all", "today", "week", "month"];
const DAY_MS = 24 * 60 * 60 * 1000;

export function openSessionPicker(context) {
    const L = context.plugin.L;
    const store = context.store;
    // 正文索引是插件级的（跨多次打开查找器复用缓存）；拿不到就退化成只搜标题，
    // 不能因为可选能力缺失让查找器整块不可用。
    const contentIndex = context.contentIndex || null;

    let filter = "all";
    let pinFilter = "all";
    let timeFilter = "all";
    let activeIndex = 0;
    let visible = [];
    let debounceTimer = 0;
    // 最近一次操作反馈。和「结果统计」分开展示：0.3.1 里刷新失败会被
    // 「没有匹配的会话」直接盖掉，用户以为只是没搜到。
    let notice = null;
    // 正在进行的操作："" 表示空闲，"refresh" 或 "manager"。
    // 等待期间两个按钮都禁用，防止重复点击原生按钮或重复刷新。
    let busy = "";

    /**
     * 正文搜索状态。
     *
     * visible 里放的是「结果条目」而不是裸 session：正文命中要带摘要，
     * 只靠标题命中的条目也要能混在同一个列表里按分数排序。
     * query 为规整后的小写查询词，空串表示这次只搜标题。
     */
    let results = [];
    let query = "";
    let scanning = false;
    let progress = null;
    // 查询代号：输入、筛选、重新加载都会让它加一。
    // 异步回调先比代号，比完再比存活，避免旧查询把新查询的结果覆盖掉。
    let queryToken = 0;

    const dialog = new Dialog({
        title: L.pickerTitle,
        width: pickerDialogWidth(),
        content: '<div class="b3-dialog__content agent-tabs-picker">' +
            '<input class="b3-text-field fn__block" data-role="search" type="text" placeholder="' +
            escapeHtml(L.pickerPlaceholder) + '" aria-label="' + escapeHtml(L.pickerTitle) + '">' +
            '<div class="agent-tabs-picker__filters" role="tablist">' +
            FILTERS.map((key) => '<button type="button" class="b3-button b3-button--outline fn__size200"' +
                ' data-filter="' + key + '" role="tab" aria-selected="' + (key === filter) + '">' +
                escapeHtml(labelOf(L, key)) + "</button>").join("") +
            "</div>" +
            '<div class="agent-tabs-picker__selects">' +
            '<select class="b3-select fn__flex-center" data-role="pin-filter" aria-label="' +
            escapeHtml(L.pickerPin || "") + '">' +
            PIN_FILTERS.map((key) => '<option value="' + key + '"' +
                (key === pinFilter ? " selected" : "") + ">" +
                escapeHtml(pinLabelOf(L, key)) + "</option>").join("") +
            "</select>" +
            '<select class="b3-select fn__flex-center" data-role="time-filter" aria-label="' +
            escapeHtml(L.pickerTime || "") + '">' +
            TIME_FILTERS.map((key) => '<option value="' + key + '"' +
                (key === timeFilter ? " selected" : "") + ">" +
                escapeHtml(timeLabelOf(L, key)) + "</option>").join("") +
            "</select>" +
            "</div>" +
            // aria-live：刷新和管理的结果要让读屏也念出来，而不是只有视觉用户看得到。
            '<div class="agent-tabs-picker__status" data-role="status" aria-live="polite"></div>' +
            '<div class="agent-tabs-picker__list" data-role="list" role="listbox"' +
            ' aria-label="' + escapeHtml(L.pickerTitle) + '"></div>' +
            '<div class="agent-tabs-picker__footer">' +
            '<button type="button" class="b3-button b3-button--outline" data-action="retry">' +
            escapeHtml(L.pickerRetry) + "</button>" +
            '<button type="button" class="b3-button b3-button--outline" data-action="manager">' +
            escapeHtml(L.pickerOpenManager) + "</button>" +
            '<span class="agent-tabs-picker__hint">' + escapeHtml(L.keyboardHint) + "</span>" +
            "</div>" +
            "</div>",
    });

    const root = dialog.element;
    const input = root.querySelector('[data-role="search"]');
    const list = root.querySelector('[data-role="list"]');
    const status = root.querySelector('[data-role="status"]');

    /** 对话框是否还活着。异步回调里一律先问这个，避免往已销毁的 DOM 上写。 */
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

    function pinLabelOf(labels, key) {
        if (key === "pinned") {
            return labels.pickerPinned || "";
        }
        if (key === "unpinned") {
            return labels.pickerUnpinned || "";
        }
        return labels.pickerPinAll || "";
    }

    function timeLabelOf(labels, key) {
        if (key === "today") {
            return labels.pickerTimeToday || "";
        }
        if (key === "week") {
            return labels.pickerTimeWeek || "";
        }
        if (key === "month") {
            return labels.pickerTimeMonth || "";
        }
        return labels.pickerTimeAll || "";
    }

    function matches(session, keyword) {
        if (filter === "running" && !session.agentRunning) {
            return false;
        }
        if (filter === "unread" && !store.isUnread(session.id)) {
            return false;
        }
        if (pinFilter !== "all") {
            const pinned = context.plugin.isPinned(session.id) || session.pinnedAt > 0;
            if (pinFilter === "pinned" ? !pinned : pinned) {
                return false;
            }
        }
        if (!matchesTime(session)) {
            return false;
        }
        if (!keyword) {
            return true;
        }
        return (session.title || "").toLowerCase().includes(keyword);
    }

    /** 时间范围按会话的更新时间算：今天从本地零点起，近 N 天按滚动窗口。 */
    function matchesTime(session, now = Date.now()) {
        if (timeFilter === "all") {
            return true;
        }
        const updatedAt = Number(session.updatedAt) || 0;
        if (!updatedAt) {
            return false;
        }
        if (timeFilter === "today") {
            const start = new Date(now);
            start.setHours(0, 0, 0, 0);
            return updatedAt >= start.getTime();
        }
        const days = timeFilter === "week" ? 7 : 30;
        return updatedAt >= now - days * DAY_MS;
    }

    /** 当前筛选下的候选集合。筛选先于正文扫描决定，正文只在这批里找。 */
    function candidates() {
        return store.sessions.filter((session) => matches(session, ""));
    }

    /**
     * 纯标题结果。
     *
     * 关键词为空时是全部会话按时间倒序；非空时只留标题命中的，
     * 分数由 titleScore 决定，保证和正文命中的条目在同一次排序里可比。
     */
    function titleResults(keyword) {
        const all = candidates();
        if (!keyword) {
            // 没有关键词时不涉及打分，直接按更新时间倒序，行为和 0.3.2 一致。
            return all
                .slice()
                .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
                .map((session) => ({session, score: 0, match: null, stale: false}));
        }
        const scored = [];
        for (const session of all) {
            const scoredItem = scoreCandidate(session, null, keyword);
            if (scoredItem.score > 0) {
                scored.push({session, score: scoredItem.score, match: null, stale: false});
            }
        }
        return sortResults(scored);
    }

    /**
     * 重算可见列表。
     *
     * 只有「本次查询的正文扫描结果」才是权威的：扫描期间 results 里既有标题命中
     * 也有已经找回的正文命中；扫描结束后用最终结果覆盖。
     * 返回值是给状态区用的统计。
     */
    function compute() {
        visible = results.slice(0, PICKER_RENDER_LIMIT);
        return results.length;
    }

    /** 用当前输入重算标题命中，正文部分等异步结果回来再合并。 */
    function resetToTitle(keyword) {
        query = keyword;
        results = titleResults(keyword);
        activeIndex = 0;
    }

    /** 任一筛选条件变化后：作废旧查询、重算标题，必要时重跑正文搜索。 */
    function applyFilterChange() {
        activeIndex = 0;
        // 筛选变了，候选集合就变了，之前那轮正文扫描的结果全部作废。
        queryToken++;
        const keyword = normalizeQuery(input.value || "");
        resetToTitle(keyword);
        scanning = false;
        progress = null;
        render();
        if (keyword.length >= CONTENT_MIN_QUERY) {
            startContentSearch(keyword);
        }
    }

    /** 把反馈转成一句人话。total 是当前筛选下的结果数，用于「共 N 个结果」。 */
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

    /**
     * 把 openManager 的失败码映射成用户能理解的一句话。
     *
     * 每个码代表卡在哪一步：找不到面板、找不到按钮、布局没稳定（面板还在展开）、
     * 浮层没出现、浮层出现但不可见。这样用户知道是该等一等、展开面板，还是重试。
     */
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

    /**
     * 正文扫描的状态说明。
     *
     * 分四种情况，措辞必须区分开，否则用户分不清「真的没有」和「还没查完」：
     * 正在扫 / 扫完有失败 / 超了候选上限 / 有陈旧缓存。
     */
    function scanStatusText() {
        if (!progress) {
            return "";
        }
        const parts = [];
        if (scanning) {
            parts.push(L.contentScanning
                .replace("${done}", String(progress.scanned))
                .replace("${total}", String(progress.total)));
        }
        if (progress.failed > 0) {
            parts.push(L.contentScanFailed.replace("${count}", String(progress.failed)));
        }
        if (progress.limited && progress.skipped > 0) {
            // 上限值来自设置项，progress.limit 是本次搜索真正生效的那个数，
            // 不能在这里写死 60——用户改过设置就会对不上。
            parts.push(L.contentScanLimited
                .replace("${limit}", String(progress.limit || progress.total))
                .replace("${count}", String(progress.skipped)));
        }
        if (progress.stale > 0) {
            parts.push(L.contentScanStale.replace("${count}", String(progress.stale)));
        }
        return parts.join(" · ");
    }

    /**
     * 启动一次正文搜索。
     *
     * 调用方已经确认关键词够长、索引存在。这里只负责发号、合并结果、判断作废。
     * 关键点：每批结果都用「标题命中 + 本次正文命中」重算完整列表再排序，
     * 而不是往旧列表上追加——追加出来的顺序会把正文高分项永远排在后面。
     */
    function startContentSearch(keyword) {
        if (!contentIndex || !keyword) {
            return;
        }
        queryToken++;
        const token = queryToken;
        const base = titleResults(keyword);
        results = base;
        scanning = true;
        progress = null;
        render();

        void contentIndex.search({
            candidates: candidates(),
            query: keyword,
            isCurrent: () => token === queryToken,
            onBatch: (hits, snapshot) => {
                if (token !== queryToken || !alive()) {
                    return;
                }
                // 标题命中全部保留，正文命中并进来（同一会话以分数高的那条为准）。
                const merged = base.slice();
                const byId = new Map();
                for (const entry of merged) {
                    byId.set(entry.session.id, entry);
                }
                for (const hit of hits) {
                    const existing = byId.get(hit.session.id);
                    if (!existing) {
                        merged.push(hit);
                        continue;
                    }
                    if (hit.score > existing.score) {
                        const at = merged.indexOf(existing);
                        merged[at] = hit;
                    }
                }
                results = sortResults(merged);
                progress = snapshot;
                // 渐进结果到来时保持当前高亮：排序变了位置也会变，
                // 按 sessionId 找回，找不到才退回第一条。
                const currentId = visible[activeIndex] ? visible[activeIndex].session.id : "";
                compute();
                const back = visible.findIndex((entry) => entry.session.id === currentId);
                if (back >= 0) {
                    activeIndex = back;
                }
                render();
            },
        }).then((final) => {
            if (token !== queryToken || !alive()) {
                return;
            }
            scanning = false;
            progress = final.progress;
            results = final.results;
            render();
        }).catch((error) => {
            if (token !== queryToken || !alive()) {
                return;
            }
            // 整轮失败也只降级成「只搜标题」，已经显示的标题结果不受影响。
            scanning = false;
            context.plugin.warn("picker-content", "正文搜索失败：" +
                String((error && error.message) || error).slice(0, 160));
            render();
        });
    }

    /**
     * 输入变化后的统一入口。
     *
     * 标题部分同步出结果（120ms 防抖），正文部分另起 250ms 防抖：
     * 打字过程中每敲一个字都去拉正文是纯浪费，而标题是本地数据，立即出是应该的。
     */
    function scheduleSearch() {
        window.clearTimeout(debounceTimer);
        debounceTimer = window.setTimeout(() => {
            const keyword = normalizeQuery(input.value || "");
            resetToTitle(keyword);
            scanning = false;
            progress = null;
            queryToken++;
            render();
            if (keyword.length >= CONTENT_MIN_QUERY) {
                // 正文慢半拍，等用户停手再发请求。
                debounceTimer = window.setTimeout(() => {
                    if (normalizeQuery(input.value || "") === keyword) {
                        startContentSearch(keyword);
                    }
                }, CONTENT_DEBOUNCE - PICKER_DEBOUNCE);
            }
        }, PICKER_DEBOUNCE);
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
            // 扫描还没结束时不能写「没有匹配」——那是结论，不是过程。
            parts.push(escapeHtml(scanning ? L.contentSearching : L.pickerEmpty));
        } else {
            parts.push(escapeHtml(L.pickerTotal.replace("${count}", String(total))));
            if (total > visible.length) {
                parts.push(escapeHtml(L.pickerLimited.replace("${shown}", String(visible.length))));
            }
            if (store.lastFetch.status === "partial") {
                parts.push(escapeHtml(L.pickerIncomplete));
            }
        }
        const scanText = scanStatusText();
        if (scanText) {
            parts.push(escapeHtml(scanText));
        }
        status.textContent = "";
        for (let index = 0; index < parts.length; index++) {
            if (index > 0) {
                status.appendChild(document.createTextNode(" · "));
            }
            status.insertAdjacentHTML("beforeend", parts[index]);
        }

        if (visible.length === 0) {
            list.innerHTML = '<div class="agent-tabs-picker__empty">' +
                escapeHtml(scanning ? L.contentSearching : L.pickerEmpty) + "</div>";
            return;
        }

        list.innerHTML = visible.map((entry, index) => pickerItemHtml({
            session: entry.session,
            L,
            index,
            activeIndex,
            running: entry.session.agentRunning,
            unread: store.isUnread(entry.session.id),
            pinned: context.plugin.isPinned(entry.session.id) || entry.session.pinnedAt > 0,
            match: entry.match,
            stale: entry.stale,
        })).join("");

        const active = list.querySelector(".agent-tabs-picker__item.is-active");
        if (active && typeof active.scrollIntoView === "function") {
            active.scrollIntoView({block: "nearest"});
        }
    }

    function choose(index) {
        const entry = visible[index];
        if (!entry) {
            return;
        }
        const session = entry.session;
        context.plugin.openTab(session.id, true);
        store.markRead(session.id);
        context.plugin.queueSave(true);
        // 带正文命中进来的，切换完成后在会话里定位到关键字：
        // 记下关键词，切换成功后再开查找条，不然会话还没渲染出来就没得找。
        const keyword = entry.match && entry.match.snippet ? query : "";
        const switching = context.switchTo(session.id);
        dialog.destroy();
        if (keyword && typeof context.openFind === "function") {
            context.openFind({sessionId: session.id, keyword, after: switching});
        }
    }

    function moveFocus(delta) {
        if (visible.length === 0) {
            return;
        }
        activeIndex = (activeIndex + delta + visible.length) % visible.length;
        render();
    }

    /**
     * 「重新加载」：等真实结果，不再用固定 400ms 定时器猜什么时候结束。
     *
     * 0.3.1 的做法是 fire-and-forget 加 400ms 后重绘，慢请求时重绘出来的
     * 还是旧数据，用户点了等于没点。现在等 refreshNow() 返回结果再重绘，
     * 并把完整成功 / 部分成功 / 失败分别写进状态区。
     */
    async function runRefresh() {
        if (busy) {
            return;
        }
        busy = "refresh";
        notice = {kind: "refreshing"};
        setActionsDisabled(true);
        render();

        let result = null;
        try {
            result = await context.plugin.refreshNow();
        } catch (error) {
            result = {status: "error"};
        }
        busy = "";
        if (!alive()) {
            // 等待期间用户自己关了查找器：不重开、不再动 DOM。
            return;
        }
        const state = result && result.status;
        if (state === "complete") {
            notice = {kind: "refreshed"};
        } else if (state === "partial") {
            notice = {kind: "partial"};
        } else {
            // error 和 aborted 都算没拿到新数据；已有结果留在列表里不动。
            notice = {kind: "failed"};
        }
        setActionsDisabled(false);
        // 列表变了，正文缓存要跟着校正：完整列表才能删掉已不存在的会话。
        if (contentIndex && typeof contentIndex.reconcile === "function") {
            contentIndex.reconcile(store.sessions, state === "complete");
        }
        const keyword = normalizeQuery(input.value || "");
        resetToTitle(keyword);
        render();
        if (keyword.length >= CONTENT_MIN_QUERY) {
            startContentSearch(keyword);
        }
    }

    /**
     * 「打开会话管理」：先确认原生浮层真的可用，再关掉查找器。
     *
     * 0.3.1 是先 dialog.destroy() 再 fire-and-forget 调原生，一旦原生没开起来，
     * 用户只看到查找器消失、什么都没发生。现在改成等结果：成功才销毁，
     * 失败就留着让用户重试。
     */
    async function runManager() {
        if (busy) {
            return;
        }
        busy = "manager";
        notice = {kind: "manager"};
        setActionsDisabled(true);
        render();

        let result = null;
        try {
            result = await context.openManager(store.activeId, {source: "picker"});
        } catch (error) {
            result = {ok: false, fail: ""};
        }
        busy = "";
        if (!alive()) {
            return;
        }
        if (result && result.ok === true) {
            setActionsDisabled(false);
            dialog.destroy();
            if (result.located === false) {
                // 浮层确实打开了，只是列表里没有目标会话（可能已被删除）。
                // 这时不该报「打开失败」，但也不能让用户以为定位成功了。
                showMessage(L.pickerManagerNotFound, 4000);
            }
            return;
        }
        if (result && result.fail === ADAPTER_FAIL.ABORTED) {
            // 插件正在卸载：静默，不弹任何东西。
            setActionsDisabled(false);
            return;
        }
        notice = {kind: "managerFailed", message: managerErrorMessage(result && result.fail)};
        setActionsDisabled(false);
        render();
    }

    input.addEventListener("input", () => {
        scheduleSearch();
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

    root.addEventListener("change", (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }
        const role = target.getAttribute("data-role");
        if (role === "pin-filter") {
            pinFilter = PIN_FILTERS.includes(target.value) ? target.value : "all";
            target.value = pinFilter;
            applyFilterChange();
            return;
        }
        if (role === "time-filter") {
            timeFilter = TIME_FILTERS.includes(target.value) ? target.value : "all";
            target.value = timeFilter;
            applyFilterChange();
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
            applyFilterChange();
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
                // 声明入口来源：查找器是居中的模态框，原生浮层从这里拉起时
                // 贴原生按钮锚点会跑到屏幕角落，适配层据此改走视口居中。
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

    // 打开时没有关键词：直接列出全部会话，和 0.3.2 的初始视图一致。
    // 不预取任何正文，预取会在用户只是想翻一眼会话列表时就白白发几十个请求。
    resetToTitle("");
    render();
    if (contentIndex && typeof contentIndex.reconcile === "function") {
        contentIndex.reconcile(store.sessions, store.lastFetch && store.lastFetch.complete === true);
    }
    window.setTimeout(() => {
        if (input.isConnected) {
            input.focus();
            input.select();
        }
    }, 30);

    // 关掉查找器时让当前查询作废：已发出的 HTTP 请求收不回来，
    // 但回来的结果不能再往一个已经销毁的 DOM 上写。
    const originalDestroy = dialog.destroy.bind(dialog);
    dialog.destroy = () => {
        queryToken++;
        window.clearTimeout(debounceTimer);
        scanning = false;
        return originalDestroy();
    };

    return dialog;
}
