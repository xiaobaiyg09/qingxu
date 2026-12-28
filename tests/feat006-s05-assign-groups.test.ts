import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskDetailPanel } from "../web/src/components/TaskDetailPanel";
import { CalendarFilters } from "../web/src/components/calendar/CalendarFilters";
import { CalendarDraftPanel } from "../web/src/components/calendar/CalendarDraftPanel";
import { selectionToSchedule } from "../web/src/calendar/quickCreate";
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
  it("AC-1：选项顺序为未分类 → 清单组 → 项目组", () => {
    const projects = [
      container(11, "project", "项目A"),
      container(21, "list", "工作事务"),
      container(22, "list", "生活事务"),
      container(12, "project", "项目B"),
    ];
    const html = renderDetail(projects, task());
    const unclassifiedPos = html.search(/<option[^>]*value=""[^>]*>未分类<\/option>/);
    const listGroup = html.indexOf('<optgroup label="清单">');
    const projectGroup = html.indexOf('<optgroup label="项目">');
    expect(unclassifiedPos).toBeGreaterThan(-1);
    expect(listGroup).toBeGreaterThan(unclassifiedPos);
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

  it("日历筛选默认收起，展开内容由浏览器验证", () => {
    const projects = [
      container(11, "project", "项目A"),
      container(21, "list", "工作事务"),
    ];
    const html = renderToStaticMarkup(React.createElement(CalendarFilters, {
      projects, projectIds: null, hideCompleted: false,
      onProjectIdsChange: () => {}, onHideCompletedChange: () => {},
    }));
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('class="calendar-filter-menu"');
  });

  it("日历新建任务将去向与清单、项目分类分开", () => {
    const projects = [
      container(11, "project", "同名"),
      container(21, "list", "同名"),
    ];
    const html = renderToStaticMarkup(React.createElement(CalendarDraftPanel, {
      initialSchedule: selectionToSchedule({ start: "2026-12-20T14:00", end: "2026-12-20T15:30" }),
      projects, onCreate: async () => true, onClose: () => {},
    }));
    const listGroup = html.indexOf('<optgroup label="清单">');
    const projectGroup = html.indexOf('<optgroup label="项目">');
    expect(html).toContain('<option value="action" selected="">行动</option>');
    expect(html).toContain('<option value="inbox">收集箱</option>');
    expect(html).toContain('<option value="" selected="">未分类</option>');
    expect(listGroup).toBeGreaterThan(-1);
    expect(projectGroup).toBeGreaterThan(listGroup);
    expect(html.indexOf("同名")).toBeGreaterThan(listGroup);
    expect(html.indexOf("同名", html.indexOf("同名") + 1)).toBeGreaterThan(projectGroup);
  });
});
