import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Project, Task } from "../web/src/types";
import { CalendarToolbar } from "../web/src/components/calendar/CalendarToolbar";
import { CalendarShell } from "../web/src/components/calendar/CalendarShell";
import {
  DRAFT_EVENT_ID, buildCalendarEvents, calendarTimeRangeControlAt, calendarViewOptions, draftToCalendarEvent, eventAriaLabel,
  needsExpandedTimeRange, needsExpandedTimeRangeParts,
} from "../web/src/calendar/calendarConfig";
import { anchorPosition } from "../web/src/calendar/popoverPosition";

function task(overrides: Partial<Task>): Task {
  return {
    id: 1, title: "任务", project_id: null, status: "todo", priority: "none",
    due_date: null, schedule_type: "none", start_date: null, end_date: null, start_time: null, end_time: null,
    notes: null, parent_id: null, sort_order: null, completed_at: null, created_at: "2026-12-01", updated_at: "2026-12-01",
    ...overrides,
  };
}

const projects: Project[] = [{
  id: 9, kind: "project", name: "项目九", color: "#4772fa", icon: "folder", group_name: null, status: "active", goal: null, notes: null,
  due_date: null, initiatives: null,
  next_action_task_id: null, next_action_text: null, pinned: 0, created_at: "", updated_at: "",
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
    const atFold = task({ schedule_type: "timed", start_date: "2026-12-17", start_time: "23:00", end_date: "2026-12-18", end_time: "00:00" });
    expect(needsExpandedTimeRange([normal])).toBe(false);
    expect(needsExpandedTimeRange([normal, early])).toBe(true);
    expect(needsExpandedTimeRange([late])).toBe(true);
    expect(needsExpandedTimeRange([atFold])).toBe(true);
    expect(calendarViewOptions("timeGridWeek", { early: false, late: false })).toMatchObject({
      initialView: "timeGridWeek", slotMinTime: "08:00:00", slotMaxTime: "21:00:00",
      slotDuration: "00:15:00", snapDuration: "00:15:00", editable: false, selectable: false, slotEventOverlap: false,
      slotLabelInterval: { hours: 1 },
    });
    expect(calendarViewOptions("timeGridDay", { early: true, late: false })).toMatchObject({ slotMinTime: "00:00:00", slotMaxTime: "21:00:00" });
    expect(calendarViewOptions("timeGridDay", { early: false, late: true })).toMatchObject({ slotMinTime: "08:00:00", slotMaxTime: "24:00:00" });
    expect(calendarViewOptions("dayGridMonth", { early: false, late: false })).toMatchObject({ initialView: "dayGridMonth", editable: false });
  });

  it("AC-3：早间与晚间折叠独立判断", () => {
    const early = task({ schedule_type: "timed", start_date: "2026-12-17", start_time: "06:30", end_date: "2026-12-17", end_time: "07:30" });
    const late = task({ schedule_type: "timed", start_date: "2026-12-17", start_time: "22:00", end_date: "2026-12-17", end_time: "22:45" });
    const normal = task({ schedule_type: "timed", start_date: "2026-12-17", start_time: "09:00", end_date: "2026-12-17", end_time: "10:00" });
    expect(needsExpandedTimeRangeParts([normal])).toEqual({ early: false, late: false });
    expect(needsExpandedTimeRangeParts([early])).toEqual({ early: true, late: false });
    expect(needsExpandedTimeRangeParts([late])).toEqual({ early: false, late: true });
    expect(needsExpandedTimeRangeParts([normal, early, late])).toEqual({ early: true, late: true });
  });

  it("AC-5：工具栏提供日期导航和视图切换，时段控制留在时间轴画布", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarToolbar, {
      rangeLabel: "2026年12月14日–20日", view: "timeGridWeek",
      onPrevious: () => {}, onToday: () => {}, onNext: () => {}, onViewChange: () => {},
    }));
    for (const label of ["上一范围", "今天", "下一范围"]) {
      expect(html).toContain(`aria-label="${label}"`);
    }
    expect(html).toContain('aria-label="日历视图：周视图"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).not.toContain('aria-label="展开早间时段"');
    expect(html).not.toContain('aria-label="展开晚间时段"');
    expect(html).toContain("2026年12月14日–20日");
    expect(calendarTimeRangeControlAt("timeGridWeek", 8, false, false)).toEqual({ kind: "early", expanded: false, rangeLabel: "00–08" });
    expect(calendarTimeRangeControlAt("timeGridWeek", 0, true, false)).toEqual({ kind: "early", expanded: true, rangeLabel: "00–08" });
    expect(calendarTimeRangeControlAt("timeGridWeek", 20, false, false)).toEqual({ kind: "late", expanded: false, rangeLabel: "21–24" });
    expect(calendarTimeRangeControlAt("timeGridWeek", 23, false, true)).toEqual({ kind: "late", expanded: true, rangeLabel: "21–24" });
  });

  it("AC-1/5：CalendarShell 可独立渲染只读周视图合同", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarShell, {
      tasks: [], projects: [], view: "timeGridWeek",
      onViewChange: () => {}, onOpen: () => {},
    }));
    expect(html).toContain('class="calendar-shell"');
    expect(html).toContain('class="calendar-canvas"');
    expect(html).not.toContain('class="calendar-hours"');
  });

  it("AC-1：新建草稿生成专用占位事件，不进入任务事件", () => {
    const tasks = [task({ id: 7, title: "真实任务", schedule_type: "timed", start_date: "2026-12-17", start_time: "09:00", end_date: "2026-12-17", end_time: "10:00" })];
    const events = buildCalendarEvents(tasks, projects);
    expect(events.map((event) => event.id)).toEqual(["7"]);
    expect(draftToCalendarEvent({
      schedule_type: "timed", start_date: "2026-12-17", start_time: "13:30",
      end_date: "2026-12-17", end_time: "14:30", due_date: "2026-12-17",
    })).toMatchObject({
      id: DRAFT_EVENT_ID, start: "2026-12-17T13:30", end: "2026-12-17T14:30", allDay: false,
    });
    expect(draftToCalendarEvent({
      schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-17",
      start_time: null, end_time: null, due_date: "2026-12-17",
    })).toMatchObject({ id: DRAFT_EVENT_ID, start: "2026-12-17", end: "2026-12-18", allDay: true });
  });

  it("AC-3：日历配置为 15 分钟槽和 15 分钟吸附", () => {
    expect(calendarViewOptions("timeGridWeek", { early: false, late: false })).toMatchObject({
      slotDuration: "00:15:00", snapDuration: "00:15:00",
    });
  });

  it("AC-5：时间轴标签每小时显示一次，槽仍为 15 分钟", () => {
    expect(calendarViewOptions("timeGridWeek", { early: false, late: false })).toMatchObject({
      slotDuration: "00:15:00", snapDuration: "00:15:00", slotLabelInterval: { hours: 1 },
    });
  });

  it("AC-5：新建卡片优先靠近选区并在边缘避让", () => {
    expect(anchorPosition({ top: 120, left: 180, width: 0, height: 0 }, { width: 1000, height: 700 }, { width: 400, height: 320 }))
      .toEqual({ top: 120, left: 192 });
    expect(anchorPosition({ top: 640, left: 950, width: 0, height: 0 }, { width: 1000, height: 700 }, { width: 400, height: 320 }))
      .toEqual({ top: 308, left: 538 });
  });

});
