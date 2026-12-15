import type { Task } from "./types";

function scheduleDate(task: Task): string | null {
  return task.start_date ?? task.due_date;
}

function hasTime(task: Task): boolean {
  return task.schedule_type === "timed" && !!task.start_time && !!scheduleDate(task);
}

function compareStable(a: Task, b: Task): number {
  const orderA = a.sort_order;
  const orderB = b.sort_order;
  if (orderA != null || orderB != null) {
    if (orderA == null) return 1;
    if (orderB == null) return -1;
    if (orderA !== orderB) return orderA - orderB;
  }
  const created = a.created_at.localeCompare(b.created_at);
  return created || a.id - b.id;
}

export function sortTasksBySchedule(tasks: Task[], direction: "asc" | "desc" = "asc"): Task[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...tasks].sort((a, b) => {
    const dateA = scheduleDate(a);
    const dateB = scheduleDate(b);
    if (dateA == null || dateB == null) {
      if (dateA == null && dateB != null) return 1;
      if (dateA != null && dateB == null) return -1;
      return compareStable(a, b);
    }

    const dateOrder = dateA.localeCompare(dateB);
    if (dateOrder) return dateOrder * sign;

    const timedA = hasTime(a);
    const timedB = hasTime(b);
    if (timedA !== timedB) return timedA ? -1 : 1;
    if (timedA && timedB) {
      const timeOrder = a.start_time!.localeCompare(b.start_time!);
      if (timeOrder) return timeOrder * sign;
    }
    return compareStable(a, b);
  });
}
