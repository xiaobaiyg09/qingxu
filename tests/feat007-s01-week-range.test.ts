import { describe, expect, it } from "vitest";
import { getTimelineDates, getTimelineRange, getWeekRange, shiftWeekRange } from "../shared/weekRange";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { ListView } from "../web/src/views/ListView";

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

  it("AC-2：日粒度时间轴跨多周连续，默认窗口包含今天前两周和后四周", () => {
    const range = getTimelineRange("2026-12-22");
    expect(range).toEqual({ start: "2026-12-08", end: "2027-01-18" });
    const dates = getTimelineDates(range);
    expect(dates).toHaveLength(42);
    expect(dates[14]).toBe("2026-12-22");
    expect(dates[41]).toBe("2027-01-18");
  });

  it("AC-1：仅本周列表提供列表/时间线视图切换", () => {
    const props = { title: "本周", filter: "week", tags: [], onTagsChanged: () => {} };
    const week = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(ListView, props)));
    const today = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(ListView, { ...props, title: "今天", filter: "today" })));
    expect(week).toContain("时间线");
    expect(week).toContain("列表");
    expect(today).not.toContain("时间线");
  });
});
