/**
 * 重启后恢复页签的决策。
 *
 * 为什么需要这个：思源重启后，智能体面板的 `initSessions()` 总是新建一个空会话，
 * 原生不会自己回到上次那个会话。插件这边 openTabs 是从磁盘读回来的，
 * 但「页签列表在」不等于「会话内容在」——面板还停在一个全新的空会话上，
 * 而 detectActiveId() 认不出它（新会话没进会话列表），于是 resolveActive() 直接返回，
 * 谁也不发切换。用户看到的就是：页签排在那儿，内容空的，点一下才出来。
 *
 * 这里的判断只回答一个问题：启动后该切到哪个会话。
 * 它不碰 DOM、不碰网络，纯函数，好测。
 */

/**
 * 选出启动后应该恢复到的会话 id。
 *
 * @param {object} options
 * @param {string[]} options.openTabs     磁盘上恢复出来的页签（顺序即用户排的顺序）
 * @param {string}   options.activeTabId  上次退出时停在哪个页签
 * @param {string[]} options.available    这一轮同步拿到的、真实存在的会话 id
 * @param {string}   options.currentId    当前已经被原生确认的会话（不确定就传空）
 * @returns {string} 空串表示不需要恢复
 */
export function pickRestoreTarget(options) {
    const opts = options || {};
    const available = new Set(Array.isArray(opts.available) ? opts.available : []);
    const tabs = (Array.isArray(opts.openTabs) ? opts.openTabs : [])
        .map((id) => String(id || ""))
        .filter((id) => id && available.has(id));

    if (tabs.length === 0) {
        return "";
    }
    const currentId = String(opts.currentId || "");
    const remembered = String(opts.activeTabId || "");
    // 当前已经停在一个真实存在的会话上——不管它是不是页签之一，
    // 都说明有人（原生或用户）已经安顿好了，这时候再切就是抢方向盘。
    if (currentId && available.has(currentId)) {
        return "";
    }
    // 上次停的那个页签如果还在，就回到它；否则退回第一个页签。
    return remembered && tabs.includes(remembered) ? remembered : tabs[0];
}

/**
 * 恢复是不是该由这一轮来发起。
 *
 * 前置条件：面板实例得在（否则 switchSession 没处可调）、没有正在进行的切换
 * （不能跟用户手动点击抢），而且这一轮确实挑出了目标。
 */
export function shouldRestore(options) {
    const opts = options || {};
    if (opts.done || opts.busy || opts.pending) {
        return false;
    }
    if (!opts.hasInstance) {
        return false;
    }
    if (!Array.isArray(opts.openTabs) || opts.openTabs.length === 0) {
        return false;
    }
    if (!Array.isArray(opts.available) || opts.available.length === 0) {
        return false;
    }
    return pickRestoreTarget(opts) !== "";
}

/**
 * 一次恢复最多重试几次。
 *
 * 原生 switchSession 偶尔会因为面板还没渲染完而不生效；给几轮机会，
 * 但不能无限重试——一旦用户手动切走，重试就会把人拽回来。
 * 真正的开关是「整个插件生命周期只恢复一次」，次数只是这点余量。
 */
export const RESTORE_MAX_ATTEMPTS = 3;

/** 恢复状态放在插件上，而不是标签栏上：标签栏会随面板重建，状态不能跟着丢。 */
export function createRestoreState() {
    return {done: false, busy: false, attempts: 0};
}

/** 取（必要时新建）插件上的恢复状态。 */
export function restoreStateOf(plugin) {
    if (!plugin.restoreState) {
        plugin.restoreState = createRestoreState();
    }
    return plugin.restoreState;
}
