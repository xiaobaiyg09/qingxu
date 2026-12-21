import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ProjectCalendarView } from "../web/src/components/calendar/ProjectCalendarView";
import type { Project } from "../web/src/types";

const projects: Project[] = [
  { id: 9, kind: "project", name: "项目九", color: "#4772fa", icon: "folder", group_name: null, status: "active", goal: null, notes: null, due_date: null, initiatives: null,
  next_action_task_id: null, next_action_text: null, pinned: 0, created_at: "", updated_at: "" },
];

it("S-13：项目日历复用统一 CalendarShell，且不渲染全局项目多选", () => {
  const html = renderToStaticMarkup(React.createElement(ProjectCalendarView, {
    projectId: 9, projects, onOpenTask: () => {}, onChanged: () => {},
  }));
  expect(html).toContain("calendar-shell");
  expect(html).toContain("project-calendar");
  expect(html).not.toContain("calendar-filters");
  expect(html).not.toContain("项目筛选");
});
