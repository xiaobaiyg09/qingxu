import { describe, expect, it } from "vitest";
import { calendarPreferenceKey, loadCalendarPreferences, saveCalendarPreferences, buildCalendarRangeUrl } from "../web/src/calendar/preferences";

describe("feat-002 S-09 全局日历偏好与查询 URL", () => {
  it("AC-1/2：新浏览器默认周视图，非法偏好回退且不保存任务", () => {
    const storage = new Map<string, string>();
    const fakeStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    };
    expect(loadCalendarPreferences(fakeStorage)).toEqual({
      view: "timeGridWeek", projectIds: null, hideCompleted: false, expandedTimeRange: false,
    });
    fakeStorage.setItem(calendarPreferenceKey, JSON.stringify({ view: "unknown", task: { id: 1 } }));
    expect(loadCalendarPreferences(fakeStorage)).toEqual({
      view: "timeGridWeek", projectIds: null, hideCompleted: false, expandedTimeRange: false,
    });
    saveCalendarPreferences(fakeStorage, { view: "dayGridMonth", projectIds: ["inbox", 3], hideCompleted: true, expandedTimeRange: true });
    expect(JSON.parse(storage.get(calendarPreferenceKey)!)).toEqual({
      view: "dayGridMonth", projectIds: ["inbox", 3], hideCompleted: true, expandedTimeRange: true,
    });
    expect(JSON.stringify(storage)).not.toContain("task");
  });

  it("AC-3/4：项目筛选、完成过滤和范围 URL 可表达零选择", () => {
    expect(buildCalendarRangeUrl("2026-12-14", "2026-12-20", null, false)).toBe("/api/tasks?range_start=2026-12-14&range_end=2026-12-20");
    expect(buildCalendarRangeUrl("2026-12-14", "2026-12-20", ["inbox", 3], true)).toBe("/api/tasks?range_start=2026-12-14&range_end=2026-12-20&project_ids=inbox%2C3&hide_completed=true");
    expect(buildCalendarRangeUrl("2026-12-14", "2026-12-20", [], false)).toContain("project_ids=none");
  });
});
