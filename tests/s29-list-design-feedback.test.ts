import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { LayoutContext } from "../web/src/components/LayoutContext";
import { Sidebar } from "../web/src/components/Sidebar";
import { AllTaskControls, ListView } from "../web/src/views/ListView";
import { sortTasksBySchedule } from "../web/src/taskSort";
import type { Project, Tag, Task } from "../web/src/types";

function task(id: number, overrides: Partial<Task> = {}): Task {
  return {
    id, title: String(id), project_id: null, status: "todo", priority: "none",
    due_date: null, schedule_type: "none", start_date: null, end_date: null,
    start_time: null, end_time: null, notes: null, parent_id: null, sort_order: null,
    completed_at: null, created_at: "2026-12-14T00:00:00.000Z", updated_at: "",
    ...overrides,
  };
}

describe("/all 设计反馈验收", () => {
  it("按日、时间升序排序；全天在同日定时后，无日期置底", () => {
    const items = [
      task(1),
      task(2, { schedule_type: "all_day", start_date: "2026-12-14", end_date: "2026-12-14", due_date: "2026-12-14" }),
      task(3, { schedule_type: "timed", start_date: "2026-12-15", end_date: "2026-12-15", start_time: "09:00", end_time: "10:00" }),
      task(4, { schedule_type: "timed", start_date: "2026-12-14", end_date: "2026-12-14", start_time: "11:00", end_time: "12:00" }),
      task(5, { schedule_type: "timed", start_date: "2026-12-14", end_date: "2026-12-14", start_time: "08:30", end_time: "09:00" }),
    ];
    expect(sortTasksBySchedule(items).map((item) => item.id)).toEqual([5, 4, 2, 3, 1]);
    expect(sortTasksBySchedule(items, "desc").map((item) => item.id)).toEqual([3, 4, 5, 2, 1]);
  });

  it("只显示一个可切换方向的时间排序按钮，不显示顶栏更多按钮", () => {
    const controls = renderToStaticMarkup(React.createElement(AllTaskControls, {
      gtdStateFilter: "all", setGtdStateFilter: () => {}, sortField: "schedule", setSortField: () => {},
      sortDirection: "asc", setSortDirection: () => {},
    }));
    const html = renderToStaticMarkup(React.createElement(LayoutContext.Provider, {
      value: { sidebarCollapsed: false, toggleSidebar: () => {}, creatingProject: false, startCreateProject: () => {}, closeCreateProject: () => {}, previewProjectColor: () => {}, setProjectTheme: () => {} },
    }, React.createElement(ListView, {
      title: "所有", filter: "all", tags: [], onTagsChanged: () => {},
    })));
    expect(controls).toContain('aria-label="所有任务筛选与排序"');
    expect(controls).toContain('aria-label="任务排序方式"');
    expect(controls).toContain('aria-label="当前升序，点击切换为降序"');
    expect(html).not.toContain('title="更多"');
  });
});

describe("侧栏项目层级", () => {
  it("全部项目是独立入口，关注项目分区位于其后", () => {
    const projects: Project[] = [{
      id: 9, kind: "project", name: "关注的项目", color: "#4772fa", icon: "folder", group_name: null, status: "active",
      goal: null, notes: null, due_date: null, initiatives: null,
  next_action_task_id: null, next_action_text: null,
      pinned: 1, created_at: "", updated_at: "",
    }];
    const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(Sidebar, {
      projects, tasks: [], tags: [] as Tag[], onTagsChanged: () => {},
    })));
    expect(html.indexOf('>全部项目</span>')).toBeLessThan(html.indexOf("关注项目</div>"));
    expect(html).toContain("关注的项目");
  });
});
