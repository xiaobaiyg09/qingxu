import { describe, expect, it } from "vitest";
import { getWeekRange, shiftWeekRange } from "../shared/weekRange";

describe("feat-007 S-01 本周范围", () => {
  it("AC-2：任意日期归入周一至周日自然周", () => {
    expect(getWeekRange("2026-12-22")).toEqual({ start: "2026-12-21", end: "2026-12-27" });
  });

  it("AC-3：前后周导航跨年连续", () => {
    const current = getWeekRange("2027-01-01");
    expect(current).toEqual({ start: "2026-12-28", end: "2027-01-03" });
    expect(shiftWeekRange(current, 1)).toEqual({ start: "2027-01-04", end: "2027-01-10" });
    expect(shiftWeekRange(current, -1)).toEqual({ start: "2026-12-21", end: "2026-12-27" });
  });
});
