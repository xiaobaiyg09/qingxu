import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Project, Task } from "../web/src/types";
import { CalendarToolbar } from "../web/src/components/calendar/CalendarToolbar";
import { CalendarShell } from "../web/src/components/calendar/CalendarShell";
import { shouldHandleEventKey } from "../web/src/components/calendar/CalendarShell";
import {
  buildCalendarEvents, calendarViewOptions, eventAriaLabel, needsExpandedTimeRange,
} from "../web/src/calendar/calendarConfig";

function task(overrides: Partial<Task>): Task {
  return {
    id: 1, title: "任务", project_id: null, status: "todo", priority: "none",
    due_date: null, schedule_type: "none", start_date: null, end_date: null, start_time: null, end_time: null,
    notes: null, parent_id: null, sort_order: null, completed_at: null, created_at: "2026-12-01", updated_at: "2026-12-01",
    ...overrides,
  };
}

const projects: Project[] = [{
  id: 9, name: "项目九", color: "#4772fa", group_name: null, status: "active", goal: null, notes: null,
  due_date: null, next_action_task_id: null, next_action_text: null, pinned: 0, created_at: "", updated_at: "",
}];

describe("feat-002 S-08 FullCalendar 只读画布配置", () => {
  it("AC-1/4：只转换有排期任务并保留项目、完成态和精确分钟", () => {
    const events = buildCalendarEvents([
      task({ id: 1, title: "无排期" }),
      task({ id: 2, title: "多日全天", project_id: 9, schedule_type: "all_day", due_date: "2026-12-17", start_date: "2026-12-17", end_date: "2026-12-18" }),
      task({ id: 3, title: "精确分钟", status: "done", schedule_type: "timed", due_date: "2026-12-17", start_date: "2026-12-17", start_time: "09:07", end_date: "2026-12-17", end_time: "10:13" }),
    ], projects);

    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      id: "2", start: "2026-12-17", end: "2026-12-19", allDay: true,
      backgroundColor: "#4772fa", extendedProps: { projectName: "项目九", status: "todo" },
    });
    expect(events[1]).toMatchObject({
      id: "3", start: "2026-12-17T09:07", end: "2026-12-17T10:13", allDay: false,
      extendedProps: { projectName: "收件箱", status: "done" },
    });
    expect(eventAriaLabel(events[1])).toContain("已完成");
    expect(eventAriaLabel(events[1])).toContain("收件箱");
    expect(eventAriaLabel(events[1])).toContain("09:07");
  });

  it("AC-3：默认时段和异常时段展开规则稳定", () => {
    const normal = task({ schedule_type: "timed", start_date: "2026-12-17", start_time: "09:00", end_date: "2026-12-17", end_time: "10:00" });
    const early = task({ schedule_type: "timed", start_date: "2026-12-17", start_time: "07:30", end_date: "2026-12-17", end_time: "08:30" });
    const late = task({ schedule_type: "timed", start_date: "2026-12-17", start_time: "22:30", end_date: "2026-12-17", end_time: "23:30" });
    expect(needsExpandedTimeRange([normal])).toBe(false);
    expect(needsExpandedTimeRange([normal, early])).toBe(true);
    expect(needsExpandedTimeRange([late])).toBe(true);
    expect(calendarViewOptions("timeGridWeek", false)).toMatchObject({
      initialView: "timeGridWeek", slotMinTime: "08:00:00", slotMaxTime: "23:00:00",
      slotDuration: "00:30:00", snapDuration: "00:30:00", editable: false, selectable: false, slotEventOverlap: false,
    });
    expect(calendarViewOptions("timeGridDay", true)).toMatchObject({ slotMinTime: "00:00:00", slotMaxTime: "24:00:00" });
    expect(calendarViewOptions("dayGridMonth", false)).toMatchObject({ initialView: "dayGridMonth", editable: false });
  });

  it("AC-5：工具栏提供日期导航、视图切换和时段展开控制", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarToolbar, {
      rangeLabel: "2026年12月14日–20日", view: "timeGridWeek", expandedTimeRange: false,
      onPrevious: () => {}, onToday: () => {}, onNext: () => {}, onViewChange: () => {}, onToggleTimeRange: () => {},
    }));
    for (const label of ["上一范围", "今天", "下一范围", "日视图", "周视图", "月视图", "展开完整时段"]) {
      expect(html).toContain(`aria-label="${label}"`);
    }
    expect(html).toContain("2026年12月14日–20日");
  });

  it("AC-1/5：CalendarShell 可独立渲染只读周视图合同", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarShell, {
      tasks: [], projects: [], view: "timeGridWeek", expandedTimeRange: false,
      onViewChange: () => {}, onToggleTimeRange: () => {}, onOpen: () => {},
    }));
    expect(html).toContain('class="calendar-shell"');
    expect(html).toContain('class="calendar-canvas"');
  });

  it("AC-5：Enter 交给原生点击，Space 才由自定义键盘处理", () => {
    expect(shouldHandleEventKey("Enter")).toBe(false);
    expect(shouldHandleEventKey(" ")).toBe(true);
    expect(shouldHandleEventKey("Escape")).toBe(false);
  });
});
