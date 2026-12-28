import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { extendTimelineRange, getTimelineDates, getTimelineRange, shiftTimelineDate, type TimelineRange } from "../../../shared/continuousTimelineRange";
import { GTD_LABELS } from "../gtdLabels";
import { api } from "../api";
import type { Project, Tag, Task, TaskPriority, GtdState } from "../types";
import type { ScheduleDraft } from "../calendar/scheduleRules";
import { TaskDetailPanel } from "../components/TaskDetailPanel";
import { CalendarDraftPanel } from "../components/calendar/CalendarDraftPanel";
import { buildTimelineMovePatch, buildWeekStatusPatch, buildWeekTimelineGroups, getWeekActionErrorMessage } from "./weekTimelineGroups";

const DAY_WIDTH = 156;
const GROUP_ORDER_KEY = "weekTimeline.groupOrder";

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function isSortableTask(task: Task) {
  return task.schedule_type === "all_day" && task.start_date != null && task.end_date === task.start_date;
}

function compareTimelineTasks(a: Task, b: Task) {
  const sortableA = isSortableTask(a);
  const sortableB = isSortableTask(b);
  if (sortableA !== sortableB) return sortableA ? -1 : 1;
  if (sortableA && sortableB) {
    return (a.sort_order ?? Number.MAX_SAFE_INTEGER) - (b.sort_order ?? Number.MAX_SAFE_INTEGER)
      || a.created_at.localeCompare(b.created_at)
      || a.id - b.id;
  }
  return a.created_at.localeCompare(b.created_at) || a.id - b.id;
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

export function WeekTimelineView({ allTasks = false, gtdStateFilter = "all", tags, onTagsChanged, onChanged, weekStart, focusDate, navigationSequence, onReturnToThisWeek }: {
  allTasks?: boolean;
  gtdStateFilter?: GtdState | "all";
  tags: Tag[];
  onTagsChanged: () => void | Promise<void>;
  onChanged: () => void;
  weekStart?: string;
  focusDate?: string;
  navigationSequence?: number;
  onReturnToThisWeek?: () => void;
}) {
  const today = localToday();
  const [timelineRange, setTimelineRange] = useState<TimelineRange>(() => getTimelineRange(weekStart ?? today));
  const rangeRef = useRef(timelineRange);
  const dates = getTimelineDates(timelineRange);
  const months = getMonths(dates);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [containers, setContainers] = useState<Project[]>([]);
  const [containersError, setContainersError] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(today.slice(0, 7));
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [collectionNotice, setCollectionNotice] = useState(false);
  const [draft, setDraft] = useState<{ date: string; containerId: number | null; anchor: { top: number; left: number; width: number; height: number } } | null>(null);
  const [detailPosition, setDetailPosition] = useState<{ left: number; top: number } | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [dropTarget, setDropTarget] = useState<{ type: "group" | "task"; key: string; side: "before" | "after" } | null>(null);
  const [operationError, setOperationError] = useState<"status" | "date" | "sort" | "load" | null>(null);
  const [groupOrder, setGroupOrder] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(GROUP_ORDER_KEY) ?? "[]") as string[]; } catch { return []; }
  });
  const [edgeLoading, setEdgeLoading] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const detailDialogRef = useRef<HTMLDivElement>(null);
  const initialScrollDone = useRef(false);
  const loadingEdge = useRef(false);
  const pendingPrepend = useRef(0);
  const generation = useRef(0);
  const requestSequence = useRef(0);
  const pendingFocus = useRef(focusDate ?? weekStart ?? today);

  const loadContainers = () => {
    setContainersError(false);
    api.get<Project[]>("/api/projects").then(setContainers).catch(() => setContainersError(true));
  };
  useEffect(loadContainers, []);

  const load = () => {
    const token = generation.current;
    const request = ++requestSequence.current;
    setLoading(true);
    setError(false);
    const range = rangeRef.current;
    api.get<Task[]>(`/api/tasks?range_start=${range.start}&range_end=${range.end}` + (allTasks ? "&scope=all" : ""))
      .then(list => { if (token === generation.current && request === requestSequence.current) setTasks(list); })
      .catch(() => { if (token === generation.current && request === requestSequence.current) setError(true); })
      .finally(() => { if (token === generation.current && request === requestSequence.current) setLoading(false); });
  };
  const refreshTasks = () => { load(); onChanged(); };
  useEffect(() => {
    generation.current++;
    loadingEdge.current = false; setEdgeLoading(false); pendingPrepend.current = 0;
    initialScrollDone.current = false; pendingFocus.current = focusDate ?? weekStart ?? today;
    setSelectedId(null); setDraft(null); setOperationError(null);
    const current = rangeRef.current;
    const start = weekStart ?? today;
    if (start < current.start || shiftTimelineDate(start, 6) > current.end) {
      const next = getTimelineRange(start); rangeRef.current = next; setTimelineRange(next); setTasks([]);
    }
    load();
    return () => { generation.current++; };
  }, [weekStart, navigationSequence, allTasks]);

  useEffect(() => {
    rangeRef.current = timelineRange;
  }, [timelineRange]);

  useEffect(() => {
    if (!pendingPrepend.current || !boardRef.current) return;
    boardRef.current.scrollLeft += pendingPrepend.current * DAY_WIDTH;
    pendingPrepend.current = 0;
  }, [timelineRange]);

  const extendAtEdge = async (side: "before" | "after") => {
    if (loadingEdge.current) return;
    loadingEdge.current = true;
    setEdgeLoading(true);
    const token = generation.current;
    const current = rangeRef.current;
    const next = extendTimelineRange(current, side);
    const addedRange = side === "before"
      ? { start: next.start, end: shiftTimelineDate(current.start, -1) }
      : { start: shiftTimelineDate(current.end, 1), end: next.end };
    const addedDates = 31;
    try {
      const addedTasks = await api.get<Task[]>(`/api/tasks?range_start=${addedRange.start}&range_end=${addedRange.end}` + (allTasks ? "&scope=all" : ""));
      if (token !== generation.current) return;
      setTasks((previous) => [...new Map([...previous, ...addedTasks].map((task) => [task.id, task])).values()]);
      if (side === "before") pendingPrepend.current = addedDates;
      setOperationError(null);
      rangeRef.current = next;
      setTimelineRange(next);
    } catch {
      if (token === generation.current) setOperationError("load");
    } finally {
      if (token === generation.current) { loadingEdge.current = false; setEdgeLoading(false); }
    }
  };

  const scrollToDate = (date: string) => {
    const token = generation.current;
    const board = boardRef.current;
    const index = dates.indexOf(date);
    if (!board || index < 0) return;
    const dateViewportWidth = board.clientWidth - 200;
    const left = Math.max(0, index * DAY_WIDTH - dateViewportWidth * 0.38);
    board.scrollTo({ left, behavior: "auto" });
    requestAnimationFrame(() => {
      if (token !== generation.current || boardRef.current !== board) return;
      if (board.scrollLeft !== left) board.scrollLeft = left;
      setVisibleMonth(date.slice(0, 7));
    });
  };

  useEffect(() => {
    if (!loading && !error && !initialScrollDone.current) {
      initialScrollDone.current = true;
      scrollToDate(pendingFocus.current);
    }
  }, [loading, error]);

  const visibleTasks = gtdStateFilter === "all" ? tasks : tasks.filter(task => task.gtd_state === gtdStateFilter);
  const groups = buildWeekTimelineGroups(visibleTasks, containers).sort((a, b) => {
    const aIndex = groupOrder.indexOf(a.key);
    const bIndex = groupOrder.indexOf(b.key);
    if (aIndex < 0 && bIndex < 0) return 0;
    if (aIndex < 0) return 1;
    if (bIndex < 0) return -1;
    return aIndex - bIndex;
  });
  const selectedTask = visibleTasks.find((task) => task.id === selectedId) ?? null;
  const createTask = async (input: { title: string; projectId: number | null; gtdState: GtdState; notes: string | null; priority: TaskPriority; schedule: ScheduleDraft }) => {
    try {
      const created = await api.post<Task>("/api/tasks", {
        gtd_state: input.gtdState,
        title: input.title,
        project_id: input.projectId,
        notes: input.notes,
        priority: input.priority,
        ...input.schedule,
      });
      if (input.gtdState === "inbox") setCollectionNotice(true);
      else setTasks((previous) => [...previous.filter((task) => task.id !== created.id), created]);
      setDraft(null);
      onChanged();
      return true;
    } catch {
      return false;
    }
  };

  useLayoutEffect(() => {
    if (!draft) return;
    const placeholder = boardRef.current?.querySelector<HTMLElement>(".week-timeline-task-draft");
    if (!placeholder) return;
    const rect = placeholder.getBoundingClientRect();
    setDraft((current) => {
      if (!current || current.date !== draft.date || current.containerId !== draft.containerId) return current;
      if (current.anchor.top === rect.top && current.anchor.left === rect.left && current.anchor.width === rect.width && current.anchor.height === rect.height) return current;
      return { ...current, anchor: { top: rect.top, left: rect.left, width: rect.width, height: rect.height } };
    });
  }, [draft?.date, draft?.containerId, draft?.anchor.top, draft?.anchor.left, draft?.anchor.width, draft?.anchor.height]);

  useLayoutEffect(() => {
    if (selectedId == null || !selectedTask) {
      setDetailPosition(null);
      return;
    }
    const board = boardRef.current;
    const dialog = detailDialogRef.current;
    if (!board || !dialog) return;

    const updatePosition = () => {
      const card = board.querySelector<HTMLElement>(`[data-task-id="${selectedId}"]`);
      if (!card) return;
      const anchor = card.getBoundingClientRect();
      const viewport = board.getBoundingClientRect();
      if (anchor.right <= viewport.left + 200 || anchor.left >= viewport.right || anchor.bottom <= viewport.top || anchor.top >= viewport.bottom) {
        setDetailPosition(null);
        return;
      }
      const width = dialog.offsetWidth;
      const height = dialog.offsetHeight;
      const gap = 12;
      const margin = 12;
      let left = anchor.right + gap;
      if (left + width > window.innerWidth - margin) left = anchor.left - width - gap;
      left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
      const top = Math.max(margin, Math.min(anchor.top, window.innerHeight - height - margin));
      setDetailPosition((current) => current?.left === left && current.top === top ? current : { left, top });
    };

    updatePosition();
    const observer = new ResizeObserver(updatePosition);
    observer.observe(dialog);
    board.addEventListener("scroll", updatePosition);
    window.addEventListener("resize", updatePosition);
    return () => {
      observer.disconnect();
      board.removeEventListener("scroll", updatePosition);
      window.removeEventListener("resize", updatePosition);
    };
  }, [selectedId, selectedTask, collapsed]);

  useEffect(() => {
    if (!selectedTask) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && detailDialogRef.current?.contains(target)) return;
      if (target?.closest("[data-task-id]")) return;
      setSelectedId(null);
    };
    window.addEventListener("pointerdown", closeOutside);
    return () => window.removeEventListener("pointerdown", closeOutside);
  }, [selectedId, selectedTask]);
  const toggleTask = async (task: Task) => {
    setOperationError(null);
    try {
      await api.patch(`/api/tasks/${task.id}`, buildWeekStatusPatch(task));
      refreshTasks();
    } catch {
      setOperationError("status");
    }
  };
  const moveTask = async (task: Task, targetProjectId: number | null, targetDate: string) => {
    const patch = buildTimelineMovePatch(task, targetProjectId, targetDate);
    if (!patch) return;
    setOperationError(null);
    try {
      const updated = await api.patch<Task>(`/api/tasks/${task.id}`, patch);
      setTasks((previous) => previous.map((candidate) => candidate.id === updated.id ? updated : candidate));
      onChanged();
    } catch {
      setOperationError("date");
    }
  };

  const reorderDayTasks = async (groupTasks: Task[], task: Task, targetId: number, afterTarget: boolean) => {
    const ordered = groupTasks.filter((candidate) => candidate.start_date === task.start_date && isSortableTask(candidate)).sort(compareTimelineTasks);
    const from = ordered.findIndex((candidate) => candidate.id === task.id);
    if (from < 0 || ordered.every((candidate) => candidate.id !== targetId) || task.id === targetId) return;
    const [moved] = ordered.splice(from, 1);
    const targetIndex = ordered.findIndex((candidate) => candidate.id === targetId);
    ordered.splice(targetIndex + (afterTarget ? 1 : 0), 0, moved);
    setOperationError(null);
    try {
      for (let index = 0; index < ordered.length; index += 1) {
        await api.patch(`/api/tasks/${ordered[index].id}`, { sort_order: index + 1 });
      }
      const orderById = new Map(ordered.map((candidate, index) => [candidate.id, index + 1]));
      setTasks((previous) => previous.map((candidate) => orderById.has(candidate.id) ? { ...candidate, sort_order: orderById.get(candidate.id)! } : candidate));
      onChanged();
    } catch {
      setOperationError("sort");
      load();
    }
  };

  const saveGroupOrder = (sourceKey: string, targetKey: string, afterTarget: boolean) => {
    if (sourceKey === targetKey) return;
    const current = groups.map((group) => group.key);
    const ordered = current.filter((key) => key !== sourceKey);
    const targetIndex = ordered.indexOf(targetKey);
    ordered.splice(targetIndex < 0 ? ordered.length : targetIndex + (afterTarget ? 1 : 0), 0, sourceKey);
    setGroupOrder(ordered);
    localStorage.setItem(GROUP_ORDER_KEY, JSON.stringify(ordered));
  };

  return (
    <section className="week-timeline-page">
      <div className="week-timeline-nav">
        <span className="week-timeline-period">{Number(visibleMonth.slice(5, 7))}月</span>
        {!onReturnToThisWeek && <button className="btn week-timeline-today" onClick={() => scrollToDate(today)}>今天</button>}
      </div>
      {containersError && <div className="week-timeline-warning">清单／项目暂时无法加载，部分任务按容器编号显示。<button className="btn" onClick={loadContainers}>重试</button></div>}
      {collectionNotice && <p className="collection-notice" role="status">已加入收集箱，整理后出现在所有任务及日期视图。</p>}
      {operationError && <div className="week-timeline-warning" role="alert" aria-live="polite">{getWeekActionErrorMessage(operationError)}</div>}
      {error ? (
        <div className="week-timeline-empty" role="alert" aria-live="polite"><span>加载失败 <button className="btn" onClick={load}>重试</button></span></div>
      ) : loading ? (
        <div className="week-timeline-empty">加载中…</div>
      ) : (
        <div className="week-timeline-board" ref={boardRef} onScroll={(event) => {
          const index = Math.min(dates.length - 1, Math.max(0, Math.floor(event.currentTarget.scrollLeft / DAY_WIDTH)));
          setVisibleMonth(dates[index].slice(0, 7));
          const board = event.currentTarget;
          if (!loadingEdge.current && board.scrollLeft < DAY_WIDTH * 6) void extendAtEdge("before");
          else if (!loadingEdge.current && board.scrollWidth - board.clientWidth - board.scrollLeft < DAY_WIDTH * 6) void extendAtEdge("after");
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
            {groups.length === 0 && <div className="week-timeline-empty-row"><div className="week-timeline-group-label" /><div>{gtdStateFilter === "all" ? "这段时间暂无已排期任务；可以继续横向浏览其他日期。" : "没有符合筛选条件的已排期任务。"}</div></div>}
            {groups.map((group) => <div className={"week-timeline-row" + (collapsed[group.key] ? " is-collapsed" : "") + (dropTarget?.type === "group" && dropTarget.key === group.key ? ` drop-${dropTarget.side}` : "")} key={group.key} onDragOver={(event) => {
              if (!event.dataTransfer.types.includes("application/x-week-group")) return;
              event.preventDefault();
              const rect = event.currentTarget.getBoundingClientRect();
              setDropTarget({ type: "group", key: group.key, side: event.clientY >= rect.top + rect.height / 2 ? "after" : "before" });
            }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null); }} onDrop={(event) => {
              if (!event.dataTransfer.types.includes("application/x-week-group")) return;
              event.preventDefault();
              event.stopPropagation();
              const sourceKey = event.dataTransfer.getData("application/x-week-group");
              const rect = event.currentTarget.getBoundingClientRect();
              if (sourceKey) saveGroupOrder(sourceKey, group.key, event.clientY >= rect.top + rect.height / 2);
              setDropTarget(null);
            }}>
              <div className="week-timeline-group-label">
                <button className="week-timeline-group-sort" draggable aria-label={`拖动排序：${group.label}`} onDragStart={(event) => event.dataTransfer.setData("application/x-week-group", group.key)} onDragEnd={() => setDropTarget(null)} title="拖动调整分组顺序">⠿</button>
                <button className="week-timeline-group-toggle" onClick={() => setCollapsed((value) => ({ ...value, [group.key]: !value[group.key] }))} aria-expanded={!collapsed[group.key]}>
                  <span>{collapsed[group.key] ? "›" : "⌄"}</span> {group.label}
                </button>
                <small>{group.kind === "list" ? "清单" : group.kind === "project" ? "项目" : ""}</small>
              </div>
              <div className="week-timeline-dates" style={{ gridTemplateColumns: `repeat(${dates.length}, ${DAY_WIDTH}px)` }}>
                {dates.map((date) => <div className={"week-timeline-date" + (date === today ? " is-today" : "")} key={date} title="点击日期区域创建任务" onClick={(event) => {
                  if (event.target !== event.currentTarget) return;
                  const rect = event.currentTarget.getBoundingClientRect();
                  setSelectedId(null);
                  setDraft({ date, containerId: group.containerId, anchor: { top: rect.top, left: rect.left, width: rect.width, height: rect.height } });
                }} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
                  event.preventDefault();
                  const task = tasks.find((candidate) => candidate.id === Number(event.dataTransfer.getData("text/plain")));
                  if (task) void moveTask(task, group.containerId, date);
                }}>
                  {!collapsed[group.key] && group.tasks.filter((task) => task.start_date === date).sort(compareTimelineTasks).map((task) => {
                    const taskKey = `${group.key}-${task.id}`;
                    return <div data-task-id={task.id} className={"week-timeline-task" + (task.priority === "high" ? " high" : "") + (task.status === "done" ? " done" : "") + (dropTarget?.type === "task" && dropTarget.key === taskKey ? ` drop-${dropTarget.side}` : "")} key={task.id} title={task.title} draggable={task.start_date != null} onDragStart={(event) => event.dataTransfer.setData("text/plain", String(task.id))} onDragEnd={() => setDropTarget(null)} onDragOver={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    const rect = event.currentTarget.getBoundingClientRect();
                    if (event.dataTransfer.types.includes("application/x-week-group")) {
                      setDropTarget({ type: "group", key: group.key, side: event.clientY >= rect.top + rect.height / 2 ? "after" : "before" });
                      return;
                    }
                    setDropTarget({ type: "task", key: taskKey, side: event.clientY >= rect.top + rect.height / 2 ? "after" : "before" });
                  }} onDrop={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    if (event.dataTransfer.types.includes("application/x-week-group")) {
                      const sourceKey = event.dataTransfer.getData("application/x-week-group");
                      const rect = event.currentTarget.getBoundingClientRect();
                      if (sourceKey) saveGroupOrder(sourceKey, group.key, event.clientY >= rect.top + rect.height / 2);
                      setDropTarget(null);
                      return;
                    }
                    const dragged = tasks.find((candidate) => candidate.id === Number(event.dataTransfer.getData("text/plain")));
                    if (!dragged) { setDropTarget(null); return; }
                    const rect = event.currentTarget.getBoundingClientRect();
                    const afterTarget = event.clientY >= rect.top + rect.height / 2;
                    if (isSortableTask(dragged) && dragged.start_date === date && isSortableTask(task) && dragged.project_id === group.containerId) void reorderDayTasks(group.tasks, dragged, task.id, afterTarget);
                    else void moveTask(dragged, group.containerId, date);
                    setDropTarget(null);
                  }}>
                    <button className="week-timeline-check" aria-label={task.status === "done" ? "标记未完成" : "标记完成"} onClick={() => toggleTask(task)}>{task.status === "done" ? "✓" : ""}</button>
                    <button className="week-timeline-task-title" onClick={() => { setDraft(null); setSelectedId(task.id); }}>{task.title}{task.gtd_state && <span className={"timeline-gtd-label is-" + task.gtd_state}>{GTD_LABELS[task.gtd_state]}</span>}</button>
                  </div>;
                  })}
                  {!collapsed[group.key] && draft?.date === date && draft.containerId === group.containerId && <div className="week-timeline-task week-timeline-task-draft" aria-hidden="true"><span className="week-timeline-task-draft-check" /><span>新任务</span></div>}
                </div>)}
              </div>
            </div>)}
          </div>
          {edgeLoading && <div className="week-timeline-edge-loading" role="status" aria-live="polite">正在展开日期…</div>}
        </div>
      )}
      {selectedTask && <div className="week-timeline-detail-backdrop" role="presentation">
        <div ref={detailDialogRef} className="week-timeline-detail-dialog" role="dialog" aria-modal="false" aria-label="任务详情" style={detailPosition ? { left: detailPosition.left, top: detailPosition.top, visibility: "visible" } : { visibility: "hidden" }}>
          <TaskDetailPanel key={selectedTask.id} task={selectedTask} projects={containers} tags={tags} onTagsChanged={onTagsChanged} onChanged={refreshTasks} onClose={() => setSelectedId(null)} />
        </div>
      </div>}
      {draft && <div className="week-timeline-create-layer">
        <CalendarDraftPanel
          key={`${draft.containerId ?? "inbox"}-${draft.date}`}
          initialSchedule={{ schedule_type: "all_day", start_date: draft.date, end_date: draft.date, start_time: null, end_time: null, due_date: draft.date }}
          projects={containers}
          lockedProjectId={draft.containerId ?? undefined}
          anchor={draft.anchor}
          onCreate={createTask}
          onClose={() => setDraft(null)}
        />
      </div>}
    </section>
  );
}
