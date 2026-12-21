import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskDetailPanel } from "../web/src/components/TaskDetailPanel";
import { CalendarFilters } from "../web/src/components/calendar/CalendarFilters";
import type { Project, Tag, Task } from "../web/src/types";

// feat-006 S-05：归属下拉 optgroup 分区 + 日历筛选分节（PRD C3 + 页面文件）
function container(id: number, kind: "project" | "list", name: string): Project {
  return {
    id, kind, name, color: "#4772fa", icon: "folder", group_name: null,
    status: "active", goal: null, notes: null, due_date: null, initiatives: null,
    next_action_task_id: null, next_action_text: null, pinned: 0,
    created_at: "", updated_at: "",
  };
}

function task(): Task {
  return {
    id: 1, title: "任务", project_id: null, status: "todo", priority: "none",
    due_date: null, schedule_type: "none", start_date: null, end_date: null,
    start_time: null, end_time: null, notes: null, parent_id: null,
    sort_order: null, completed_at: null, created_at: "", updated_at: "",
  };
}

function renderDetail(projects: Project[], selected: Task) {
  return renderToStaticMarkup(React.createElement(TaskDetailPanel, {
    task: selected, projects, tags: [] as Tag[], onTagsChanged: () => {}, onChanged: () => {}, onClose: () => {},
  } as never));
}

describe("feat-006 S-05 归属下拉分区", () => {
  it("AC-1：选项顺序为收集箱 → 清单组 → 项目组", () => {
    const projects = [
      container(11, "project", "项目A"),
      container(21, "list", "工作事务"),
      container(22, "list", "生活事务"),
      container(12, "project", "项目B"),
    ];
    const html = renderDetail(projects, task());
    const inboxPos = html.indexOf('<option value="">收集箱</option>');
    const listGroup = html.indexOf('<optgroup label="清单">');
    const projectGroup = html.indexOf('<optgroup label="项目">');
    expect(inboxPos).toBeGreaterThan(-1);
    expect(listGroup).toBeGreaterThan(inboxPos);
    expect(projectGroup).toBeGreaterThan(listGroup);
    // 清单组在前两个列表项，项目组在后面
    expect(html.indexOf("工作事务")).toBeGreaterThan(listGroup);
    expect(html.indexOf("项目A")).toBeGreaterThan(projectGroup);
  });

  it("AC-3：清单与项目同名可区分——分属两组", () => {
    const projects = [
      container(21, "list", "工作事务"),
      container(11, "project", "工作事务"),
    ];
    const html = renderDetail(projects, task());
    const listGroup = html.indexOf('<optgroup label="清单">');
    const projectGroup = html.indexOf('<optgroup label="项目">');
    const first = html.indexOf("工作事务");
    const second = html.indexOf("工作事务", first + 1);
    expect(first).toBeGreaterThan(listGroup);
    expect(first).toBeLessThan(projectGroup);
    expect(second).toBeGreaterThan(projectGroup);
  });

  it("AC-4：日历筛选菜单按清单/项目分节，收集箱独立置顶", () => {
    const projects = [
      container(11, "project", "项目A"),
      container(21, "list", "工作事务"),
    ];
    const html = renderToStaticMarkup(React.createElement(CalendarFilters, {
      projects, projectIds: null, hideCompleted: false,
      onProjectIdsChange: () => {}, onHideCompletedChange: () => {},
    }));
    const inboxPos = html.indexOf("收集箱");
    const listCaption = html.indexOf("清单");
    const projectCaption = html.lastIndexOf("项目");
    expect(inboxPos).toBeGreaterThan(-1);
    expect(listCaption).toBeGreaterThan(inboxPos);
    expect(projectCaption).toBeGreaterThan(listCaption);
  });
});
