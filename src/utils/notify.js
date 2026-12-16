/**
 * 系统通知出口。
 *
 * 只做一件事：把「弹一条系统通知」包装成能判断成败的同步调用。
 * 返回 false 时调用方必须回退到思源内提示——后台提醒宁可多弹一次，
 * 也不能静默丢失。思源桌面端是 Electron 渲染进程，浏览器里则是 Web Notification。
 */

function notificationApi() {
    if (typeof window === "undefined") {
        return null;
    }
    const api = window.Notification;
    return typeof api === "function" ? api : null;
}

/** 当前环境是否提供系统通知。 */
export function systemNotifySupported() {
    return !!notificationApi();
}

/** 当前通知权限："granted" | "denied" | "default" | "unsupported"。 */
export function systemNotifyPermission() {
    const api = notificationApi();
    if (!api) {
        return "unsupported";
    }
    // Electron 的部分版本不暴露 permission 字段：能构造就视为已授权。
    return typeof api.permission === "string" ? api.permission : "granted";
}

/**
 * 在用户手势里请求通知权限（设置里把提醒方式切到系统通知时调用）。
 * 返回最终权限；异常一律落到 "denied"，调用方据此提示或继续依赖回退提示。
 */
export async function requestSystemNotifyPermission() {
    const api = notificationApi();
    if (!api) {
        return "unsupported";
    }
    const permission = systemNotifyPermission();
    if (permission === "granted" || permission === "denied") {
        return permission;
    }
    if (typeof api.requestPermission !== "function") {
        return permission;
    }
    try {
        const result = await api.requestPermission();
        return typeof result === "string" ? result : permission;
    } catch (error) {
        return "denied";
    }
}

/**
 * 发送一条系统通知，返回是否已交给系统。
 *
 * - 没有 Notification 或权限不是 granted 时返回 false。不在这里请求权限：
 *   后台轮询没有用户手势，此时弹权限框会被浏览器忽略；
 * - 构造失败也返回 false；
 * - 点击通知先聚焦窗口，再调用 onClick（切到完成的会话）。
 */
export function showSystemNotification(options) {
    const api = notificationApi();
    if (!api) {
        return false;
    }
    if (systemNotifyPermission() !== "granted") {
        return false;
    }
    const title = options && typeof options.title === "string" ? options.title : "Agent Session Tabs";
    const body = options && typeof options.body === "string" ? options.body : "";
    try {
        const notification = new api(title, {body, tag: options && options.tag});
        if (notification && typeof notification === "object") {
            notification.onclick = () => {
                try {
                    if (typeof window !== "undefined" && typeof window.focus === "function") {
                        window.focus();
                    }
                } catch (error) {
                    // 聚焦失败不影响切会话。
                }
                try {
                    if (typeof notification.close === "function") {
                        notification.close();
                    }
                } catch (error) {
                    // 关闭失败不影响切会话。
                }
                if (options && typeof options.onClick === "function") {
                    try {
                        options.onClick();
                    } catch (error) {
                        // 点击回调出错不能变成未处理的异常。
                    }
                }
            };
        }
        return true;
    } catch (error) {
        return false;
    }
}
