import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { projectDetailTheme, projectTheme } from "../projectTheme";
import { api } from "../api";
import type { Project, Task, Tag, ProgressLog, Stakeholder, CommunicationLog } from "../types";
import { Icon } from "../icons/Icon";
import { TaskRow } from "../components/TaskRow";
import { TaskGtdFilter, type TaskGtdFilterValue } from "../components/TaskGtdFilter";
import { TaskDetailPanel } from "../components/TaskDetailPanel";
import { KanbanBoard } from "../components/KanbanBoard";
import { ProjectCalendarView } from "../components/calendar/ProjectCalendarView";
import { useLayout } from "../components/LayoutContext";
import { ProjectOverview } from "../components/ProjectOverview";
import { renderMarkdown } from "../lib/markdown";
import { StakeholderPanel } from "../components/StakeholderPanel";
import type { CalendarAnchor } from "../calendar/popoverPosition";

const STATUS_LABEL: Record<string, string> = {
  active: "活跃", paused: "暂停", someday: "Someday", completed: "已完成", archived: "归档",
};

// feat-005：项目详情三标签——项目概览 / 待办 / 进展记录
type InfoTab = "overview" | "todo" | "progress";

const INFO_TABS: { key: InfoTab; label: string; icon: string }[] = [
  { key: "overview", label: "项目概览", icon: "all-list" },
  { key: "todo", label: "待办", icon: "normal-list" },
  { key: "progress", label: "进展记录", icon: "timeline" },
];

