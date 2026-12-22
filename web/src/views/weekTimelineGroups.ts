import type { Project, Task } from "../types";

export function buildWeekStatusPatch(task: Task) {
  return { status: task.status === "done" ? "todo" as const : "done" as const };
}

export function getWeekActionErrorMessage(action: "status" | "date") {
  return action === "status" ? "完成状态更新失败，请重试。" : "日期更新失败，请重试。";
}

export function buildWeekDatePatch(task: Task, targetDate: string) {
  if (task.schedule_type !== "all_day" || !task.start_date || task.end_date !== task.start_date || targetDate === task.start_date) return null;
  return { schedule_type: "all_day" as const, start_date: targetDate, end_date: targetDate, due_date: targetDate, start_time: null, end_time: null };
}

export interface WeekTimelineGroup {
  key: string;
  label: string;
  kind: "list" | "project" | "unassigned";
  containerId: number | null;
  tasks: Task[];
}

export function buildWeekTimelineGroups(tasks: Task[], containers: Project[]): WeekTimelineGroup[] {
  const groups: WeekTimelineGroup[] = containers.map((container) => ({
    key: `container-${container.id}`,
    label: container.name,
    kind: container.kind,
    containerId: container.id,
    tasks: tasks.filter((task) => task.project_id === container.id && task.start_date != null),
  })).filter((group) => group.tasks.length > 0);
  const unassigned = tasks.filter((task) => task.project_id == null && task.start_date != null);
  if (unassigned.length) groups.push({ key: "unassigned", label: "未归属", kind: "unassigned", containerId: null, tasks: unassigned });
  const knownIds = new Set(containers.map((container) => container.id));
  const unknownIds = [...new Set(tasks.filter((task) => task.project_id != null && task.start_date != null && !knownIds.has(task.project_id)).map((task) => task.project_id!))];
  for (const id of unknownIds) {
    groups.push({ key: `missing-${id}`, label: `容器 #${id}`, kind: "project", containerId: id, tasks: tasks.filter((task) => task.project_id === id && task.start_date != null) });
  }
  return groups;
}
