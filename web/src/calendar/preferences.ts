import type { CalendarViewName } from "./calendarConfig";

export const calendarPreferenceKey = "ai-task-manager.calendar-preferences";
export interface CalendarPreferences {
  view: CalendarViewName;
  projectIds: Array<number | "inbox"> | null;
  hideCompleted: boolean;
  expandedTimeRange: boolean;
}

const defaults: CalendarPreferences = { view: "timeGridWeek", projectIds: null, hideCompleted: false, expandedTimeRange: false };
const validViews = new Set<CalendarViewName>(["timeGridDay", "timeGridWeek", "dayGridMonth"]);

export function loadCalendarPreferences(storage: Pick<Storage, "getItem">): CalendarPreferences {
  const raw = storage.getItem(calendarPreferenceKey);
  if (!raw) return { ...defaults };
  try {
    const value = JSON.parse(raw) as Partial<CalendarPreferences>;
    if (!validViews.has(value.view as CalendarViewName)) return { ...defaults };
    return {
      view: value.view as CalendarViewName,
      projectIds: Array.isArray(value.projectIds) ? value.projectIds : null,
      hideCompleted: value.hideCompleted === true,
      expandedTimeRange: value.expandedTimeRange === true,
    };
  } catch {
    return { ...defaults };
  }
}

export function saveCalendarPreferences(storage: Pick<Storage, "setItem">, value: CalendarPreferences): void {
  storage.setItem(calendarPreferenceKey, JSON.stringify(value));
}

export function buildCalendarRangeUrl(start: string, end: string, projectIds: Array<number | "inbox"> | null, hideCompleted: boolean): string {
  const params = new URLSearchParams({ range_start: start, range_end: end });
  if (projectIds) params.set("project_ids", projectIds.length ? projectIds.join(",") : "none");
  if (hideCompleted) params.set("hide_completed", "true");
  return `/api/tasks?${params.toString()}`;
}
