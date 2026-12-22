import type { TaskPriority } from "./types";

export const TASK_PRIORITY_CYCLE: readonly TaskPriority[] = ["none", "low", "medium", "high"];

export const TASK_PRIORITY_LABEL: Record<TaskPriority, string> = {
  none: "无",
  low: "低",
  medium: "中",
  high: "高",
};

export const TASK_PRIORITY_ICON: Record<TaskPriority, string> = {
  none: "priority-0",
  low: "priority-1",
  medium: "priority-2",
  high: "priority-3",
};

export function nextTaskPriority(priority: TaskPriority): TaskPriority {
  const index = TASK_PRIORITY_CYCLE.indexOf(priority);
  return TASK_PRIORITY_CYCLE[(index + 1) % TASK_PRIORITY_CYCLE.length];
}
