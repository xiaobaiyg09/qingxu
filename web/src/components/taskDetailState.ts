import type { Task } from "../types";

export function detailStateFromTask(task: Task) {
  return {
    title: task.title,
    projectId: task.project_id,
    priority: task.priority,
    notes: task.notes ?? "",
    savedSchedule: task,
  };
}

export function scheduleFingerprint(task: Task): string {
  return [
    task.id, task.schedule_type, task.start_date ?? "", task.end_date ?? "",
    task.start_time ?? "", task.end_time ?? "", task.due_date ?? "",
  ].join("|");
}
