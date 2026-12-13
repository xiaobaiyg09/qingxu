import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { GlobalCalendarView } from "../web/src/views/GlobalCalendarView";
import type { Project, Tag } from "../web/src/types";

const projects: Project[] = [];
const tags: Tag[] = [];

it("S-09：全局日历保留侧栏容器并提供视图和筛选区域", () => {
  const html = renderToStaticMarkup(React.createElement(GlobalCalendarView, {
    projects, tags, onTagsChanged: async () => {}, onChanged: () => {},
  }));
  expect(html).toContain("日历");
  expect(html).toContain("calendar-filters");
  expect(html).toContain("calendar-shell");
  expect(html).toContain("日历");
});
