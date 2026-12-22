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
  it("AC-1/8：分区可折叠，未分组置尾，清单不进入项目目录", () => {
    const html = render([project(1, "未分组项目", null), project(2, "分组项目", "生活项目"), project(3, "排除的清单", null, { kind: "list" })]);
    expect(html).toContain('<details class="group-section" open="">');
    expect(html.indexOf("生活项目")).toBeLessThan(html.indexOf(">未分组<"));
    expect(html).not.toContain("排除的清单");
  });
  it("AC-1：组内关注优先，其余按创建时间倒序", () => {
    const html = render([project(1, "最旧", "工作"), project(2, "最新", "工作", { created_at: "2026-12-22T01:00:00Z" }), project(3, "关注项", "工作", { pinned: 1 })]);
    expect(html.indexOf("关注项")).toBeLessThan(html.indexOf("最新"));
    expect(html.indexOf("最新")).toBeLessThan(html.indexOf("最旧"));
  });
  it("AC-3/4/7：项目行可键盘访问，非活跃状态可见，数字进度替代进度条", () => {
    const html = render([project(1, "已结束", "生活", { status: "completed" })]);
    expect(html).toMatch(/class="project-row[^>]*role="link"[^>]*tabindex="0"/);
    expect(html).toContain('class="project-row-status">已完成');
    expect(html).toContain("进度 0%");
    expect(html).not.toContain('class="progress-bar"');
    expect(html).not.toContain('class="project-sub"');
  });
  it("AC-2：创建表单包含可选分组字段", () => {
    const html = renderToStaticMarkup(React.createElement(ProjectCreateForm, { onCreated: () => {} }));
    expect(html).toContain('aria-label="分组"');
    expect(html).toContain("可选");
  });
});