export function ProjectDetailView({
  tags,
  onTagsChanged,
  onChanged,
}: {
  tags: Tag[];
  onTagsChanged: () => void | Promise<void>;
  onChanged?: () => void;
}) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [progress, setProgress] = useState(0);
  const [stuck, setStuck] = useState(false);
  const [view, setView] = useState<"list" | "kanban" | "calendar">("list");
  const [gtdStateFilter, setGtdStateFilter] = useState<TaskGtdFilterValue>("all");
  const [showCompleted, setShowCompleted] = useState(false);
  const [draggingTaskId, setDraggingTaskId] = useState<number | null>(null);
  const [taskOrderError, setTaskOrderError] = useState("");
  const [calendarRefresh, setCalendarRefresh] = useState(0);
  const [detailAnchor, setDetailAnchor] = useState<CalendarAnchor | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [quickAdd, setQuickAdd] = useState("");
  const [subtaskMap, setSubtaskMap] = useState<Record<number, { done: number; total: number }>>({});
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const statusButtonRef = useRef<HTMLButtonElement>(null);
  // 项目信息区：标签页（feat-005：概览默认）
  const [infoTab, setInfoTab] = useState<InfoTab>("overview");
  // 项目管理数据提到父级，便于在标签上显示计数
  const [stakeholders, setStakeholders] = useState<Stakeholder[]>([]);
  const [progressLogs, setProgressLogs] = useState<ProgressLog[]>([]);
  const { sidebarCollapsed, toggleSidebar, setProjectTheme } = useLayout();
  useEffect(() => {
    if (!id) return;
    let active = true;
    let seenDate = new Date().toDateString();
    const refresh = async () => {
      try {
        const latest = await api.get<Task[]>(`/api/tasks?project_id=${id}`);
        if (active) setTasks(latest);
      } catch { /* 保留当前看板；下一次聚焦或跨天时重试。 */ }
    };
    const timer = window.setInterval(() => {
      const date = new Date().toDateString();
      if (date !== seenDate) { seenDate = date; void refresh(); }
    }, 1000);
    window.addEventListener("focus", refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [id]);
  const [nextActionSaving, setNextActionSaving] = useState(false);
  const [nextActionError, setNextActionError] = useState("");
  const [projectError, setProjectError] = useState(false);
  const [switchingProject, setSwitchingProject] = useState(false);
  const loadSequence = useRef(0);
  useEffect(() => { setProjectTheme(project); return () => setProjectTheme(null); }, [project, setProjectTheme]);

  const load = async () => {
    if (!id) return;
    const sequence = ++loadSequence.current;
    setProjectError(false);
    setSwitchingProject(true);
    try {
      const [loaded, loadedTasks] = await Promise.all([
        api.get<Project>(`/api/projects/${id}`),
        api.get<Task[]>(`/api/tasks?project_id=${id}`),
      ]);
      if (sequence !== loadSequence.current) return;
      if (loaded.kind === "list") { navigate(`/list/${loaded.id}`, { replace: true }); return; }
      setProject(loaded);
      setTasks(loadedTasks);
      setProgress(0);
      setStuck(false);
      setStakeholders([]);
      setProgressLogs([]);
      setSubtaskMap({});
      loadedTasks.forEach((t) => loadSubtaskProgress(t.id));
      setSwitchingProject(false);
      void Promise.allSettled([
        api.get<{ percent: number }>(`/api/projects/${id}/progress`).then((value) => { if (sequence === loadSequence.current) setProgress(value.percent); }),
        api.get<{ stuck: boolean }>(`/api/projects/${id}/stuck`).then((value) => { if (sequence === loadSequence.current) setStuck(value.stuck); }),
        api.get<Project[]>("/api/projects").then((value) => { if (sequence === loadSequence.current) setProjects(value); }),
        api.get<Stakeholder[]>(`/api/projects/${id}/stakeholders`).then((value) => { if (sequence === loadSequence.current) setStakeholders(value); }),
        api.get<ProgressLog[]>(`/api/projects/${id}/progress-logs`).then((value) => { if (sequence === loadSequence.current) setProgressLogs(value); }),
      ]);
    } catch {
      if (sequence === loadSequence.current) setProjectError(true);
    } finally {
      if (sequence === loadSequence.current) setSwitchingProject(false);
    }
  };

  const loadSubtaskProgress = (taskId: number) => {
    api.get<{ done: number; total: number }>(`/api/tasks/${taskId}/progress`)
      .then((r) => setSubtaskMap((m) => ({ ...m, [taskId]: r })))
      .catch(() => {});
  };

  useEffect(() => { setExpandedId(null); setDetailAnchor(null); setShowStatusMenu(false); load(); }, [id]);

  useEffect(() => {
    if (!showStatusMenu) return;
    const closeOutside = (event: PointerEvent) => {
      if (!statusMenuRef.current?.contains(event.target as Node)) setShowStatusMenu(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setShowStatusMenu(false);
      statusButtonRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape, true);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape, true);
    };
  }, [showStatusMenu]);

  const notify = () => onChanged?.();
  const visibleTasks = (gtdStateFilter === "all" ? tasks : tasks.filter(task => task.gtd_state === gtdStateFilter)).filter(task => showCompleted || task.status !== "done");
  const reorderTasks = async (targetId: number) => {
    if (draggingTaskId == null || draggingTaskId === targetId) return;
    const from = visibleTasks.findIndex(task => task.id === draggingTaskId);
    const to = visibleTasks.findIndex(task => task.id === targetId);
    if (from < 0 || to < 0) return;
    const reordered = [...visibleTasks]; const [moved] = reordered.splice(from, 1); reordered.splice(to, 0, moved);
    try {
      await Promise.all(reordered.map((task, index) => api.patch(`/api/tasks/${task.id}`, { sort_order: index })));
      setTaskOrderError(""); load(); notify();
    } catch { setTaskOrderError("排序保存失败，请重试。"); load(); }
    finally { setDraggingTaskId(null); }
  };
  const selectedTask = visibleTasks.find((task) => task.id === expandedId) ?? null;

  const toggleTask = async (task: Task) => {
    const newStatus = task.status === "done" ? "todo" : "done";
    await api.patch(`/api/tasks/${task.id}`, { status: newStatus });
    load();
    notify();
  };

  const setNextAction = async (task: Task) => {
    if (!id || nextActionSaving) return;
    setNextActionSaving(true); setNextActionError("");
    try {
      await api.patch(`/api/projects/${id}`, { next_action_task_id: task.id });
      load(); notify();
    } catch { setNextActionError("标记失败，请重试。任务需未完成且未逾期。"); }
    finally { setNextActionSaving(false); }
  };

  const quickAddTask = async () => {
    if (!id || !quickAdd.trim()) return;
    await api.post("/api/tasks", { title: quickAdd.trim(), project_id: Number(id), gtd_state: "action" });
    setQuickAdd("");
    load();
    notify();
  };



  const changeStatus = async (status: string) => {
    if (!id) return;
    await api.patch(`/api/projects/${id}`, { status });
    setShowStatusMenu(false);
    load();
    notify();
  };

  if (!project) {
    return <div className="project-load-state" role="status">{projectError ? <><h2>项目加载失败</h2><button className="btn" onClick={load}>重试</button></> : "加载中…"}</div>;
  }

  return (
    <div className={`project-detail${infoTab === "todo" && view === "calendar" ? " calendar-focused" : ""}`} style={projectDetailTheme(project.color) as CSSProperties}>
      {switchingProject && <div className="project-switching-indicator" role="status">正在切换项目…</div>}
      {projectError && <div className="project-switch-error" role="alert">项目切换失败，仍显示上一个项目。<button className="btn" onClick={load}>重试</button></div>}
      {/* 顶部工具栏（滴答 tl-bar） */}
      <div className="topbar">
        <button
          className="collapse-btn"
          title={sidebarCollapsed ? "展开侧栏" : "收起侧栏"}
          onClick={toggleSidebar}
        >
          <Icon name={sidebarCollapsed ? "sidebar-expand" : "sidebar-collapse"} />
        </button>
        <div className="page-title project-crumb" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span>项目</span>
          <span className="project-crumb-separator">›</span>
          <span>{project.name}</span>
          <span className="project-crumb-separator">›</span>
          <span>{view === "list" ? "列表" : view === "kanban" ? "看板" : "日历"}</span>
        </div>
        <div className="topbar-actions">
          <button
            className={`action-icon${project.pinned === 1 ? " on" : ""}`}
            title={project.pinned === 1 ? "取消关注标记" : "标记关注（显示在侧栏）"}
            onClick={() => {
              api.patch(`/api/projects/${project.id}`, { pinned: project.pinned === 1 ? 0 : 1 })
                .then(() => { load(); notify(); });
            }}
          >
            <Icon name="think-star" />
          </button>
          <button className="action-icon" title="更多"><Icon name="more-titlebar" /></button>
        </div>
      </div>

      <div className="project-identity">
        <div className="project-identity-icon" style={{ color: projectTheme(project.color)["--space-text"], background: projectTheme(project.color)["--space-color"] }}>
          <Icon name={project.icon || "folder"} />
        </div>
        <div className="project-identity-copy">
          <div className="project-identity-title">
            <h1>{project.name}</h1>
            <div className="project-status-control" ref={statusMenuRef}>
              <button
                ref={statusButtonRef}
                type="button"
                className="project-status"
                aria-haspopup="menu"
                aria-expanded={showStatusMenu}
                onClick={() => setShowStatusMenu((value) => !value)}
              >
                {STATUS_LABEL[project.status]} <span className="meta-arrow" aria-hidden="true">▾</span>
              </button>
              {showStatusMenu && (
                <div className="project-status-menu" role="menu" aria-label="项目状态">
                  {Object.entries(STATUS_LABEL).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="menuitemradio"
                      aria-checked={project.status === key}
                      onClick={() => void changeStatus(key)}
                    >
                      <span>{label}</span>
                      <span className="project-status-check" aria-hidden="true">{project.status === key ? "✓" : ""}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span className="meta-text">进度 {progress}%</span>
            {stuck && (
              <span className="stuck-badge">
                <Icon name="warning" /> 卡住
              </span>
            )}
          </div>
          {project.goal && <div className="project-summary-preview"><p dangerouslySetInnerHTML={{ __html: renderMarkdown(project.goal) }} /><div className="project-summary-popover" role="tooltip" dangerouslySetInnerHTML={{ __html: renderMarkdown(project.goal) }} /></div>}
        </div>
      </div>

      {/* 项目信息区：项目概览 / 待办 / 进展记录 —— 标签页切换 */}
      <div className="project-info">
        <div className="project-info-head">
          <div className="project-info-tabs" role="tablist">
            {INFO_TABS.map((t) => {
              const count =
                t.key === "progress" ? progressLogs.length
                : t.key === "todo" ? tasks.filter((task) => task.status !== "done").length
                : 0;
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={infoTab === t.key}
                  className={`info-tab${infoTab === t.key ? " active" : ""}`}
                  onClick={() => setInfoTab(t.key)}
                >
                  <Icon name={t.icon} />
                  <span>{t.label}</span>
                  {count > 0 && <span className="info-tab-count">{count}</span>}
                </button>
              );
            })}
          </div>
        </div>

        {infoTab === "overview" && (
          <div className="project-info-body">
            <ProjectOverview
              nextAction={tasks.find((task) => task.id === project.next_action_task_id && task.status !== "done" && !task.overdue)}
              onGoToTodo={() => setInfoTab("todo")}
              project={project}
              stakeholders={stakeholders}
              onChanged={() => { load(); notify(); }}
            />
          </div>
        )}

        {infoTab === "progress" && (
          <div className="project-info-body">
            <ProgressPanel
              projectId={Number(id)}
              logs={progressLogs}
              onChanged={() => { load(); notify(); }}
            />
          </div>
        )}

        {infoTab === "todo" && (
          <div className="project-info-body project-info-body-todo">
            <div className="view-tabs">
              {(["list", "kanban", "calendar"] as const).map((v) => (
                <button key={v} className={`filter-tab${view === v ? " active" : ""}`} onClick={() => setView(v)}>
                  {v === "list" ? "列表" : v === "kanban" ? "看板" : "日历"}
                </button>
              ))}
              <div className="project-task-view-controls">
                <TaskGtdFilter value={gtdStateFilter} onChange={setGtdStateFilter} label="按任务去向筛选" showLabel={false} />
                <label className="project-show-completed"><input type="checkbox" checked={showCompleted} onChange={event => setShowCompleted(event.target.checked)} />显示已完成</label>
              </div>
            </div>

            <div className="project-task-workspace">
              <div className={view === "calendar" ? "view-body calendar-body" : "view-body"}>
          {view === "list" && (
            <div className="task-scroll">
            <div className="quick-add-bar">
              <span className="add-icon"><Icon name="add-kanban-task" /></span>
              <input
                value={quickAdd}
                onChange={(e) => setQuickAdd(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") quickAddTask(); }}
                placeholder={`添加任务至"${project.name}"`}
              />
            </div>
            {nextActionError && <p className="project-form-error" role="alert">{nextActionError}</p>}
            {taskOrderError && <p className="project-form-error" role="alert">{taskOrderError}</p>}
            <div className="task-list">
              {tasks.length === 0 ? (
                <div className="empty-state"><p>暂无任务，添加一个开始</p></div>
              ) : visibleTasks.length === 0 ? (
                <div className="empty-state"><p>没有符合条件的任务</p></div>
              ) : (
                visibleTasks.map((t) => (
                  <div key={t.id} className={expandedId === t.id ? "task-row-selected" : ""} draggable onDragStart={() => setDraggingTaskId(t.id)} onDragOver={event => event.preventDefault()} onDrop={() => void reorderTasks(t.id)} onDragEnd={() => setDraggingTaskId(null)}>
                    <TaskRow
                      task={t}
                      subtaskInfo={subtaskMap[t.id]}
                      onSetNextAction={() => void setNextAction(t)}
                      isNextAction={project.next_action_task_id === t.id}
                      nextActionSaving={nextActionSaving}
                      onToggle={() => toggleTask(t)}
                      onGtdStateChange={async (state) => {
                        await api.patch(`/api/tasks/${t.id}`, { gtd_state: state });
                        load();
                        notify();
                        window.dispatchEvent(new Event("gtd-projects-changed"));
                      }}
                      onOpen={() => setExpandedId(t.id)}
                      onDelete={async () => { try { await api.delete(`/api/tasks/${t.id}`); if (expandedId === t.id) setExpandedId(null); load(); notify(); } catch { setNextActionError("删除失败，请重试。"); } }}
                    />
                  </div>
                ))
              )}
            </div>
          </div>
          )}
          {view === "kanban" && (
            <div className="task-scroll">
              <KanbanBoard
                tasks={visibleTasks}
                onOpen={setExpandedId}
                onMove={(taskId, status) => api.patch(`/api/tasks/${taskId}`, { status }).then(() => { load(); notify(); })}
              />
            </div>
          )}
          {view === "calendar" && id && (
            <ProjectCalendarView
              projectId={Number(id)}
              projects={projects}
              gtdStateFilter={gtdStateFilter}
              onOpenTask={setExpandedId}
              onChanged={() => { load(); notify(); }}
              refreshToken={calendarRefresh}
              onOpenAnchor={setDetailAnchor}
              onStartDraft={() => { setExpandedId(null); setDetailAnchor(null); }}
            />
          )}
              </div>
              {selectedTask && (
                <TaskDetailPanel
                  key={selectedTask.id}
                  task={selectedTask}
                  projects={projects}
                  tags={tags}
                  onTagsChanged={onTagsChanged}
                  onChanged={() => { load(); loadSubtaskProgress(selectedTask.id); setCalendarRefresh((v) => v + 1); notify(); }}
                  onClose={() => { setExpandedId(null); setDetailAnchor(null); }}
                  docked
                  floating={view === "calendar"}
                  floatingAnchor={view === "calendar" ? detailAnchor : null}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


function ProgressPanel({
  projectId,
  logs,
  onChanged,
}: {
  projectId: number;
  logs: ProgressLog[];
  onChanged: () => void;
}) {
  const [content, setContent] = useState("");

  const addLog = async () => {
    if (!content.trim()) return;
    await api.post(`/api/projects/${projectId}/progress-logs`, { content: content.trim() });
    setContent("");
    onChanged();
  };

  return (
    <div className="info-panel">
      <div className="info-panel-head">
        <span className="info-panel-hint">按时间倒序</span>
      </div>
      <div className="progress-add">
        <input
          className="detail-input"
          placeholder="这个项目最近做了什么…"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") addLog(); }}
        />
        <button className="btn btn-primary" onClick={addLog}>录入</button>
      </div>
      {logs.length === 0 ? (
        <p className="muted">暂无进展记录</p>
      ) : (
        logs.map((l) => (
          <div key={l.id} className="timeline-item">
            <div className="date">{l.created_at.replace("T", " ").slice(0, 19)}</div>
            <p>{l.content}{l.auto_generated === 1 && <span className="progress-auto-badge">自动</span>}</p>
          </div>
        ))
      )}
    </div>
  );
}

