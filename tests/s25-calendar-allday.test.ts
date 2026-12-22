import { describe, expect, it } from "vitest";
import type { Task } from "../web/src/types";
import { calendarViewOptions } from "../web/src/calendar/calendarConfig";
import { allDayDropToTimed, timedDropToAllDay } from "../web/src/calendar/allDayConversion";

function task(overrides: Partial<Task>): Task {
  return {
    id: 9, title: "任务", project_id: null, status: "todo", priority: "none",
    due_date: null, schedule_type: "none", start_date: null, end_date: null,
    start_time: null, end_time: null, notes: null, parent_id: null, sort_order: null,
    completed_at: null, created_at: "2026-12-01", updated_at: "2026-12-01",
    ...overrides,
  };
}

describe("feat-002 S-11 全天与时间段双向转换", () => {
  it("全天拖入小时轴的预览也默认15分钟", () => {
    expect(calendarViewOptions("timeGridWeek", { early: false, late: false }).defaultTimedEventDuration).toBe("00:15:00");
  });
  it("AC-1：单日全天拖到 14:30 变为 14:30-14:45", () => {
    const single = task({ schedule_type: "all_day", due_date: "2026-12-17", start_date: "2026-12-17", end_date: "2026-12-17" });
    expect(allDayDropToTimed(single, { start: "2026-12-20T14:30", end: "2026-12-20T15:30" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "14:30",
      end_date: "2026-12-20", end_time: "14:45", due_date: "2026-12-20",
    });
  });

  it("AC-1：多日全天拖到 14:30 同样压缩为15分钟，不保留原跨度", () => {
    const multi = task({ schedule_type: "all_day", due_date: "2026-12-17", start_date: "2026-12-17", end_date: "2026-12-19" });
    expect(allDayDropToTimed(multi, { start: "2026-12-20T14:30", end: "2026-12-20T15:30" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "14:30",
      end_date: "2026-12-20", end_time: "14:45", due_date: "2026-12-20",
    });
  });

  it("AC-2：跨两日时间段拖到 20 日全天区变为 20-21 两日全天", () => {
    const overnight = task({
      schedule_type: "timed", due_date: "2026-12-17", start_date: "2026-12-17", start_time: "20:00",
      end_date: "2026-12-18", end_time: "01:00",
    });
    expect(timedDropToAllDay(overnight, "2026-12-20")).toEqual({
      schedule_type: "all_day", start_date: "2026-12-20", end_date: "2026-12-21",
      start_time: null, end_time: null, due_date: "2026-12-20",
    });
  });

  it("AC-2：同日时间段拖到全天区变为单日全天", () => {
    const sameDay = task({
      schedule_type: "timed", due_date: "2026-12-17", start_date: "2026-12-17", start_time: "09:00",
      end_date: "2026-12-17", end_time: "10:00",
    });
    expect(timedDropToAllDay(sameDay, "2026-12-20")).toEqual({
      schedule_type: "all_day", start_date: "2026-12-20", end_date: "2026-12-20",
      start_time: null, end_time: null, due_date: "2026-12-20",
    });
  });

  it("非对应类型不产生转换", () => {
    const timed = task({ schedule_type: "timed", start_date: "2026-12-17", start_time: "09:00", end_date: "2026-12-17", end_time: "10:00" });
    const allDay = task({ schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-17" });
    expect(allDayDropToTimed(timed, { start: "2026-12-20T14:30", end: "2026-12-20T15:30" })).toBeNull();
    expect(timedDropToAllDay(allDay, "2026-12-20")).toBeNull();
  });

  it("AC-1：任意落点都恰好15分钟，跨午夜顺延次日", () => {
    const allDay = task({ schedule_type: "all_day", due_date: "2026-12-17", start_date: "2026-12-17", end_date: "2026-12-17" });
    const duration = (draft: { start_date: string | null; start_time: string | null; end_date: string | null; end_time: string | null }) => {
      if (!draft.start_date || !draft.start_time || !draft.end_date || !draft.end_time) throw new Error("缺少时间字段");
      const minutes = (date: string, time: string) => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 60000 + (+time.slice(0, 2) * 60 + +time.slice(3, 5));
      return minutes(draft.end_date, draft.end_time) - minutes(draft.start_date, draft.start_time);
    };
    for (const start of ["00:00", "08:00", "14:30", "22:30", "23:00", "23:30", "23:45", "23:50"]) {
      const draft = allDayDropToTimed(allDay, { start: `2026-12-20T${start}`, end: `2026-12-20T${start}` });
      expect(draft).not.toBeNull();
      expect(duration(draft!)).toBe(15);
      expect(draft!.due_date).toBe("2026-12-20");
    }
    expect(allDayDropToTimed(allDay, { start: "2026-12-20T23:45", end: "" })).toMatchObject({ end_date: "2026-12-21", end_time: "00:00" });
    expect(allDayDropToTimed(allDay, { start: "2026-12-20T23:50", end: "" })).toMatchObject({ end_date: "2026-12-21", end_time: "00:05" });
  });
});
