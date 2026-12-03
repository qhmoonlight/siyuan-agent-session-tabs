/**
 * 中文回退文案。
 *
 * 插件在 i18n 文件缺失时用这里兜底，保证任何情况下都不会露出 key。
 * 所有 key 必须与 i18n/zh_CN.json、i18n/en_US.json 保持一致，
 * 有测试专门比对这三份的键集合。
 */
const FALLBACK_LABELS = {
    noOpenTabs: "暂无打开的页签",
    untitled: "未命名会话",
    newSession: "新建会话",
    more: "更多操作",
    settings: "标签栏设置",
    pin: "固定",
    unpin: "取消固定",
    openInManager: "在会话管理中定位",
    switchFailed: "切换会话失败，请在会话管理中手动选择",
    panelNotOpen: "请先打开智能体面板",
    pollInterval: "状态刷新间隔（秒）",
    maxTabWidth: "页签最大宽度（像素）",
    hotkeys: "启用键盘快捷键",
    completionToast: "其他会话完成时弹出提示",
    close: "关闭",
    rename: "重命名",
    remove: "删除会话",
    cancel: "取消",
    confirm: "确定",
    deleteConfirm: "确定要删除这个会话吗？删除后无法恢复，也不会撤销已经执行过的操作。",
    closeLeft: "关闭左侧标签页",
    closeRight: "关闭右侧标签页",
    closeOthers: "关闭其他标签页",
    closeAll: "关闭全部标签页",
    closeAllDone: "已关闭全部标签页，可从「会话管理」重新打开",
    closedCount: "已关闭 ${count} 个页签",
    pinFailed: "固定状态切换失败，请稍后重试",
    notFound: "未在会话管理中找到该会话",
    renameUnavailable: "这个版本的会话列表里找不到可确认的重命名按钮，请到会话管理里手动重命名",
    deleteUnavailable: "这个版本的会话列表里找不到可确认的删除入口，请到会话管理里手动删除",
    hint: "标签栏只显示你打开过的会话。点击「＋」新建，或从「会话管理」打开其他会话。",
    arrowHint: "Ctrl+Alt+←/→ 切换页签，Ctrl+Alt+1~9 跳转，Ctrl+Alt+T 新建会话",
    diagnose: "检查兼容性",
    diagnoseCopy: "复制诊断结果",
    diagnoseCopied: "已复制",
    diagTitle: "Agent Session Tabs 兼容性诊断",
    diagPanel: "页面里的智能体面板",
    diagHeader: "面板顶栏（.block__icons）",
    diagTitleEl: "面板标题（.agent-chat__title）",
    diagMenuBtn: "会话管理按钮",
    diagNewBtn: "新建会话按钮",
    diagPopup: "当前打开的会话浮层",
    diagInstance: "面板实例",
    diagActive: "当前会话判定",
    diagUnsaved: "未保存新会话",
    diagSessions: "lsSessions 接口",
    diagYes: "找到",
    diagNo: "未找到",
    diagNone: "无",
    diagPopupClosed: "未打开（正常）",
    diagPartial: "部分结果",
    diagNoTotal: "接口未给 total",
    diagStale: "数据已陈旧",
    diagLastSuccess: "最近一次完整同步",
    diagBackoff: "当前轮询间隔",
    diagPending: "待切换目标",
    diagManager: "最近一次管理入口",
    diagSaveError: "存储最近错误",

    // 会话查找器
    picker: "查找会话",
    pickerTitle: "查找会话",
    pickerPlaceholder: "输入会话标题搜索…",
    pickerEmpty: "没有匹配的会话",
    pickerAll: "全部",
    pickerRunning: "运行中",
    pickerUnread: "未读",
    pickerTotal: "共 ${count} 个结果",
    pickerLimited: "仅显示前 ${shown} 个，请输入更多关键字",
    pickerIncomplete: "会话列表不完整，结果可能缺失",
    pickerRetry: "重新加载",
    pickerOpenManager: "打开会话管理",
    // 打开会话管理的过程与失败分类。每个失败码都对应卡在哪一步，
    // 用户据此知道是等一等、把面板展开，还是直接重试。
    pickerManagerOpening: "正在打开会话管理…",
    pickerManagerFailed: "没能打开会话管理，请重试",
    pickerManagerNoMenuBtn: "当前面板里找不到会话管理入口，请先展开智能体面板",
    pickerManagerNoLayout: "面板还在展开，布局未稳定，请稍后重试",
    pickerManagerNoPopup: "会话管理浮层没有出现，请重试",
    pickerManagerInvisible: "会话管理浮层已创建但不可见，请重试",
    pickerManagerNotFound: "会话管理已打开，但没有找到这个会话",
    // 重新加载的三态反馈。完整成功、部分成功、失败必须能分开看，
    // 不能都落成「没有匹配的会话」。
    pickerRefreshPartial: "已更新，但列表不完整",
    pickerRefreshFailed: "刷新失败，下面是已有结果",

    // 未读与完成提醒
    unreadCount: "${count} 个未读",
    markAllRead: "全部标为已读",
    markedAllRead: "已把 ${count} 个会话标为已读",
    markRead: "标为已读",
    completedToast: "「${title}」已运行完成",

    // 手动刷新与同步状态
    refreshNow: "立即刷新",
    refreshing: "正在刷新…",
    refreshed: "已刷新",
    syncJustNow: "刚刚同步",
    syncMinutesAgo: "${count} 分钟前同步",
    syncStale: "数据可能已过期",

    // 键盘与可访问性
    tabRunning: "运行中",
    tabDone: "有新结果",
    tabPinned: "已固定",
    switchTabs: "切换会话页签",
    keyboardHint: "方向键切换，Enter 打开，Shift+F10 打开菜单",
};

export {FALLBACK_LABELS};