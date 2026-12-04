/**
 * 会话数据仓库：负责把 lsSessions 的分页结果整合成一份会话元数据。
 *
 * 这一层不碰 DOM，也不知道页签存在，只回答「现在能确认哪些会话存在」，
 * 以及「这份结果是完整的还是部分的」——后者决定了上层能不能清理已删除的会话。
 */
import {API, SESSIONS_MAX_PAGES, SESSIONS_PAGE_RETRY, SESSIONS_PAGE_SIZE} from "../constants.js";
import {sleep} from "../utils/dom.js";

/**
 * 单页请求失败时的错误码占位。区分「超时/网络」与「接口报错」，
 * 上层诊断里要能看出到底是哪一种。
 */
export const NETWORK_ERROR = -1;

export function createSessionRepository(request, isAlive) {
    const alive = typeof isAlive === "function" ? isAlive : () => true;

    /**
     * 拉取全部会话。
     *
     * 返回值里的三个标记决定调用方能不能清理页签：
     * - hasTotal：接口到底有没有给出 total，没给就不能拿数量去比
     * - endedNaturally：是「翻到底了」正常结束，而不是撞上页数上限
     * - stoppedEarly：因为失败或销毁中断，拿到的只是一部分
     */
    async function fetchAll() {
        const collected = new Map();
        let total = 0;
        let hasTotal = false;
        let pages = 0;
        let code = 0;
        let msg = "";
        let endedNaturally = false;
        let stoppedEarly = false;
        // 最后一页实际拿回多少条。判断「是不是末页」要靠它，不能只看 total：
        // total 报小的时候，靠数量比会在中途误判到底。
        let lastPageSize = 0;

        for (let page = 1; page <= SESSIONS_MAX_PAGES; page++) {
            if (!alive()) {
                stoppedEarly = true;
                break;
            }
            let response = null;
            for (let attempt = 0; attempt <= SESSIONS_PAGE_RETRY; attempt++) {
                if (!alive()) {
                    stoppedEarly = true;
                    break;
                }
                response = await request(API + "/lsSessions", {
                    page,
                    pageSize: SESSIONS_PAGE_SIZE,
                    keyword: "",
                });
                // 请求在飞的时候面板可能已经被销毁，这时不必再重试，直接收摊。
                if (!alive()) {
                    stoppedEarly = true;
                    break;
                }
                if (response && response.ok) {
                    break;
                }
                if (attempt < SESSIONS_PAGE_RETRY) {
                    await sleep(120 * (attempt + 1));
                    if (!alive()) {
                        stoppedEarly = true;
                        break;
                    }
                }
            }
            if (stoppedEarly) {
                break;
            }
            if (!response || !response.ok) {
                code = response && typeof response.code === "number" ? response.code : NETWORK_ERROR;
                msg = (response && response.msg) || "";
                stoppedEarly = true;
                break;
            }
            pages = page;
            const data = response.data || {};
            const list = Array.isArray(data.sessions) ? data.sessions : [];
            lastPageSize = list.length;
            // total 是 0 也要认，那代表「会话被删光了」，是有效信息，不是「没给」。
            const reported = Number(data.total);
            if (Number.isFinite(reported) && reported >= 0) {
                total = reported;
                hasTotal = true;
            }
            let added = 0;
            for (const session of list) {
                const id = String((session && session.id) || "");
                if (id && !collected.has(id)) {
                    collected.set(id, session);
                    added++;
                }
            }
            // 本页为空、没有带来新条目、或者「没拿满一页且 total 不再要求更多」，
            // 都说明已经到底。
            //
            // 这里刻意不再拿 collected.size 和 total 直接比：total 由接口给出，可能比实际少。
            // 一比就会在还有下一页的时候提前收工，把剩下的会话当成「已删除」清掉。
            // 「没拿满一页」是更可靠的末页信号，由接口实际返回的条数决定；
            // 但如果接口自己说还有（collected.size < total），不满页只能算接口异常，
            // 继续翻页直到空页或撞上页数上限，绝不因此判定完整。
            const shortPage = lastPageSize < SESSIONS_PAGE_SIZE;
            const totalSatisfied = !hasTotal || collected.size >= total;
            if (!list.length || !added || (shortPage && totalSatisfied)) {
                endedNaturally = true;
                break;
            }
        }

        const sessions = Array.from(collected.values());
        // 判完整要同时满足两件事：
        // 1. 是自然到底（空页 / 没有新条目 / 没拿满一页且 total 已满足），不是撞上限或被打断；
        // 2. 接口给了 total 的话，拿到的条数不能少于它。
        // 只在 total 可信时才承认「完整」，否则上层会把没拉到的会话当成已删除清掉。
        const complete = endedNaturally && (!hasTotal || sessions.length >= total);
        return {
            sessions,
            total: hasTotal ? total : sessions.length,
            pages,
            complete,
            hasTotal,
            endedNaturally,
            stoppedEarly,
            code,
            msg,
        };
    }

    /**
     * 把接口原始条目规范成插件内部结构。
     * 真实接口只返回 id / title / createdAt / updatedAt，
     * 其它字段留默认值，等原生将来真的给了也不会丢。
     */
    function normalize(list) {
        return list.map((session) => ({
            id: String((session && session.id) || ""),
            title: String((session && session.title) || ""),
            updatedAt: Number(session && session.updatedAt) || 0,
            createdAt: Number(session && session.createdAt) || 0,
            pinnedAt: Number(session && session.pinnedAt) || 0,
            agentRunning: !!(session && session.agentRunning),
        })).filter((session) => session.id);
    }

    return {fetchAll, normalize};
}
