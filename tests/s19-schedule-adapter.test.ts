import { afterEach, describe, expect, it } from "vitest";
import type { Task } from "../web/src/types";
import {
  addDays,
  allDayToTimed,
  changeStartKeepingDuration,
  setEndClock,
  timedToAllDay,
} from "../web/src/calendar/scheduleRules";
import { calendarEventToSchedule, taskToCalendarEvent } from "../web/src/calendar/taskEventAdapter";

const originalTz = process.env.TZ;
afterEach(() => { process.env.TZ = originalTz; });

function task(overrides: Partial<Task>): Task {
  return {
    id: 42, title: "写 PRD", project_id: null, status: "todo", priority: "none",
    due_date: null, schedule_type: "none", start_date: null, end_date: null,
    start_time: null, end_time: null, notes: null, parent_id: null, sort_order: null,
    completed_at: null, created_at: "2026-12-01", updated_at: "2026-12-01",
    ...overrides,
  };
}

describe("feat-002 S-05 前端排期转换与日历适配器", () => {
  it("AC-5：超过或等于全天长度的跨日定时任务按全天事件呈现，短跨日仍保留时间段", () => {
    const fullDay = task({
      id: 88, title: "跨日无具体时段", schedule_type: "timed", due_date: "2026-12-14",
      start_date: "2026-12-14", start_time: "09:30", end_date: "2026-12-15", end_time: "09:30",
    });
    expect(taskToCalendarEvent(fullDay)).toMatchObject({ start: "2026-12-14", end: "2026-12-16", allDay: true });
    const shortCrossDay = task({
      id: 89, title: "跨午夜短任务", schedule_type: "timed", due_date: "2026-12-14",
      start_date: "2026-12-14", start_time: "23:45", end_date: "2026-12-15", end_time: "00:15",
    });
    expect(taskToCalendarEvent(shortCrossDay)).toMatchObject({ start: "2026-12-14T23:45", end: "2026-12-15T00:15", allDay: false });
  });
  it("AC-1：单日和多日全天切换为默认时间段", () => {
    expect(allDayToTimed({ start_date: "2026-12-17", end_date: "2026-12-17" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-17", start_time: "09:00",
      end_date: "2026-12-17", end_time: "10:00", due_date: "2026-12-17",
    });
    expect(allDayToTimed({ start_date: "2026-12-17", end_date: "2026-12-18" })).toMatchObject({
      start_date: "2026-12-17", start_time: "09:00", end_date: "2026-12-18", end_time: "10:00",
    });
  });

  it("AC-2：时间段转全天保留日期，较早结束钟点自动次日", () => {
    expect(timedToAllDay({ start_date: "2026-12-17", end_date: "2026-12-18" })).toEqual({
      schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-18",
      start_time: null, end_time: null, due_date: "2026-12-17",
    });
    expect(setEndClock({ start_date: "2026-12-17", start_time: "20:00", end_date: "2026-12-17" }, "01:00")).toMatchObject({
      end_date: "2026-12-18", end_time: "01:00",
    });
  });

  it("AC-3：修改开始时间保持分钟级时长并跨月跨年", () => {
    expect(changeStartKeepingDuration({
      start_date: "2026-12-17", start_time: "09:00", end_date: "2026-12-17", end_time: "10:30",
    }, "2026-12-31", "23:30")).toEqual({
      schedule_type: "timed", start_date: "2026-12-31", start_time: "23:30",
      end_date: "2027-01-01", end_time: "01:00", due_date: "2026-12-31",
    });
  });

  it.each([
    ["零时长", "10:00", "10:00"],
    ["负时长", "11:00", "10:00"],
  ])("AC-3：%s 的原范围会被拒绝", (_name, startTime, endTime) => {
    expect(() => changeStartKeepingDuration({
      start_date: "2026-12-17", start_time: startTime, end_date: "2026-12-17", end_time: endTime,
    }, "2026-12-18", "09:00")).toThrow(/时长/);
  });

  it("AC-2：结束钟点等于开始钟点时拒绝零时长", () => {
    expect(() => setEndClock({
      start_date: "2026-12-17", start_time: "20:00", end_date: "2026-12-17",
    }, "20:00")).toThrow(/结束时间/);
  });

  it("AC-4：全天包含式结束日期与事件排他 end 可逆，含闰日", () => {
    const source = task({
      schedule_type: "all_day", due_date: "2024-02-28", start_date: "2024-02-28", end_date: "2024-02-29",
    });
    const event = taskToCalendarEvent(source);
    if (!event) throw new Error("全天任务应转换为事件");
    expect(event).toMatchObject({ id: "42", start: "2024-02-28", end: "2024-03-01", allDay: true });
    expect(calendarEventToSchedule(event)).toEqual({
      schedule_type: "all_day", start_date: "2024-02-28", end_date: "2024-02-29",
      start_time: null, end_time: null, due_date: "2024-02-28",
    });
  });

  it("AC-4：单日跨年全天可逆，无排期不生成事件", () => {
    const source = task({
      schedule_type: "all_day", due_date: "2026-12-31", start_date: "2026-12-31", end_date: "2026-12-31",
    });
    const event = taskToCalendarEvent(source);
    if (!event) throw new Error("单日全天应转换为事件");
    expect(event).toMatchObject({ start: "2026-12-31", end: "2027-01-01", allDay: true });
    expect(calendarEventToSchedule(event)).toMatchObject({ start_date: "2026-12-31", end_date: "2026-12-31" });
    expect(taskToCalendarEvent(task({ schedule_type: "none" }))).toBeNull();
  });

  it("AC-4：四位低年份日期算术不发生 1900 偏移", () => {
    expect(addDays("0001-12-31", 1)).toBe("0002-01-01");
    expect(addDays("0004-02-28", 1)).toBe("0004-02-29");
  });

  it("AC-5：具体时间字符串不随进程时区换算且保留精确分钟", () => {
    const source = task({
      schedule_type: "timed", due_date: "2026-12-17", start_date: "2026-12-17", start_time: "09:07",
      end_date: "2026-12-17", end_time: "10:13",
    });
    for (const timezone of ["Asia/Shanghai", "Asia/Tokyo", "America/New_York"]) {
      process.env.TZ = timezone;
      const event = taskToCalendarEvent(source);
      if (!event) throw new Error("时间段任务应转换为事件");
      expect(event).toMatchObject({ start: "2026-12-17T09:07", end: "2026-12-17T10:13", allDay: false });
      expect(calendarEventToSchedule(event)).toMatchObject({
        start_date: "2026-12-17", start_time: "09:07", end_date: "2026-12-17", end_time: "10:13",
      });
    }
  });
});
