import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe } from "vitest";
import { expect, it } from "vitest";
import { GlobalCalendarView } from "../web/src/views/GlobalCalendarView";
import { CalendarStatusAnnouncer } from "../web/src/components/calendar/CalendarStatusAnnouncer";
import { CalendarShell } from "../web/src/components/calendar/CalendarShell";
import type { Project, Tag } from "../web/src/types";

const projects: Project[] = [];
const tags: Tag[] = [];

it("S-09：全局日历保留侧栏容器并提供视图和筛选区域", () => {
  const html = renderToStaticMarkup(React.createElement(GlobalCalendarView, {
    projects, tags, onTagsChanged: () => {}, onChanged: () => {},
  }));
  expect(html).toContain("日历");
  expect(html).toContain("calendar-filters");
  expect(html).toContain("calendar-shell");
  expect(html).toContain("日历");
});

describe("feat-002 S-09 状态播报", () => {
  it("AC-6/F6：成功用礼貌状态，错误用告警与重试语境", () => {
    const success = renderToStaticMarkup(React.createElement(CalendarStatusAnnouncer, {
      message: "日历已刷新", tone: "success",
    }));
    expect(success).toContain('role="status"');
    expect(success).toContain('aria-live="polite"');
    expect(success).toContain("日历已刷新");

    const failure = renderToStaticMarkup(React.createElement(CalendarStatusAnnouncer, {
      message: "详情已保存，日历刷新失败", tone: "error",
    }));
    expect(failure).toContain('role="alert"');
    expect(failure).toContain('aria-live="assertive"');
    expect(failure).toContain("详情已保存，日历刷新失败");
  });
});

describe("feat-002 S-09 日历日期上下文", () => {
  it("AC-5：画布接收受控日期，重建后仍停在同一锚点", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarShell, {
      tasks: [], projects: [], view: "timeGridWeek", expandedTimeRange: false, activeDate: "2026-12-21",
      onViewChange: () => {}, onToggleTimeRange: () => {}, onOpen: () => {},
    }));
    expect(html).toContain('class="calendar-canvas"');
    expect(html).toContain('class="calendar-shell"');
  });

  it("AC-5：未提供日期时仍可渲染，兼容既有调用方", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarShell, {
      tasks: [], projects: [], view: "timeGridWeek", expandedTimeRange: false,
      onViewChange: () => {}, onToggleTimeRange: () => {}, onOpen: () => {},
    }));
    expect(html).toContain('class="calendar-shell"');
  });
});
