import { describe, expect, it } from "vitest";
import { getTimelineDates, getTimelineRange } from "../shared/continuousTimelineRange";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { ListView } from "../web/src/views/ListView";

describe("feat-007 S-01 连续日时间轴", () => {
  it("AC-2：日粒度时间轴跨多周连续，默认窗口包含今天前两周和后四周", () => {
    const range = getTimelineRange("2026-12-22");
    expect(range).toEqual({ start: "2026-12-08", end: "2027-01-18" });
    const dates = getTimelineDates(range);
    expect(dates).toHaveLength(42);
    expect(dates[14]).toBe("2026-12-22");
    expect(dates[41]).toBe("2027-01-18");
    const acrossYear = getTimelineRange("2027-01-01");
    expect(acrossYear).toEqual({ start: "2026-12-18", end: "2027-01-28" });
    expect(getTimelineDates(acrossYear)[14]).toBe("2027-01-01");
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
