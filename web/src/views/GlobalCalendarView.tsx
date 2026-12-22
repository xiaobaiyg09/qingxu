import { useCallback, useEffect, useRef, useState } from "react";
import { useLayout } from "../components/LayoutContext";
import { CalendarShell } from "../components/calendar/CalendarShell";
import { CalendarFilters } from "../components/calendar/CalendarFilters";
import { CalendarStatusAnnouncer } from "../components/calendar/CalendarStatusAnnouncer";
import { TaskDetailPanel } from "../components/TaskDetailPanel";
import { CalendarDraftPanel } from "../components/calendar/CalendarDraftPanel";
import { Icon } from "../icons/Icon";
import { api } from "../api";
import { buildCalendarRangeUrl, loadCalendarPreferences, saveCalendarPreferences } from "../calendar/preferences";
import type { CalendarViewName } from "../calendar/calendarConfig";
import type { Project, Tag, Task } from "../types";
import type { ScheduleDraft } from "../calendar/scheduleRules";
import type { TimeSelection } from "../calendar/quickCreate";
import { selectionToSchedule } from "../calendar/quickCreate";
import type { CalendarAnchor } from "../calendar/popoverPosition";

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const getStorage = (): Storage => {
  if (typeof localStorage !== "undefined") return localStorage;
  return {
    getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}, key: () => null, length: 0,
  };
};

function visibleProjects(projects: Project[], ids: Array<number | "inbox"> | null): Project[] {
  return ids == null ? projects : projects.filter((project) => ids.includes(project.id));
}

