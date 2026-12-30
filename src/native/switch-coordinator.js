/**
 * 切换协调器。
 *
 * 会话切换是本插件里唯一「插件发请求、原生异步生效」的动作，最容易出现
 * 点了没反应、高亮停在没进去的会话、或者旧请求回来把新状态盖掉。
 *
 * 这里的规则只有一条：**谁是最新请求，谁说了算**。
 * - 每次切换生成一个带 token 的请求，新请求直接替换旧请求，不丢弃后来的点击；
 * - 旧请求的 Promise 不允许取消（原生没给取消口），但它回来后每一步都要验 token，
 *   过期就地退出，绝不写状态；
 * - 只有拿到证据才提交 activeId，点击事件本身不算证据。
 */
import {SWITCH_CONFIRM_TIMEOUT, SWITCH_TIMEOUT} from "../constants.js";
import {sleep} from "../utils/dom.js";

export class SwitchCoordinator {

    constructor(options) {
        this.adapter = options.adapter;
        this.store = options.store;
        this.isAlive = typeof options.isAlive === "function" ? options.isAlive : () => true;
        this.onPendingChange = options.onPendingChange || (() => {});
        this.onCommit = options.onCommit || (() => {});
        this.onFailure = options.onFailure || (() => {});
        this.requestRefresh = options.requestRefresh || (() => {});
        this.warn = options.warn || (() => {});
        this.token = 0;
        this.current = null;
        // 原生 switchSession 自带串行队列；插件只把「点击浮层」这条兜底路径串行化，
        // 否则前一个迟迟不返回的原生切换会无谓挡住新请求。
        this.clickChain = Promise.resolve();
        this.busy = false;
    }

    isCurrent(request) {
        return !!request && this.current === request && request.token === this.token && this.isAlive();
    }

    /**
     * 发起切换。新请求会替换掉还没跑完的旧请求。
     * 返回是否「已确认切换到目标」。
     */
    switchTo(id) {
        if (!id || !this.isAlive()) {
            return Promise.resolve(false);
        }
        const request = {
            id,
            token: ++this.token,
            requestedAt: Date.now(),
        };
        this.current = request;
        this.store.requestSwitch(id);
        this.onPendingChange(id);
        return (async () => {
            if (!this.isCurrent(request)) {
                return false;
            }
            this.busy = true;
            try {
                return await this.run(request);
            } finally {
                if (this.current === request) {
                    this.busy = false;
                }
            }
        })();
    }

    async run(request) {
        const id = request.id;
        const confirmed = await this.tryInstanceSwitch(request);
        if (confirmed) {
            return this.finish(request, "instance");
        }
        if (!this.isCurrent(request)) {
            return false;
        }
        return this.enqueueClick(async () => {
            if (!this.isCurrent(request)) {
                return false;
            }
            const clicked = await this.adapter.clickSession(id);
            if (!this.isCurrent(request)) {
                return false;
            }
            if (!clicked.ok) {
                this.fail(request, clicked.fail);
                return false;
            }
            const evidence = await this.waitForEvidence(request);
            if (!this.isCurrent(request)) {
                return false;
            }
            if (evidence) {
                return this.finish(request, evidence);
            }
            // 点到了节点、但拿不到任何「真切过去了」的证据。
            // 这时不提交 activeId（否则高亮会停在一个可能没进去的会话上），
            // 保留 pendingSwitchId，交给下一轮刷新用真实状态确认。
            this.warn("switch-unconfirmed",
                "已在原生浮层里点了会话 " + id + "，但 " + SWITCH_CONFIRM_TIMEOUT +
                "ms 内没有读到确认信号，暂不提交高亮，等下一轮刷新核对");
            this.onFailure("unconfirmed");
            return false;
        });
    }

    /**
     * 原生浮层是全局单例，只把点击兜底串行起来；
     * 原生 switchSession 自己排队，不需要再让新请求等旧请求跑完。
     */
    enqueueClick(task) {
        const run = this.clickChain.then(task, task);
        this.clickChain = run.then(() => undefined, () => undefined);
        return run;
    }

    /**
     * 走原生实例的 switchSession。
     * 某些状态下它既不 resolve 也不 reject，所以必须有兜底超时。
     */
    async tryInstanceSwitch(request) {
        const instance = this.adapter.findInstance();
        if (!instance || typeof instance.switchSession !== "function") {
            return false;
        }
        let settled = false;
        try {
            settled = await Promise.race([
                Promise.resolve().then(() => instance.switchSession(request.id)).then(() => true),
                sleep(SWITCH_TIMEOUT).then(() => false),
            ]);
        } catch (error) {
            console.warn("[agent-tabs] instance switch failed, falling back:", error);
            return false;
        }
        if (!this.isCurrent(request)) {
            return false;
        }
        if (!settled) {
            this.warn("switch-timeout",
                "原生 switchSession 超过 " + SWITCH_TIMEOUT + "ms 没有返回，改用点击兜底");
            return false;
        }
        return instance.sessionId === request.id;
    }

    /**
     * 点击之后等待原生给出确认。三条证据按可靠性排列：
     * 1. 实例 sessionId 等于目标
     * 2. 浮层勾选等于目标（浮层还开着时）
     * 3. 面板标题等于目标会话标题（且该标题在列表里唯一）
     */
    async waitForEvidence(request) {
        const start = Date.now();
        const target = this.store.get(request.id);
        const title = target ? target.title : "";
        const titleIsUnique = !!title && this.store.sessions
            .filter((session) => session.title === title).length === 1;
        while (Date.now() - start < SWITCH_CONFIRM_TIMEOUT) {
            if (!this.isCurrent(request)) {
                return "";
            }
            const instance = this.adapter.findInstance();
            if (instance && instance.sessionId === request.id) {
                return "instance";
            }
            if (this.adapter.readPopupActiveId() === request.id) {
                return "popup";
            }
            if (titleIsUnique && this.adapter.panelTitle() === title) {
                return "title";
            }
            await sleep(80);
        }
        return "";
    }

    finish(request, evidence) {
        this.current = null;
        // 收尾时一并解锁：finally 里的判断只在「自己仍是当前请求」时生效，
        // 而走到这里 current 已经被清空，光靠 finally 会让 busy 永久为 true。
        this.busy = false;
        this.store.commitActive(request.id);
        this.onPendingChange("");
        this.onCommit(request.id, evidence);
        // 切换成功后立刻同步一次运行状态，不用等下一轮轮询。
        this.requestRefresh();
        return true;
    }

    fail(request, reason) {
        this.current = null;
        this.busy = false;
        this.store.clearPending();
        this.onPendingChange("");
        this.onFailure(reason);
    }

    /**
     * 面板被替换、插件卸载、浮层被关掉时调用：让所有在飞的请求失效。
     */
    invalidate() {
        this.token++;
        this.current = null;
        this.busy = false;
        this.store.clearPending();
        this.onPendingChange("");
    }
}
