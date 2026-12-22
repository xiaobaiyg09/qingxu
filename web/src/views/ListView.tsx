import { useEffect, useState } from "react";
import { api } from "../api";
import type { Task, Project, Tag } from "../types";
import { Icon } from "../icons/Icon";
import { TaskRow } from "../components/TaskRow";
import { TaskDetailPanel } from "../components/TaskDetailPanel";
import { EmptyState } from "../components/EmptyState";
import { useLayout } from "../components/LayoutContext";
import { sortTasksBySchedule } from "../taskSort";
import { getWeekRange, shiftWeekRange } from "../../../shared/weekRange";

const PRIORITY_CYCLE = ["none", "low", "medium", "high"] as const;

// 滴答清单列表页：顶部工具栏 + 快速添加栏 + 任务列表（分组暂用单组）
export function ListView({
  title,
  filter,
  tagId,
  tags,
  onTagsChanged,
  onChanged,
  projectId,
  container,
}: {
  title: string;
  filter: string;
  tagId?: number;
  tags: Tag[];
  onTagsChanged: () => void | Promise<void>;
  onChanged?: () => void;
  /** feat-006 S-04：清单页归属容器 id——快速添加默认归属本清单（PRD R3） */
  projectId?: number;
  /** feat-006 S-04：清单容器对象（标题图标与副标题） */
  container?: Project;
}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [quickAdd, setQuickAdd] = useState("");
  const [timeSortDirection, setTimeSortDirection] = useState<"asc" | "desc">("asc");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [subtaskMap, setSubtaskMap] = useState<Record<number, { done: number; total: number }>>({});
  const [weekView, setWeekView] = useState<"list" | "timeline">(() => {
    if (filter !== "week" || typeof window === "undefined") return "list";
    return window.localStorage.getItem("feat007-week-view") === "timeline" ? "timeline" : "list";
  });
  const [weekOffset, setWeekOffset] = useState(0);
  const { sidebarCollapsed, toggleSidebar } = useLayout();

  const projectNameMap = new Map(projects.map((p) => [p.id, p.name]));
  const now = new Date();
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  const weekStart = getWeekRange(today).start;
  const selectedWeek = shiftWeekRange(getWeekRange(weekStart), weekOffset);

  useEffect(() => {
    if (filter === "week") window.localStorage.setItem("feat007-week-view", weekView);
  }, [filter, weekView]);

  const load = () => {
    setLoading(true);
    setError(false);
    const url = tagId ? `/api/tasks?tag_id=${tagId}` : projectId != null ? `/api/tasks?project_id=${projectId}` : filter ? `/api/tasks?filter=${filter}` : "/api/tasks";
    api
      .get<Task[]>(url)
      .then((list) => {
        setTasks(list);
        list.forEach((t) => loadSubtaskProgress(t.id));
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  const loadSubtaskProgress = (taskId: number) => {
    api.get<{ done: number; total: number }>(`/api/tasks/${taskId}/progress`)
      .then((r) => setSubtaskMap((m) => ({ ...m, [taskId]: r })))
      .catch(() => {});
  };

  useEffect(() => {
    load();
    api.get<Project[]>("/api/projects").then(setProjects).catch(() => {});
  }, [filter, tagId, projectId]);

  const notify = () => {
    onChanged?.();
  };

  const quickAddTask = async () => {
    if (!quickAdd.trim()) return;
    // feat-006 S-04：清单页快速添加默认归属本清单（PRD R3）
    const task = await api.post<Task>("/api/tasks", { title: quickAdd.trim(), ...(projectId != null ? { project_id: projectId } : {}) });
    if (tagId) await api.put(`/api/tasks/${task.id}/tags`, { tag_ids: [tagId] });
    setQuickAdd("");
    load();
    notify();
  };

  const toggleTask = async (task: Task) => {
    const newStatus = task.status === "done" ? "todo" : "done";
    await api.patch(`/api/tasks/${task.id}`, { status: newStatus });
    load();
    notify();
  };

  const cyclePriority = async (task: Task) => {
    const idx = PRIORITY_CYCLE.indexOf(task.priority as any);
    const next = PRIORITY_CYCLE[(idx + 1) % PRIORITY_CYCLE.length];
    await api.patch(`/api/tasks/${task.id}`, { priority: next });
    load();
  };

  const selectedTask = tasks.find((t) => t.id === selectedId) ?? null;
  const displayTasks = filter === "all" && tagId == null ? sortTasksBySchedule(tasks, timeSortDirection) : tasks;

  return (
    <>
      {/* 顶部工具栏（滴答结构） */}
      <div className="topbar">
        <button
          className="collapse-btn"
          title={sidebarCollapsed ? "展开侧栏" : "收起侧栏"}
          onClick={toggleSidebar}
        >
          <Icon name={sidebarCollapsed ? "sidebar-expand" : "sidebar-collapse"} />
        </button>
        <div className="page-title breadcrumb-title"><span>{projectId != null ? "清单" : "任务"}</span><span className="breadcrumb-separator">›</span><span>{title}</span></div>
        <div className="topbar-actions">
          {filter === "week" && (
            <div className="week-view-switch" role="group" aria-label="本周视图">
              <button className={weekView === "list" ? "active" : ""} aria-pressed={weekView === "list"} onClick={() => setWeekView("list")}>列表</button>
              <button className={weekView === "timeline" ? "active" : ""} aria-pressed={weekView === "timeline"} onClick={() => setWeekView("timeline")}>时间线</button>
            </div>
          )}
          {filter === "all" && tagId == null && (
            <button
              className={"action-icon" + (timeSortDirection === "desc" ? " sort-desc" : "")}
              title={"按时间" + (timeSortDirection === "asc" ? "升序" : "降序") + "排列，点击切换"}
              aria-label={"按时间" + (timeSortDirection === "asc" ? "升序" : "降序") + "排列，点击切换"}
              aria-pressed={timeSortDirection === "desc"}
              onClick={() => setTimeSortDirection((value) => value === "asc" ? "desc" : "asc")}
            >
              <Icon name="sort" />
            </button>
          )}
        </div>
      </div>

      {filter === "week" && weekView === "timeline" ? (
        <section className="week-timeline-placeholder">
          <div className="week-timeline-nav">
            <button className="btn" aria-label="前一周" onClick={() => setWeekOffset((value) => value - 1)}>‹</button>
            <span>{selectedWeek.start} — {selectedWeek.end}</span>
            <button className="btn" aria-label="后一周" onClick={() => setWeekOffset((value) => value + 1)}>›</button>
            <button className="btn" onClick={() => setWeekOffset(0)}>今天</button>
          </div>
          <div className="week-timeline-empty">时间线网格</div>
        </section>
      ) : (

      <div className="list-detail-wrap">
        <div className="task-scroll">
          <div className="list-page-heading">
            <div className="list-page-icon"><Icon name={container ? (container.icon || "folder") : tagId ? "tag" : "all-list"} /></div>
            <div>
              <h1>{title}</h1>
              <p>{projectId != null ? "无终点的事务清单 · 勾选完成不留痕" : tagId ? "按标签筛选的任务" : filter === "all" ? "所有未完成任务" : filter === "today" ? "今天安排的任务" : filter === "week" ? "本周安排的任务" : "未归属项目的任务"}</p>
            </div>
          </div>
          {/* 快速添加栏 */}
          <div className="quick-add-bar" data-project-id={projectId ?? undefined}>
            <span className="add-icon">
              <Icon name="add-kanban-task" />
            </span>
            <input
              value={quickAdd}
              onChange={(e) => setQuickAdd(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") quickAddTask();
              }}
              placeholder={`添加任务至"${title}"`}
            />
          </div>

          {loading ? (
            <div className="empty-state">加载中…</div>
          ) : error ? (
            <div className="error-state">
              <p>加载失败</p>
              <button className="btn" onClick={load}>重试</button>
            </div>
          ) : tasks.length === 0 ? (
            <EmptyState title={`${title}没有任务`} />
          ) : (
            <div className="task-list">
              <GroupedTasks
                tasks={displayTasks}
                projectNameMap={projectNameMap}
                subtaskMap={subtaskMap}
                selectedId={selectedId}
                onToggle={toggleTask}
                onOpen={setSelectedId}
              />
            </div>
          )}
        </div>

        {/* 右侧常驻详情面板（滴答：36% 宽） */}
        {selectedTask && (
          <TaskDetailPanel
            key={selectedTask.id}
            task={selectedTask}
            projects={projects}
            tags={tags}
            onTagsChanged={onTagsChanged}
            onChanged={() => { load(); notify(); }}
            onClose={() => setSelectedId(null)}
            docked
          />
        )}
      </div>
      )}
    </>
  );
}

// 任务分组显示（滴答 section-header：三角折叠 + 组名 + 计数）
function GroupedTasks({
  tasks,
  projectNameMap,
  subtaskMap,
  selectedId,
  onToggle,
  onOpen,
}: {
  tasks: Task[];
  projectNameMap: Map<number, string>;
  subtaskMap: Record<number, { done: number; total: number }>;
  selectedId: number | null;
  onToggle: (t: Task) => void;
  onOpen: (id: number) => void;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  // 分组：null 项目 → 收集箱；其余按项目分组
  const groups = new Map<string, Task[]>();
  for (const t of tasks) {
    const key = t.project_id == null ? "__inbox__" : `p${t.project_id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(t);
  }

  return (
    <>
      {Array.from(groups.entries()).map(([key, groupTasks]) => {
        const isInbox = key === "__inbox__";
        const groupName = isInbox ? "收集箱" : projectNameMap.get(Number(key.slice(1))) ?? "未命名清单";
        const isCollapsed = collapsed[key] ?? false;
        return (
          <div key={key}>
            <div
              className="task-group-header"
              onClick={() => setCollapsed((c) => ({ ...c, [key]: !isCollapsed }))}
            >
              <span className={`group-chevron${isCollapsed ? " collapsed" : ""}`}>
                <Icon name="thin-triangle-down" />
              </span>
              {groupName}
              <span className="group-count">{groupTasks.length}</span>
            </div>
            {!isCollapsed && groupTasks.map((t) => (
              <div key={t.id} className={selectedId === t.id ? "task-row-selected" : ""}>
                <TaskRow
                  task={t}
                  projectName={t.project_id ? projectNameMap.get(t.project_id) : undefined}
                  subtaskInfo={subtaskMap[t.id]}
                  onToggle={() => onToggle(t)}
                  onOpen={() => onOpen(t.id)}
                />
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}
