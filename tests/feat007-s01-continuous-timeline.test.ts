import { describe, expect, it } from "vitest";
import { getTimelineDates, getTimelineRange } from "../shared/continuousTimelineRange";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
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
    const render = (viewProps: typeof props) => renderToStaticMarkup(React.createElement(RouterProvider, { router: createMemoryRouter([{ path: "*", element: React.createElement(ListView, viewProps) }]) }));
    const week = render(props);
    const today = render({ ...props, title: "今天", filter: "today" });
    expect(week).toContain("周关键结果");
    expect(week).toContain("这一周要拿到什么关键结果");
    expect(week).toContain("本周视图");
    expect(week).toContain("时间线");
    expect(week).toContain("列表");
    expect(today).not.toContain("时间线");
    expect(today).not.toContain("周关键结果");
  });
});
