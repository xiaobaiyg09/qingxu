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

export interface ScheduleSyncState {
  displayed: Task;
  pending: Task | null;
  lastObservedFingerprint: string;
}

export function createScheduleSync(task: Task): ScheduleSyncState {
  return { displayed: task, pending: null, lastObservedFingerprint: scheduleFingerprint(task) };
}

export function observeScheduleProps(state: ScheduleSyncState, task: Task, pickerOpen: boolean): ScheduleSyncState {
  const fingerprint = scheduleFingerprint(task);
  if (fingerprint === state.lastObservedFingerprint) return state;
  return pickerOpen
    ? { ...state, pending: task, lastObservedFingerprint: fingerprint }
    : { displayed: task, pending: null, lastObservedFingerprint: fingerprint };
}

export function saveScheduleLocally(state: ScheduleSyncState, task: Task): ScheduleSyncState {
  return { ...state, displayed: task, pending: null };
}

export function closeSchedulePicker(state: ScheduleSyncState): ScheduleSyncState {
  return state.pending
    ? { ...state, displayed: state.pending, pending: null }
    : state;
}
