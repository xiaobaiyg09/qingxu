import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CalendarShell } from "../web/src/components/calendar/CalendarShell";
import { CalendarDraftPanel } from "../web/src/components/calendar/CalendarDraftPanel";
import {
  DEFAULT_HIDDEN_AFTER_HOUR, DEFAULT_HIDDEN_BEFORE_HOUR, HIDDEN_HOUR_HEIGHT,
  hiddenHourAfterDrag, hiddenTimeGridRange, hourAlignedScrollTime,
} from "../web/src/calendar/hiddenTimeRange";
import { nextTaskPriority } from "../web/src/taskPriority";
import { selectionToSchedule } from "../web/src/calendar/quickCreate";

describe("feat-002 S-14 隐藏时段与新建优先级", () => {
  it("隐藏时段折叠后可重新展开为完整时间轴供调整", () => {
    expect({ before: DEFAULT_HIDDEN_BEFORE_HOUR, after: DEFAULT_HIDDEN_AFTER_HOUR }).toEqual({ before: 8, after: 21 });
    expect(hiddenTimeGridRange(false, 8, 21)).toEqual({ slotMinTime: "08:00:00", slotMaxTime: "21:00:00" });
    expect(hiddenTimeGridRange(true, 8, 21)).toEqual({ slotMinTime: "00:00:00", slotMaxTime: "24:00:00" });
  });

  it("收起隐藏时段后将滚动定位回整点，避免行内容被边界裁切", () => {
    expect(hourAlignedScrollTime("09:15:00")).toBe("09:00:00");
    expect(hourAlignedScrollTime("00:00:00")).toBe("00:00:00");
  });

  it("拖动隐藏边界按整点吸附，并始终保留可操作的时间", () => {
    expect(hiddenHourAfterDrag("top", 8, 300, 300 + HIDDEN_HOUR_HEIGHT, HIDDEN_HOUR_HEIGHT, 21)).toBe(9);
    expect(hiddenHourAfterDrag("top", 8, 300, 300 - HIDDEN_HOUR_HEIGHT * 2, HIDDEN_HOUR_HEIGHT, 21)).toBe(6);
    expect(hiddenHourAfterDrag("top", 8, 300, 2000, HIDDEN_HOUR_HEIGHT, 21)).toBe(20);
    expect(hiddenHourAfterDrag("bottom", 21, 300, 300 - HIDDEN_HOUR_HEIGHT, HIDDEN_HOUR_HEIGHT, 8)).toBe(20);
    expect(hiddenHourAfterDrag("bottom", 21, 300, 2000, HIDDEN_HOUR_HEIGHT, 8)).toBe(24);
    expect(hiddenHourAfterDrag("bottom", 21, 300, 300 - HIDDEN_HOUR_HEIGHT * 20, HIDDEN_HOUR_HEIGHT, 8)).toBe(9);
  });

  it("日、周视图显示可点击的隐藏时段摘要，月视图不显示", () => {
    const common = { tasks: [], projects: [], activeDate: "2026-12-22", onViewChange: () => {}, onOpen: () => {} };
    const week = renderToStaticMarkup(React.createElement(CalendarShell, { ...common, view: "timeGridWeek" }));
    expect(week).toContain("calendar-hidden-summary-top");
    expect(week).toContain("calendar-hidden-summary-bottom");
    expect(week).toContain("calendar-hidden-layer");
    expect(week).toContain("calendar-hidden-continuation-top");
    expect(week).toContain("calendar-hidden-continuation-bottom");
    expect(week).not.toContain("calendar-hidden-band");
    expect(week).toContain("00:00");
    expect(week).toContain("08:00");
    expect(week).toContain("21:00");
    expect(week).toContain("24:00");
    expect(week).toContain("调整隐藏时段");
    expect(week).not.toContain("calendar-axis-range");
    const month = renderToStaticMarkup(React.createElement(CalendarShell, { ...common, view: "dayGridMonth" }));
    expect(month).not.toContain("calendar-hidden-summary");
    expect(month).not.toContain("calendar-hidden-continuation");
  });

  it("新建任务弹窗恢复优先级循环：无 → 低 → 中 → 高 → 无", () => {
    expect(nextTaskPriority("none")).toBe("low");
    expect(nextTaskPriority("low")).toBe("medium");
    expect(nextTaskPriority("medium")).toBe("high");
    expect(nextTaskPriority("high")).toBe("none");
    const html = renderToStaticMarkup(React.createElement(CalendarDraftPanel, {
      initialSchedule: selectionToSchedule({ start: "2026-12-22T09:00", end: "2026-12-22T09:15" }),
      projects: [], onCreate: async () => true, onClose: () => {},
    }));
    expect(html).toContain('aria-label="新任务优先级：无"');
    expect(html).toContain("td-priority");
  });

  it("全局与项目日历提交创建请求时携带草稿优先级", () => {
    const globalSource = readFileSync("web/src/views/GlobalCalendarView.tsx", "utf8");
    const projectSource = readFileSync("web/src/components/calendar/ProjectCalendarView.tsx", "utf8");
    expect(globalSource).toContain('priority: input.priority ?? "none"');
    expect(projectSource).toContain('priority: input.priority ?? "none"');
  });
});
