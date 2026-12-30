/**
 * 会话状态容器。
 *
 * 这里只存「事实」与「待确认的请求」，不碰 DOM、不碰持久化细节：
 * - sessions：最近一次拿到的会话元数据
 * - activeId：已被原生确认的当前会话
 * - pendingSwitchId：用户点了、但原生还没确认的会话
 * - unread：会话 id → 完成时间戳
 *
 * 把状态收在一处，是为了让「谁有资格改 activeId」这件事只有一条路径。
 */

export class SessionStore {

    constructor() {
        this.sessions = [];
        this.activeId = "";
        this.lastKnownSessionId = "";
        this.pendingSwitchId = "";
        // pendingSwitchId 是什么时候记下的。原生切换失败时插件收不到任何通知，
        // 只能靠轮询发现「这个请求迟迟没被确认」，所以得记时间才判得了「超过一个轮询周期」。
        this.pendingSwitchAt = 0;
        // 会话 id → 观测到「运行结束」的时间戳。用 Map 而不是 Set，
        // 是为了将来能按时间排序，也方便诊断里显示先后。
        this.unread = new Map();
        // 本次运行中刚刚从 running 变成非 running 的会话，供完成提醒消费。
        // 重启后不会重建，所以不会把历史状态当成「刚完成」补发提醒。
        this.completed = [];
        this.lastFetch = {
            code: null,
            total: 0,
            pages: 0,
            complete: false,
            hasTotal: false,
            status: "",
            at: 0,
        };
        // 最近一次「完整」同步的时间，和 lastFetch.at 不同：
        // 部分结果也会刷新 at，但只有完整结果才能说数据是新鲜的。
        this.lastCompleteAt = 0;
        this.failStreak = 0;
        this.saveError = "";
    }

    ids() {
        return new Set(this.sessions.map((session) => session.id));
    }

    has(id) {
        return !!id && this.sessions.some((session) => session.id === id);
    }

    get(id) {
        return this.sessions.find((session) => session.id === id) || null;
    }

    /**
     * 合并一轮拉取结果。
     *
     * complete 为 false 时必须增量合并：这一轮没拿到的会话要保留，
     * 否则第二页拉失败会让后半段页签整体消失。
     *
     * 返回被清理掉的会话 id，交给上层去同步 pins / openTabs。
     * 未读也在这里迁移：完整结果里已经不存在的会话，其未读记录一并丢弃。
     */
    merge(normalized, complete) {
        const previous = new Map(this.sessions.map((session) => [session.id, session]));

        // 未读只由「本次运行中观察到 running，后续新鲜响应变为非 running」产生。
        for (const session of normalized) {
            const old = previous.get(session.id);
            if (!old || !old.agentRunning) {
                continue;
            }
            if (!session.agentRunning && session.id !== this.activeId) {
                this.unread.set(session.id, Date.now());
                // 只有「本次运行中观测到 running，随后变为非 running」才算完成，
                // 重启后第一次同步不会命中这里，所以不会补发历史提醒。
                this.completed.push(session.id);
            }
        }

        let merged = normalized.slice();
        if (!complete) {
            const seen = new Set(merged.map((session) => session.id));
            for (const previousSession of previous.values()) {
                if (!seen.has(previousSession.id)) {
                    merged.push(previousSession);
                }
            }
        }

        // 正在跑的会话不算未读：用户随时能看到它的输出。
        for (const session of merged) {
            if (session.agentRunning) {
                this.unread.delete(session.id);
            }
        }

        this.sessions = merged;

        if (!complete) {
            return [];
        }

        const known = new Set(merged.map((session) => session.id));
        const removed = [];
        for (const id of previous.keys()) {
            if (!known.has(id)) {
                removed.push(id);
            }
        }
        for (const id of removed) {
            this.unread.delete(id);
        }
        for (const id of Array.from(this.unread.keys())) {
            if (!known.has(id)) {
                this.unread.delete(id);
            }
        }
        return removed;
    }

    /**
     * 提交一次已确认的切换。只有原生真的到了这个会话才调它。
     */
    commitActive(id) {
        if (!id) {
            return false;
        }
        const changed = this.activeId !== id;
        this.activeId = id;
        this.lastKnownSessionId = id;
        if (this.pendingSwitchId === id) {
            this.pendingSwitchId = "";
            this.pendingSwitchAt = 0;
        }
        this.unread.delete(id);
        return changed;
    }

    /**
     * 关闭当前页签时先把选中态预落到相邻目标。
     *
     * 原生切换仍要走完保存/加载/过渡，不能等它确认了才让标签栏有高亮；
     * 这里只改 activeId/lastKnownSessionId，保留 pending 供协调器继续跟踪，
     * 原生确认后由 commitActive 收尾，失败则由 resetActive 清掉。
     */
    previewActive(id) {
        if (!id) {
            return false;
        }
        const changed = this.activeId !== id;
        this.activeId = id;
        this.lastKnownSessionId = id;
        return changed;
    }

    /**
     * 清掉当前会话的活动状态，回到“没有可显示会话”的空状态。
     *
     * 关闭最后一个页签后由插件调用：此时原生面板已经切到新会话空状态，
     * 这里把 activeId / lastKnownSessionId / pending 一并清掉，避免下一轮同步
     * 又把刚关闭的会话认成当前会话。sessions、unread 等数据不动。
     */
    resetActive() {
        const changed = !!(this.activeId || this.lastKnownSessionId || this.pendingSwitchId);
        this.activeId = "";
        this.lastKnownSessionId = "";
        this.pendingSwitchId = "";
        this.pendingSwitchAt = 0;
        return changed;
    }

    /**
     * 记录一次「用户请求切换」。它只是请求，不改变 activeId。
     */
    requestSwitch(id) {
        this.pendingSwitchId = id || "";
        this.pendingSwitchAt = this.pendingSwitchId ? Date.now() : 0;
    }

    /**
     * 放弃一次迟迟没被确认的切换请求。
     *
     * 原生切换失败（busy 拦下、网络异常）时插件拿不到任何回调，pending 会一直挂着，
     * 表现为那个页签一直是半透明的「正在切换」。轮询发现请求已经过期就调它收掉。
     * 返回是否真的清掉了一个请求。
     */
    cancelSwitch() {
        if (!this.pendingSwitchId) {
            return false;
        }
        this.pendingSwitchId = "";
        this.pendingSwitchAt = 0;
        return true;
    }

    /**
     * 取走「本次运行中刚刚完成」的会话（用于可选完成提醒）。
     * 取一次就清空，避免同一件事被提示两遍。
     */
    takeCompleted() {
        const list = this.completed || [];
        this.completed = [];
        return list;
    }

    clearPending() {
        this.pendingSwitchId = "";
        this.pendingSwitchAt = 0;
    }

    markRead(id) {
        if (!id) {
            return false;
        }
        return this.unread.delete(id);
    }

    markAllRead() {
        const count = this.unread.size;
        this.unread.clear();
        return count;
    }

    isUnread(id) {
        return this.unread.has(id);
    }

    unreadCount() {
        return this.unread.size;
    }

    /** 未读记录需要按 id 顺序落盘，Map 直接序列化成对象。 */
    unreadSnapshot() {
        const result = {};
        for (const [id, at] of this.unread.entries()) {
            result[id] = at;
        }
        return result;
    }

    restoreUnread(raw) {
        this.unread = new Map();
        if (!raw || typeof raw !== "object") {
            return;
        }
        for (const id of Object.keys(raw)) {
            const at = Number(raw[id]);
            if (id) {
                this.unread.set(id, Number.isFinite(at) ? at : 0);
            }
        }
    }
}
