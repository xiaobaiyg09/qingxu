import { describe, expect, it } from "vitest";
import { scheduleRangeIncludesDate, scheduleRangeOverlaps } from "../web/src/scheduleRange";

describe("feat-002 S-04 侧栏排期计数范围", () => {
  it("全天结束日期包含当天", () => {
    const task = { schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-18", end_time: null };
    expect(scheduleRangeIncludesDate(task, "2026-12-18")).toBe(true);
    expect(scheduleRangeIncludesDate(task, "2026-12-19")).toBe(false);
  });

  it("时间段午夜结束不占次日", () => {
    const midnight = { schedule_type: "timed", start_date: "2026-12-17", end_date: "2026-12-18", end_time: "00:00" };
    const afterMidnight = { ...midnight, end_time: "00:01" };
    expect(scheduleRangeIncludesDate(midnight, "2026-12-18")).toBe(false);
    expect(scheduleRangeIncludesDate(afterMidnight, "2026-12-18")).toBe(true);
  });

  it("跨周排期与自然周相交", () => {
    const task = { schedule_type: "all_day", start_date: "2026-12-13", end_date: "2026-12-14", end_time: null };
    expect(scheduleRangeOverlaps(task, "2026-12-14", "2026-12-20")).toBe(true);
    expect(scheduleRangeOverlaps(task, "2026-12-15", "2026-12-20")).toBe(false);
  });
});
