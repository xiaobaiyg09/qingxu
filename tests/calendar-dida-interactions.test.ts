import { describe, expect, it } from "vitest";
import { calendarScrollAnchor, calendarViewFromShortcut } from "../web/src/calendar/calendarInteractions";
import { draftToCalendarEvent, isDraftOnDate } from "../web/src/calendar/calendarConfig";

describe("日历复刻滴答的日周月核心交互", () => {
  it("D/W/M 与 1/2/3 都切换对应视图，忽略大小写和带修饰键的快捷键", () => {
    for (const key of ["d", "D", "1"]) expect(calendarViewFromShortcut({ key })).toBe("timeGridDay");
    for (const key of ["w", "W", "2"]) expect(calendarViewFromShortcut({ key })).toBe("timeGridWeek");
    for (const key of ["m", "M", "3"]) expect(calendarViewFromShortcut({ key })).toBe("dayGridMonth");
    expect(calendarViewFromShortcut({ key: "d", metaKey: true })).toBeNull();
    expect(calendarViewFromShortcut({ key: "2", ctrlKey: true })).toBeNull();
    expect(calendarViewFromShortcut({ key: "3", altKey: true })).toBeNull();
    expect(calendarViewFromShortcut({ key: "Escape" })).toBeNull();
  });

  it("进入日周视图时停在当前时刻前约两小时，并对齐到15分钟刻度", () => {
    expect(calendarScrollAnchor(new Date(2026, 11, 22, 13, 12))).toBe("11:00:00");
    expect(calendarScrollAnchor(new Date(2026, 11, 22, 8, 17))).toBe("06:00:00");
    expect(calendarScrollAnchor(new Date(2026, 11, 22, 0, 45))).toBe("00:00:00");
  });

  it("草稿有可识别的选区文案，点击月日期时能标记对应日期", () => {
    const timed = { schedule_type: "timed" as const, start_date: "2026-12-22", start_time: "14:30", end_date: "2026-12-22", end_time: "15:15", due_date: "2026-12-22" };
    const dated = { schedule_type: "all_day" as const, start_date: "2026-12-22", end_date: "2026-12-22", start_time: null, end_time: null, due_date: "2026-12-22" };
    expect(draftToCalendarEvent(timed)).toMatchObject({ title: "新任务", allDay: false });
    expect(isDraftOnDate(dated, "2026-12-22")).toBe(true);
    expect(isDraftOnDate(dated, "2026-12-23")).toBe(false);
    expect(isDraftOnDate(timed, "2026-12-22")).toBe(true);
    expect(isDraftOnDate(null, "2026-12-22")).toBe(false);
  });
});
