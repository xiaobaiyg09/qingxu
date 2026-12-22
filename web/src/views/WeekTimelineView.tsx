import { getWeekRange, shiftWeekRange } from "../../../shared/weekRange";
import { useEffect, useState } from "react";
import { api } from "../api";
import type { Task } from "../types";
import type { Project, Tag } from "../types";
import { TaskDetailPanel } from "../components/TaskDetailPanel";
import { buildWeekDatePatch, buildWeekStatusPatch, buildWeekTimelineGroups, getWeekActionErrorMessage } from "./weekTimelineGroups";

export function WeekTimelineView({ weekOffset, onWeekOffsetChange, tags, onTagsChanged, onChanged }: {
  weekOffset: number;
  onWeekOffsetChange: (offset: number) => void;
  tags: Tag[];
  onTagsChanged: () => void | Promise<void>;
  onChanged: () => void;
}) {
  const now = new Date();
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  const selectedWeek = shiftWeekRange(getWeekRange(getWeekRange(today).start), weekOffset);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [containers, setContainers] = useState<Project[]>([]);
  const [containersError, setContainersError] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [operationError, setOperationError] = useState<"status" | "date" | null>(null);

  const loadContainers = () => {
    setContainersError(false);
    api.get<Project[]>("/api/projects").then(setContainers).catch(() => setContainersError(true));
  };
  useEffect(loadContainers, []);

  const load = () => {
    setLoading(true);
    setError(false);
    api.get<Task[]>(`/api/tasks?range_start=${selectedWeek.start}&range_end=${selectedWeek.end}`)
      .then(setTasks)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };
  const refreshTasks = () => { load(); onChanged(); };

  useEffect(load, [selectedWeek.start, selectedWeek.end]);

  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${selectedWeek.start}T12:00:00`);
    date.setDate(date.getDate() + index);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });
  const groups = buildWeekTimelineGroups(tasks, containers);
  const selectedTask = tasks.find((task) => task.id === selectedId) ?? null;
  const toggleTask = async (task: Task) => {
    setOperationError(null);
    try {
      await api.patch(`/api/tasks/${task.id}`, buildWeekStatusPatch(task));
      refreshTasks();
    } catch {
      setOperationError("status");
    }
  };
  const moveTask = async (task: Task, targetDate: string) => {
    const patch = buildWeekDatePatch(task, targetDate);
    if (!patch) return;
    setOperationError(null);
    try {
      await api.patch(`/api/tasks/${task.id}`, patch);
      refreshTasks();
    } catch {
      setOperationError("date");
    }
  };

  return (
    <section className="week-timeline-placeholder">
      <div className="week-timeline-nav">
        <button className="btn" aria-label="前一周" onClick={() => onWeekOffsetChange(weekOffset - 1)}>‹</button>
        <span>{selectedWeek.start} — {selectedWeek.end}</span>
        <button className="btn" aria-label="后一周" onClick={() => onWeekOffsetChange(weekOffset + 1)}>›</button>
        <button className="btn" onClick={() => onWeekOffsetChange(0)}>今天</button>
      </div>
      {containersError && <div className="week-timeline-warning">清单／项目暂时无法加载，部分任务按容器编号显示。<button className="btn" onClick={loadContainers}>重试</button></div>}
      {operationError && <div className="week-timeline-warning" role="alert" aria-live="polite">{getWeekActionErrorMessage(operationError)}</div>}
      {error ? (
        <div className="week-timeline-empty" role="alert" aria-live="polite"><span>加载失败 <button className="btn" onClick={load}>重试</button></span></div>
      ) : loading ? (
        <div className="week-timeline-empty">加载中…</div>
      ) : tasks.every((task) => task.start_date == null) ? (
        <div className="week-timeline-empty">本周暂无已排期任务</div>
      ) : (
        <div className="week-timeline-board">
          <div className="week-timeline-head">
            <div className="week-timeline-group-label">清单／项目</div>
            <div className="week-timeline-dates">{weekDays.map((day) => <div className="week-timeline-date" key={day}>{["周日", "周一", "周二", "周三", "周四", "周五", "周六"][new Date(`${day}T12:00:00`).getDay()]} {day.slice(5)}</div>)}</div>
          </div>
          <div className="week-timeline-body">
            {groups.map((group) => <div className="week-timeline-row" key={group.key}>
              <button className="week-timeline-group-label" aria-expanded={!collapsed[group.key]} onClick={() => setCollapsed((value) => ({ ...value, [group.key]: !value[group.key] }))}>
                <span>{collapsed[group.key] ? "›" : "⌄"}</span> {group.label} <small>{group.kind === "list" ? "清单" : group.kind === "project" ? "项目" : ""}
                </small>
              </button>
              {!collapsed[group.key] && <div className="week-timeline-dates">
                {weekDays.map((day) => <div className="week-timeline-date" key={day} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
                  event.preventDefault();
                  const task = tasks.find((candidate) => candidate.id === Number(event.dataTransfer.getData("text/plain")));
                  if (task) moveTask(task, day);
                }}>
                  {group.tasks.filter((task) => task.start_date === day).map((task) => <div className={"week-timeline-task" + (task.status === "done" ? " done" : "")} key={task.id} draggable={task.schedule_type === "all_day" && task.start_date === task.end_date} onDragStart={(event) => event.dataTransfer.setData("text/plain", String(task.id))}>
                    <button className="week-timeline-check" aria-label={task.status === "done" ? "标记未完成" : "标记完成"} onClick={() => toggleTask(task)}>{task.status === "done" ? "✓" : ""}</button>
                    <button className="week-timeline-task-title" onClick={() => setSelectedId(task.id)}>
                      {task.title}
                      {task.schedule_type === "timed" && task.start_time && <small>{task.start_time}{task.end_time ? `–${task.end_time}` : ""}</small>}
                      {task.schedule_type === "all_day" && task.end_date && task.end_date !== task.start_date && <small>至 {task.end_date.slice(5)}</small>}
                    </button>
                  </div>)}
                </div>)}
              </div>}
            </div>)}
          </div>
        </div>
      )}
      {selectedTask && <TaskDetailPanel key={selectedTask.id} task={selectedTask} projects={containers} tags={tags} onTagsChanged={onTagsChanged} onChanged={refreshTasks} onClose={() => setSelectedId(null)} docked />}
    </section>
  );
}