export function GlobalCalendarView({
  projects, tags, onTagsChanged, onChanged,
}: {
  projects: Project[];
  tags: Tag[];
  onTagsChanged: () => void | Promise<void>;
  onChanged: () => void;
}) {
  const [preferences, setPreferences] = useState(() => loadCalendarPreferences(getStorage()));
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error">("success");
  const [range, setRange] = useState<{ start: string; end: string } | null>(null);
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const [selection, setSelection] = useState<TimeSelection | null>(null);
  const [dateDraft, setDateDraft] = useState<string | null>(null);
  const [dateAnchor, setDateAnchor] = useState<Pick<CalendarAnchor, "top" | "left"> | null>(null);
  const [detailAnchor, setDetailAnchor] = useState<CalendarAnchor | null>(null);
  const requestId = useRef(0);
  const lastCalendarContext = useRef<{ view: CalendarViewName; date: string | null }>({ view: preferences.view, date: null });
  const { sidebarCollapsed, toggleSidebar } = useLayout();

  const load = useCallback(async (options?: { afterSave?: boolean }) => {
    if (!range) return;
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const list = await api.get<Task[]>(buildCalendarRangeUrl(range.start, range.end, preferences.projectIds, preferences.hideCompleted));
      if (id === requestId.current) {
        setTasks(list);
        setMessage(options?.afterSave ? "日历已刷新" : "");
        setMessageTone("success");
      }
    } catch {
      if (id === requestId.current) {
        setError(options?.afterSave ? "详情已保存，日历刷新失败" : "日历加载失败，请重试");
        setMessage(options?.afterSave ? "详情已保存，日历刷新失败" : "日历加载失败，请重试");
        setMessageTone("error");
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [range, preferences.projectIds, preferences.hideCompleted]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { saveCalendarPreferences(getStorage(), preferences); }, [preferences]);
  useEffect(() => {
    const previous = lastCalendarContext.current;
    if (previous.view !== preferences.view || (previous.date && activeDate && previous.date !== activeDate)) {
      setSelection(null);
      setDateDraft(null);
      setDateAnchor(null);
      setSelectedTaskId(null);
      setDetailAnchor(null);
    }
    lastCalendarContext.current = { view: preferences.view, date: activeDate };
  }, [preferences.view, activeDate]);

  const updatePreferences = (next: typeof preferences) => setPreferences(next);

  const saveSchedule = async (taskId: number, patch: ScheduleDraft): Promise<boolean> => {
    try {
      await api.patch(`/api/tasks/${taskId}`, patch);
      await load({ afterSave: true });
      onChanged();
      return true;
    } catch {
      setMessage("排期保存失败，已恢复原位置");
      setMessageTone("error");
      return false;
    }
  };

  const createTask = async (input: { title: string; projectId: number | null; notes?: string | null; schedule: ReturnType<typeof selectionToSchedule> }): Promise<boolean> => {
    try {
      const rawAnchor = selection?.anchor ?? dateAnchor;
      const createAnchor = rawAnchor ? { ...rawAnchor, width: 0, height: 0 } : null;
      const created = await api.post<Task>("/api/tasks", { title: input.title, project_id: input.projectId, notes: input.notes ?? null, ...input.schedule });
      setSelection(null);
      setDateDraft(null);
      setDateAnchor(null);
      await load({ afterSave: true });
      onChanged();
      setDetailAnchor(createAnchor);
      setSelectedTaskId(created.id);
      return true;
    } catch {
      setMessage("任务创建失败，请重试");
      setMessageTone("error");
      return false;
    }
  };
  const visible = tasks.filter((task) => task.project_id == null
    ? preferences.projectIds == null || preferences.projectIds.includes("inbox")
    : visibleProjects(projects, preferences.projectIds).some((project) => project.id === task.project_id));
  const selectedTask = visible.find((task) => task.id === selectedTaskId) ?? null;
  const draftSchedule: ScheduleDraft | null = selection
    ? selectionToSchedule(selection)
    : dateDraft
      ? { schedule_type: "all_day", start_date: dateDraft, end_date: dateDraft, start_time: null, end_time: null, due_date: dateDraft }
      : null;

  useEffect(() => {
    if (selectedTaskId != null && !selectedTask) setSelectedTaskId(null);
  }, [selectedTaskId, selectedTask]);

  return (
    <div className="global-calendar-page">
      <div className="topbar">
        <button className="collapse-btn" title={sidebarCollapsed ? "展开侧栏" : "收起侧栏"} aria-label={sidebarCollapsed ? "展开侧栏" : "收起侧栏"} onClick={toggleSidebar}>
          <Icon name={sidebarCollapsed ? "sidebar-expand" : "sidebar-collapse"} />
        </button>
        <div className="page-title calendar-page-title"><span className="calendar-page-emblem"><Icon name="date-unselected" /></span>日历</div>
        <div className="topbar-actions"><CalendarFilters
          projects={projects} projectIds={preferences.projectIds} hideCompleted={preferences.hideCompleted}
          onProjectIdsChange={(projectIds) => updatePreferences({ ...preferences, projectIds })}
          onHideCompletedChange={(hideCompleted) => updatePreferences({ ...preferences, hideCompleted })}
        /></div>
      </div>
      <div className="calendar-detail-workspace">
        <div className="calendar-main">
          {loading && <div className="calendar-loading">加载中…</div>}
          {error ? (
            <div className="calendar-error" role="alert"><span>{error}</span><button className="btn" onClick={() => void load()}>重试</button></div>
          ) : (
            <>
              <CalendarShell
                tasks={visible} projects={visibleProjects(projects, preferences.projectIds)}
                view={preferences.view} activeDate={activeDate ?? undefined}
                onViewChange={(view: CalendarViewName) => updatePreferences({ ...preferences, view })}
                onOpen={setSelectedTaskId}
                onRangeChange={(start, end) => {
                  setRange((current) => current?.start === start && current?.end === end ? current : { start, end });
                }}
                onActiveDateChange={setActiveDate}
                onScheduleChange={saveSchedule}
                onSelectRange={(next) => { setSelectedTaskId(null); setDetailAnchor(null); setDateDraft(null); setDateAnchor(null); setSelection(next); }}
                onSelectDate={(date, anchor) => { setSelectedTaskId(null); setDetailAnchor(null); setSelection(null); setDateDraft(date); setDateAnchor(anchor ?? null); }}
                onCreateNew={() => { setSelectedTaskId(null); setDetailAnchor(null); setSelection(null); setDateAnchor(null); setDateDraft(activeDate ?? today()); }}
                draftSchedule={draftSchedule}
                onDraftChange={(next) => {
                  if (selection) setSelection({ start: `${next.start_date}T${next.start_time}`, end: `${next.end_date}T${next.end_time}`, anchor: selection.anchor });
                  else if (next.start_date) setDateDraft(next.start_date);
                }}
                onOpenAnchor={setDetailAnchor}
              />
              {!loading && !error && visible.length === 0 && range && (
                <div className="calendar-empty">此时间范围暂无排期</div>
              )}
            </>
          )}
          {message && <CalendarStatusAnnouncer message={message} tone={messageTone} />}
          {selectedTask && (
          <TaskDetailPanel
            key={selectedTask.id} task={selectedTask} projects={projects} tags={tags} onTagsChanged={onTagsChanged}
            onChanged={() => { void load({ afterSave: true }); onChanged(); }}
            onClose={() => { setSelectedTaskId(null); setDetailAnchor(null); }} docked floating
            floatingAnchor={detailAnchor}
          />
          )}
          {draftSchedule && !selectedTask && (
          <CalendarDraftPanel
            initialSchedule={draftSchedule} projects={projects}
            onCreate={createTask}
            anchor={selection?.anchor ?? dateAnchor ?? undefined}
            onClose={() => { setSelection(null); setDateDraft(null); setDateAnchor(null); }}
          />
          )}
        </div>
      </div>
    </div>
  );
}
