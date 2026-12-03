/**
 * kernel 请求封装。
 *
 * 思源的 fetchPost 没有提供取消能力，所以这里能做两件事：
 * 1. 统一超时，避免一个请求把整轮刷新拖死；
 * 2. 把结果规整成固定结构，调用方不必区分 null / 异常 / 业务错误码。
 *
 * 返回结构：
 *   {ok: true, data, code: 0}
 *   {ok: false, code, msg}      业务错误或超时（code 为 -1 表示超时/网络失败）
 */
import {REQUEST_TIMEOUT} from "../constants.js";

function createRequester(fetchPost, timeoutOverride) {
    // 超时默认取 REQUEST_TIMEOUT，测试里可以传一个小值，不必真的等 12 秒。
    const timeout = Number(timeoutOverride) > 0 ? Number(timeoutOverride) : REQUEST_TIMEOUT;
    return function request(url, payload, headers) {
        return new Promise((resolve) => {
            if (typeof fetchPost !== "function") {
                resolve({ok: false, code: -1, msg: "fetchPost unavailable"});
                return;
            }
            let settled = false;
            let timer = 0;
            const finish = (value) => {
                if (settled) {
                    return;
                }
                settled = true;
                if (timer) {
                    clearTimeout(timer);
                }
                if (!value) {
                    resolve({ok: false, code: -1, msg: "timeout"});
                    return;
                }
                const code = typeof value.code === "number" ? value.code : -1;
                if (code !== 0) {
                    resolve({ok: false, code, msg: String(value.msg || "")});
                    return;
                }
                resolve({ok: true, code: 0, data: value.data});
            };
            timer = setTimeout(() => finish(null), timeout);
            try {
                fetchPost(url, payload || {}, (response) => finish(response), headers || {});
            } catch (error) {
                console.warn("[agent-tabs] request failed:", url, error);
                finish(null);
            }
        });
    };
}

export {createRequester};