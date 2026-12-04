/**
 * 菜单两个入口的反馈。
 *
 * 守的是 m06187 的第二、三条：点「在会话里查找」和「立即刷新」之后，
 * 界面上必须有动静，不能点完像没点过一样。
 */
import test from "node:test";
import assert from "node:assert/strict";

import {refreshFeedbackOf} from "../src/ui/refresh-feedback.js";

const L = {
    refreshed: "已刷新",
    refreshPartial: "只同步到 ${count} 个会话，可能不完整",
    refreshAborted: "标签栏还没准备好，请稍后再试",
    refreshFailed: "刷新失败，请稍后再试",
};

test("刷新成功报「已刷新」，不带错误语气", () => {
    const feedback = refreshFeedbackOf({status: "complete", total: 12}, L);
    assert.equal(feedback.text, "已刷新");
    assert.equal(feedback.kind, "");
});

test("只拉到一部分时说明「可能不完整」，并把条数填进去", () => {
    const feedback = refreshFeedbackOf({status: "partial", total: 12}, L);
    assert.equal(feedback.text, "只同步到 12 个会话，可能不完整");
    // 部分成功不能当失败报红。
    assert.equal(feedback.kind, "");
});

test("标签栏还没建起来时提示稍后再试，按错误提示", () => {
    const feedback = refreshFeedbackOf({status: "aborted"}, L);
    assert.equal(feedback.text, "标签栏还没准备好，请稍后再试");
    assert.equal(feedback.kind, "error");
});

test("失败与拿不到结果一律按失败处理，绝不报成功", () => {
    for (const input of [{status: "error"}, null, undefined, {}]) {
        const feedback = refreshFeedbackOf(input, L);
        assert.equal(feedback.text, "刷新失败，请稍后再试");
        assert.equal(feedback.kind, "error");
    }
});

test("total 缺失或非数字时不写出 NaN", () => {
    const feedback = refreshFeedbackOf({status: "partial"}, L);
    assert.equal(feedback.text, "只同步到 0 个会话，可能不完整");
    assert.equal(feedback.text.includes("NaN"), false);
});
