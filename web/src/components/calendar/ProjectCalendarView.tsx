import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api";
import type { Project, Task, TaskPriority, GtdState } from "../../types";
import type { CalendarViewName } from "../../calendar/calendarConfig";
import type { ScheduleDraft } from "../../calendar/scheduleRules";
import type { TimeSelection } from "../../calendar/quickCreate";
import { selectionToSchedule } from "../../calendar/quickCreate";
import type { CalendarAnchor } from "../../calendar/popoverPosition";
import { CalendarShell } from "./CalendarShell";
import { CalendarDraftPanel } from "./CalendarDraftPanel";
import { CalendarStatusAnnouncer } from "./CalendarStatusAnnouncer";

// 项目日历：复用全局同一套 CalendarShell 与保存规则，范围锁定当前项目。
export function ProjectCalendarView({
  projectId, projects, gtdStateFilter = "all", onOpenTask, onChanged, refreshToken, onOpenAnchor, onStartDraft,
}: {
  projectId: number;
  projects: Project[];
  gtdStateFilter?: GtdState | "all";
  onOpenTask: (taskId: number) => void;
  onChanged: () => void;
  refreshToken?: number;
  onOpenAnchor?: (anchor: CalendarAnchor | null) => void;
  onStartDraft?: () => void;
}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [view, setView] = useState<CalendarViewName>("timeGridWeek");
  const [range, setRange] = useState<{ start: string; end: string } | null>(null);
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error">("success");
  const [selection, setSelection] = useState<TimeSelection | null>(null);
  const [dateDraft, setDateDraft] = useState<string | null>(null);
  const [dateAnchor, setDateAnchor] = useState<Pick<CalendarAnchor, "top" | "left"> | null>(null);
  const requestId = useRef(0);
  const lastCalendarContext = useRef<{ view: CalendarViewName; date: string | null }>({ view, date: null });

  const load = useCallback(async (options?: { afterSave?: boolean }) => {
    if (!range) return;
    const id = ++requestId.current;
    if (!options?.afterSave) setLoading(true);
    setError("");
    try {
      const list = await api.get<Task[]>("/api/tasks?range_start=" + range.start + "&range_end=" + range.end + "&project_id=" + projectId);
      if (id !== requestId.current) return;
      setTasks(list);
      setMessage(options?.afterSave ? "日历已刷新" : "");
      setMessageTone("success");
    } catch {
      if (id !== requestId.current) return;
      setError(options?.afterSave ? "详情已保存，日历刷新失败" : "日历加载失败，请重试");
      setMessage(options?.afterSave ? "详情已保存，日历刷新失败" : "日历加载失败，请重试");
      setMessageTone("error");
    } finally {
      if (id === requestId.current && !options?.afterSave) setLoading(false);
    }
  }, [range, projectId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (refreshToken !== undefined) void load(); }, [refreshToken]);
  useEffect(() => {
    const previous = lastCalendarContext.current;
    if (previous.view !== view || (previous.date && activeDate && previous.date !== activeDate)) {
      setSelection(null);
      setDateDraft(null);
      setDateAnchor(null);
    }
    lastCalendarContext.current = { view, date: activeDate };
  }, [view, activeDate]);

  // 切换项目时丢弃上一个项目的未保存草稿，避免旧草稿继续挂在新的日历上。
  useEffect(() => {
    setSelection(null);
    setDateDraft(null);
    setDateAnchor(null);
  }, [projectId]);

  const saveSchedule = async (taskId: number, patch: ScheduleDraft): Promise<boolean> => {
    try {
      await api.patch("/api/tasks/" + taskId, patch);
      await load({ afterSave: true });
      onChanged();
      return true;
    } catch {
      setMessage("排期保存失败，已恢复原位置");
      setMessageTone("error");
      return false;
    }
  };

  const createTask = async (input: { title: string; projectId: number | null; gtdState: GtdState; notes?: string | null; priority?: TaskPriority; schedule: ScheduleDraft }, shouldOpenDetails = () => true): Promise<boolean> => {
    try {
      const created = await api.post<Task>("/api/tasks", { title: input.title, gtd_state: input.gtdState, project_id: projectId, notes: input.notes ?? null, priority: input.priority ?? "none", ...input.schedule });
      await load({ afterSave: true });
      setSelection(null);
      setDateDraft(null);
      onChanged();
      if (shouldOpenDetails()) {
        const rawAnchor = selection?.anchor ?? dateAnchor;
        onOpenAnchor?.(rawAnchor ? { ...rawAnchor, width: 0, height: 0 } : null);
        onOpenTask(created.id);
      }
      return true;
    } catch {
      setMessage("任务创建失败，请重试");
      setMessageTone("error");
      return false;
    }
  };

  const visibleTasks = gtdStateFilter === "all" ? tasks : tasks.filter(task => task.gtd_state === gtdStateFilter);

  return (
    <div className="project-calendar">
      {loading && <div className="calendar-loading">加载中…</div>}
      {error ? (
        <div className="calendar-error" role="alert"><span>{error}</span><button className="btn" onClick={() => void load()}>重试</button></div>
      ) : (
        <>
          <CalendarShell
            tasks={visibleTasks} projects={projects}
            view={view} activeDate={activeDate ?? undefined}
            onViewChange={setView}
            onOpen={onOpenTask}
            onRangeChange={(start, end) => setRange((current) => current?.start === start && current?.end === end ? current : { start, end })}
            onActiveDateChange={setActiveDate}
            onScheduleChange={saveSchedule}
            onTaskDeleted={() => void load({ afterSave: true })}
            onSelectRange={(next) => { onStartDraft?.(); setDateDraft(null); setDateAnchor(null); setSelection(next); }}
            onSelectDate={(date, anchor) => { onStartDraft?.(); setSelection(null); setDateDraft(date); setDateAnchor(anchor ?? null); }}
            draftSchedule={selection
              ? selectionToSchedule(selection)
              : dateDraft
                ? { schedule_type: "all_day", start_date: dateDraft, end_date: dateDraft, start_time: null, end_time: null, due_date: dateDraft }
                : null}
            onDraftChange={(next) => {
              if (selection) setSelection({ start: `${next.start_date}T${next.start_time}`, end: `${next.end_date}T${next.end_time}`, anchor: selection.anchor });
              else if (next.start_date) setDateDraft(next.start_date);
            }}
            onOpenAnchor={onOpenAnchor}
          />
          {!loading && !error && visibleTasks.length === 0 && range && (
            <div className="calendar-empty">{gtdStateFilter === "all" ? "此项目在当前范围暂无排期" : "没有符合筛选条件的排期"}</div>
          )}
        </>
      )}
      {message && <CalendarStatusAnnouncer message={message} tone={messageTone} />}
      {(selection || dateDraft) && (
        <CalendarDraftPanel
          saveOnTitleBlur
          initialSchedule={selection
            ? selectionToSchedule(selection)
            : { schedule_type: "all_day", start_date: dateDraft!, end_date: dateDraft!, start_time: null, end_time: null, due_date: dateDraft! }}
          projects={projects} lockedProjectId={projectId}
          onCreate={createTask}
          anchor={selection?.anchor ?? dateAnchor ?? undefined}
          onClose={() => { setSelection(null); setDateDraft(null); setDateAnchor(null); }}
        />
      )}
    </div>
  );
}
