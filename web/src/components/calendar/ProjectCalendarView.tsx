import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api";
import type { Project, Task } from "../../types";
import type { CalendarViewName } from "../../calendar/calendarConfig";
import type { ScheduleDraft } from "../../calendar/scheduleRules";
import type { TimeSelection } from "../../calendar/quickCreate";
import { CalendarShell } from "./CalendarShell";
import { CalendarQuickCreate } from "./CalendarQuickCreate";
import { CalendarStatusAnnouncer } from "./CalendarStatusAnnouncer";

// 项目日历：复用全局同一套 CalendarShell 与保存规则，范围锁定当前项目。
export function ProjectCalendarView({
  projectId, projects, onOpenTask, onChanged, refreshToken,
}: {
  projectId: number;
  projects: Project[];
  onOpenTask: (taskId: number) => void;
  onChanged: () => void;
  refreshToken?: number;
}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [view, setView] = useState<CalendarViewName>("timeGridWeek");
  const [expandedTimeRange, setExpandedTimeRange] = useState(false);
  const [range, setRange] = useState<{ start: string; end: string } | null>(null);
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error">("success");
  const [selection, setSelection] = useState<TimeSelection | null>(null);
  const requestId = useRef(0);

  const load = useCallback(async (options?: { afterSave?: boolean }) => {
    if (!range) return;
    const id = ++requestId.current;
    setLoading(true);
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
      if (id === requestId.current) setLoading(false);
    }
  }, [range, projectId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (refreshToken !== undefined) void load(); }, [refreshToken]);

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

  const createTask = async (input: { title: string; projectId: number | null; schedule: ScheduleDraft }): Promise<boolean> => {
    try {
      await api.post("/api/tasks", { title: input.title, project_id: projectId, ...input.schedule });
      setSelection(null);
      await load({ afterSave: true });
      onChanged();
      return true;
    } catch {
      setMessage("任务创建失败，请重试");
      setMessageTone("error");
      return false;
    }
  };

  return (
    <div className="project-calendar">
      {loading && <div className="calendar-loading">加载中…</div>}
      {error ? (
        <div className="calendar-error" role="alert"><span>{error}</span><button className="btn" onClick={() => void load()}>重试</button></div>
      ) : (
        <>
          <CalendarShell
            tasks={tasks} projects={projects}
            view={view} expandedTimeRange={expandedTimeRange} activeDate={activeDate ?? undefined}
            onViewChange={setView}
            onToggleTimeRange={() => setExpandedTimeRange((value) => !value)}
            onOpen={onOpenTask}
            onRangeChange={(start, end) => setRange((current) => current?.start === start && current?.end === end ? current : { start, end })}
            onActiveDateChange={setActiveDate}
            onScheduleChange={saveSchedule}
            onSelectRange={setSelection}
          />
          {!loading && !error && tasks.length === 0 && range && (
            <div className="calendar-empty">此项目在当前范围暂无排期</div>
          )}
        </>
      )}
      {message && <CalendarStatusAnnouncer message={message} tone={messageTone} />}
      {selection && (
        <CalendarQuickCreate
          selection={selection} projects={projects} lockedProjectId={projectId}
          onCreate={createTask}
          onCancel={() => setSelection(null)}
        />
      )}
    </div>
  );
}
