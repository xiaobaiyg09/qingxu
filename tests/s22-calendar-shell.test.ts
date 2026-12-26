import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Project, Task } from "../web/src/types";
import { CalendarToolbar } from "../web/src/components/calendar/CalendarToolbar";
import { CalendarShell } from "../web/src/components/calendar/CalendarShell";
import {
  DRAFT_EVENT_ID, buildCalendarEvents, calendarViewOptions, draftToCalendarEvent, eventAriaLabel,
} from "../web/src/calendar/calendarConfig";
import { ALL_DAY_HEIGHT_DEFAULT, ALL_DAY_HEIGHT_MAX, ALL_DAY_HEIGHT_MIN, allDayHeightAfterDrag, clampAllDayHeight, loadAllDayHeight, saveAllDayHeight } from "../web/src/calendar/allDayResize";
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
  it("保存并恢复浏览器中的全天区域高度", () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) };
    expect(loadAllDayHeight(storage)).toBe(ALL_DAY_HEIGHT_DEFAULT);
    saveAllDayHeight(storage, 132);
    expect(loadAllDayHeight(storage)).toBe(132);
    values.set("calendar.allDayHeight", "999");
    expect(loadAllDayHeight(storage)).toBe(ALL_DAY_HEIGHT_DEFAULT);
  });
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

  it("时间轴连续显示完整 24 小时，不再压缩早间或晚间", () => {
    expect(calendarViewOptions("timeGridWeek")).toMatchObject({
      initialView: "timeGridWeek", slotMinTime: "00:00:00", slotMaxTime: "24:00:00",
      slotDuration: "00:15:00", snapDuration: "00:01:00", editable: false, selectable: false, slotEventOverlap: false,
      slotLabelInterval: { hours: 1 },
    });
    expect(calendarViewOptions("timeGridDay")).toMatchObject({
      slotMinTime: "00:00:00", slotMaxTime: "24:00:00",
    });
    expect(calendarViewOptions("dayGridMonth")).toMatchObject({ initialView: "dayGridMonth", editable: false });
  });

  it("全天区域高度可拖动调整，并限制在可用范围内", () => {
    expect(ALL_DAY_HEIGHT_MIN).toBeLessThan(ALL_DAY_HEIGHT_DEFAULT);
    expect(ALL_DAY_HEIGHT_MAX).toBeGreaterThan(ALL_DAY_HEIGHT_DEFAULT);
    expect(allDayHeightAfterDrag(56, 300, 390)).toBe(146);
    expect(allDayHeightAfterDrag(56, 300, 310)).toBe(66);
    expect(clampAllDayHeight(1)).toBe(ALL_DAY_HEIGHT_MIN);
    expect(clampAllDayHeight(999)).toBe(ALL_DAY_HEIGHT_MAX);
  });

  it("AC-5：工具栏只保留日期导航、视图切换和筛选，不再展示新建任务按钮", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarToolbar, {
      rangeLabel: "2026年12月14日–20日", view: "timeGridWeek",
      onPrevious: () => {}, onToday: () => {}, onNext: () => {}, onViewChange: () => {},
    }));
    for (const label of ["上一范围", "今天", "下一范围"]) {
      expect(html).toContain(`aria-label="${label}"`);
    }
    expect(html).toContain('aria-label="日历视图：周视图"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).not.toContain('aria-label="收起早间时段"');
    expect(html).not.toContain('aria-label="收起晚间时段"');
    expect(html).not.toContain("calendar-create-button");
    expect(html).toContain("2026年12月14日–20日");
  });

  it("AC-1/5：CalendarShell 可独立渲染只读周视图合同", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarShell, {
      tasks: [], projects: [], view: "timeGridWeek",
      onViewChange: () => {}, onOpen: () => {},
    }));
    expect(html).toContain('class="calendar-shell"');
    expect(html).toMatch(/class="calendar-canvas\b/);
    expect(html).toContain('role="separator"');
    expect(html).toContain('aria-label="调整全天区域高度"');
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

  it("AC-3：日历配置为 15 分钟视觉槽和 1 分钟吸附", () => {
    expect(calendarViewOptions("timeGridWeek")).toMatchObject({
      slotDuration: "00:15:00", snapDuration: "00:01:00",
    });
  });

  it("AC-5：时间轴标签每小时显示一次，槽仍为 15 分钟", () => {
    expect(calendarViewOptions("timeGridWeek")).toMatchObject({
      slotDuration: "00:15:00", snapDuration: "00:01:00", slotLabelInterval: { hours: 1 },
    });
  });

  it("AC-5：新建卡片优先靠近选区并在边缘避让", () => {
    expect(anchorPosition({ top: 120, left: 180, width: 0, height: 0 }, { width: 1000, height: 700 }, { width: 400, height: 320 }))
      .toEqual({ top: 120, left: 192 });
    expect(anchorPosition({ top: 640, left: 950, width: 0, height: 0 }, { width: 1000, height: 700 }, { width: 400, height: 320 }))
      .toEqual({ top: 308, left: 538 });
  });

});
