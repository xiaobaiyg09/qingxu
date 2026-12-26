import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WeeklyPlanContent } from "../web/src/components/WeeklyPlanPanel";
import type { WeeklyPlanState } from "../web/src/components/weeklyPlanStore";

describe("feat-009 设计反馈：Markdown 阅读与保存反馈", () => {
  const state: WeeklyPlanState = { week: "2026-12-21", draft: "## 完成评审\n- **确认范围**\n<script>alert(1)</script>", status: "pristine", saved: { week_start: "2026-12-21", content: "", revision: 1, created_at: null, updated_at: null } };
  const render = (value: WeeklyPlanState) => renderToStaticMarkup(React.createElement(WeeklyPlanContent, { state: value, transitioning: false, onEdit: () => {}, onSave: async () => true, editing: false, onEditingChange: () => {} }));
  it("默认显示标题、列表与粗体的安全预览，正文不重复显示编辑按钮", () => {
    const html = render(state);
    expect(html).toContain("<h4>完成评审</h4>");
    expect(html).toContain("<strong>确认范围</strong>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("编辑周关键结果");
  });
  it("读取失败时不把内容表现为可编辑的空目标", () => {
    const html = render({ ...state, draft: "", saved: null, status: "load_error" });
    expect(html).not.toContain("编辑周关键结果");
    expect(html).toContain("暂时无法读取");
  });
});
