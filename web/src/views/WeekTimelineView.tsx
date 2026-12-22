import { useEffect, useRef, useState } from "react";
import { getTimelineDates, getTimelineRange } from "../../../shared/continuousTimelineRange";
import { api } from "../api";
import type { Project, Tag, Task } from "../types";
import { TaskDetailPanel } from "../components/TaskDetailPanel";
import { buildWeekDatePatch, buildWeekStatusPatch, buildWeekTimelineGroups, getWeekActionErrorMessage } from "./weekTimelineGroups";

const DAY_WIDTH = 88;

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function getMonths(dates: string[]) {
  const months: { key: string; label: string; days: number }[] = [];
  for (const date of dates) {
    const key = date.slice(0, 7);
    const current = months[months.length - 1];
    if (current?.key === key) current.days += 1;
    else months.push({ key, label: `${Number(date.slice(5, 7))}月`, days: 1 });
  }
  return months;
}

export function WeekTimelineView({ tags, onTagsChanged, onChanged }: {
  tags: Tag[];
  onTagsChanged: () => void | Promise<void>;
  onChanged: () => void;
}) {
  const today = localToday();
  const timelineRange = getTimelineRange(today);
  const dates = getTimelineDates(timelineRange);
  const months = getMonths(dates);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [containers, setContainers] = useState<Project[]>([]);
  const [containersError, setContainersError] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(today.slice(0, 7));
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [operationError, setOperationError] = useState<"status" | "date" | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const initialScrollDone = useRef(false);

  const loadContainers = () => {
    setContainersError(false);
    api.get<Project[]>("/api/projects").then(setContainers).catch(() => setContainersError(true));
  };
  useEffect(loadContainers, []);

  const load = () => {
    setLoading(true);
    setError(false);
    api.get<Task[]>(`/api/tasks?range_start=${timelineRange.start}&range_end=${timelineRange.end}`)
      .then(setTasks)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };
  const refreshTasks = () => { load(); onChanged(); };
  useEffect(load, [timelineRange.start, timelineRange.end]);

  const scrollToToday = () => {
    const board = boardRef.current;
    const index = dates.indexOf(today);
    if (!board || index < 0) return;
    const dateViewportWidth = board.clientWidth - 200;
    const left = Math.max(0, index * DAY_WIDTH - dateViewportWidth * 0.38);
    board.scrollTo({ left, behavior: "smooth" });
    setVisibleMonth(today.slice(0, 7));
  };

  useEffect(() => {
    if (!loading && !error && !initialScrollDone.current) {
      initialScrollDone.current = true;
      scrollToToday();
    }
  }, [loading, error]);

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
    <section className="week-timeline-page">
      <div className="week-timeline-nav">
        <span className="week-timeline-period">{Number(visibleMonth.slice(5, 7))}月</span>
        <button className="btn week-timeline-today" onClick={scrollToToday}>今天</button>
      </div>
      {containersError && <div className="week-timeline-warning">清单／项目暂时无法加载，部分任务按容器编号显示。<button className="btn" onClick={loadContainers}>重试</button></div>}
      {operationError && <div className="week-timeline-warning" role="alert" aria-live="polite">{getWeekActionErrorMessage(operationError)}</div>}
      {error ? (
        <div className="week-timeline-empty" role="alert" aria-live="polite"><span>加载失败 <button className="btn" onClick={load}>重试</button></span></div>
      ) : loading ? (
        <div className="week-timeline-empty">加载中…</div>
      ) : tasks.every((task) => task.start_date == null) ? (
        <div className="week-timeline-empty">这段时间暂无已排期任务</div>
      ) : (
        <div className="week-timeline-board" ref={boardRef} onScroll={(event) => {
          const index = Math.min(dates.length - 1, Math.max(0, Math.floor(event.currentTarget.scrollLeft / DAY_WIDTH)));
          setVisibleMonth(dates[index].slice(0, 7));
        }}>
          <div className="week-timeline-head">
            <div className="week-timeline-group-label week-timeline-head-label" />
            <div className="week-timeline-header-track">
              <div className="week-timeline-months">
                {months.map((month) => <div className="week-timeline-month" key={month.key} style={{ width: month.days * DAY_WIDTH }}>{month.label}</div>)}
              </div>
              <div className="week-timeline-dates" style={{ gridTemplateColumns: `repeat(${dates.length}, ${DAY_WIDTH}px)` }}>
                {dates.map((date) => {
                  const dateObj = new Date(`${date}T12:00:00`);
                  return <div className={"week-timeline-date" + (date === today ? " is-today" : "")} key={date}>
                    <span>{["周日", "周一", "周二", "周三", "周四", "周五", "周六"][dateObj.getDay()]}</span>
                    <strong>{date.slice(8)}</strong>
                  </div>;
                })}
              </div>
            </div>
          </div>
          <div className="week-timeline-body">
            {groups.map((group) => <div className="week-timeline-row" key={group.key}>
              <button className="week-timeline-group-label" aria-expanded={!collapsed[group.key]} onClick={() => setCollapsed((value) => ({ ...value, [group.key]: !value[group.key] }))}>
                <span>{collapsed[group.key] ? "›" : "⌄"}</span> {group.label} <small>{group.kind === "list" ? "清单" : group.kind === "project" ? "项目" : ""}
                </small>
              </button>
              {!collapsed[group.key] && <div className="week-timeline-dates" style={{ gridTemplateColumns: `repeat(${dates.length}, ${DAY_WIDTH}px)` }}>
                {dates.map((date) => <div className={"week-timeline-date" + (date === today ? " is-today" : "")} key={date} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
                  event.preventDefault();
                  const task = tasks.find((candidate) => candidate.id === Number(event.dataTransfer.getData("text/plain")));
                  if (task) moveTask(task, date);
                }}>
                  {group.tasks.filter((task) => task.start_date === date).map((task) => <div className={"week-timeline-task" + (task.priority === "high" ? " high" : "") + (task.status === "done" ? " done" : "")} key={task.id} title={task.title} draggable={task.schedule_type === "all_day" && task.start_date === task.end_date} onDragStart={(event) => event.dataTransfer.setData("text/plain", String(task.id))}>
                    <button className="week-timeline-check" aria-label={task.status === "done" ? "标记未完成" : "标记完成"} onClick={() => toggleTask(task)}>{task.status === "done" ? "✓" : ""}</button>
                    <button className="week-timeline-task-title" onClick={() => setSelectedId(task.id)}>{task.title}</button>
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
