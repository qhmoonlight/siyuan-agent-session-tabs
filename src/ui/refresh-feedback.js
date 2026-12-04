/**
 * 手动刷新的结果反馈。
 *
 * 「立即刷新」跑完必须让用户知道结果，但界面只能说一句话，
 * 所以把「status + total → 文案 + 语气」这段判断单独拎出来：
 * 菜单那边只管调 showMessage，怎么判归这里，测试也好写。
 */

/**
 * 一轮同步的结果该怎么说。
 *
 * - complete：正常，简短确认即可
 * - partial：只拉到一部分页签，必须说清「可能不完整」，否则用户会以为
 *   剩下的会话被删了
 * - aborted：标签栏还没建起来（面板没开过就点菜单），让用户稍后再试
 * - error / 其它：一律按失败处理，不能报成功
 *
 * @param {{status?: string, total?: number}|null|undefined} result runRefresh 的返回值
 * @param {object} L 文案表
 * @returns {{text: string, kind: string, duration: number}}
 */
export function refreshFeedbackOf(result, L) {
    const status = (result && result.status) || "error";
    if (status === "complete") {
        return {text: L.refreshed, kind: "", duration: 2500};
    }
    if (status === "partial") {
        const total = Math.max(0, Number(result && result.total) || 0);
        return {
            text: String(L.refreshPartial).replace("${count}", String(total)),
            kind: "",
            duration: 4000,
        };
    }
    if (status === "aborted") {
        return {text: L.refreshAborted, kind: "error", duration: 4000};
    }
    return {text: L.refreshFailed, kind: "error", duration: 5000};
}
