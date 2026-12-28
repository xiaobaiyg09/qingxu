import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ProjectsView } from "../web/src/views/ProjectsView";
import { ProjectCreateForm } from "../web/src/components/ProjectCreateForm";
import type { Project } from "../web/src/types";

function project(id: number, name: string, group_name: string | null, extra: Partial<Project> = {}): Project {
  return { id, name, group_name, kind: "project", color: null, icon: "folder", status: "active", goal: null, notes: null, due_date: null, initiatives: null, next_action_task_id: null, next_action_text: null, pinned: 0, created_at: "2026-12-22T00:00:00Z", updated_at: "", ...extra };
}
function render(projects: Project[]) {
  return renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(ProjectsView, { projects, reload: () => {} })));
}
describe("feat-006 S-06 项目分组行式列表", () => {
  it("AC-1/8：分组 Tab 可用，未分组入口展示，清单不进入项目目录", () => {
    const html = render([project(1, "未分组项目", null), project(2, "分组项目", "生活项目"), project(3, "排除的清单", null, { kind: "list" })]);
    expect(html).toContain('role="tablist" aria-label="项目分组"');
    expect(html).toContain('role="tab" aria-selected="true"');
    expect(html).toContain(">未分组</button>");
    expect(html).toContain("未分组项目");
    expect(html).not.toContain("排除的清单");
  });
  it("AC-1：项目按手动 sort_order 排列", () => {
    const html = render([project(1, "旧位置", null, { sort_order: 2 }), project(2, "新位置", null, { sort_order: 1 }), project(3, "关注项", null, { sort_order: 3, pinned: 1 })]);
    expect(html.indexOf("新位置")).toBeLessThan(html.indexOf("旧位置"));
    expect(html.indexOf("旧位置")).toBeLessThan(html.indexOf("关注项"));
    expect(html).toContain("draggable=");
  });
  it("AC-3/4/7：项目行可键盘访问，非活跃状态可见，数字进度替代进度条", () => {
    const html = render([project(1, "已结束", "生活", { status: "completed" })]);
    expect(html).toMatch(/class="project-row[^>]*role="link"[^>]*tabindex="0"/);
    expect(html).toContain('class="project-row-status">已完成');
    expect(html).toContain("进度 0%");
    expect(html).not.toContain('class="progress-bar"');
    expect(html).not.toContain('class="project-sub"');
  });
  it("AC-2：创建表单包含分组选择和默认优先级 3", () => {
    const html = renderToStaticMarkup(React.createElement(ProjectCreateForm, { onCreated: () => {} }));
    expect(html).toContain('aria-label="项目分组"');
    expect(html).toContain('aria-label="项目优先级"');
    expect(html).toContain('<option value="3" selected="">3</option>');
  });
});
