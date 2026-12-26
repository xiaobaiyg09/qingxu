import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { WeeklyWorkspace, type WeekContext } from "../components/WeeklyPlanPanel";
import { GtdProcessPanel } from "../components/GtdProcessPanel";
import { api } from "../api";
import type { Task, Project, Tag } from "../types";
import { Icon } from "../icons/Icon";
import { TaskRow } from "../components/TaskRow";
import { TaskDetailPanel } from "../components/TaskDetailPanel";
import { EmptyState } from "../components/EmptyState";
import { useLayout } from "../components/LayoutContext";
import { sortTasksBySchedule } from "../taskSort";
import { WeekTimelineView } from "./WeekTimelineView";

const MODULE_DESCRIPTIONS: Record<string, string> = {
  inbox: "先记下想到的事情，再逐条整理：创建项目、开始行动、等待、留作参考，或以后再考虑。",
  action: "已经决定要做的具体事情，有无日期都放在这里。可切换今天、本周或日历查看安排。",
  waiting: "正在等别人回复或某个条件就绪的事情。记下等待对象和跟进日期，方便之后跟进。",
  reference: "不需要采取行动、但以后可能用到的信息，保存在这里，随时查阅。",
  someday: "现在还不承诺去做的想法，先留在这里。决定开始时，再转为行动或项目。",
};

const PRIORITY_CYCLE = ["none", "low", "medium", "high"] as const;

// 滴答清单列表页：顶部工具栏 + 快速添加栏 + 任务列表（分组暂用单组）
export function ListView(props: ListViewProps) {
  if (props.filter === "week") return <WeeklyWorkspace>{context => <ListViewContent {...props} weekContext={context} />}</WeeklyWorkspace>;
  return <ListViewContent {...props} />;
}

interface ListViewProps {
  title: string;
  filter: string;
  tagId?: number;
  tags: Tag[];
  onTagsChanged: () => void | Promise<void>;
  onChanged?: () => void;
  projectId?: number;
  container?: Project;
}

function ListViewContent({
  title,
  filter,
  tagId,
  tags,
  onTagsChanged,
  onChanged,
  projectId,
  container,
  weekContext,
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
  weekContext?: WeekContext;
}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState("");
  const [reprocess, setReprocess] = useState(false);
  const [quickAdd, setQuickAdd] = useState("");
  const [timeSortDirection, setTimeSortDirection] = useState<"asc" | "desc">("asc");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [subtaskMap, setSubtaskMap] = useState<Record<number, { done: number; total: number }>>({});
  const [weekView, setWeekView] = useState<"list" | "timeline">(() => {
    if (filter !== "week" || typeof window === "undefined") return "list";
    return window.localStorage.getItem("feat007-week-view") === "timeline" ? "timeline" : "list";
  });
  const { sidebarCollapsed, toggleSidebar } = useLayout();
  const loadSequence = useRef(0);
  const changeWeekView = (view: "list" | "timeline") => {
    if (view === weekView) return;
    if (weekContext) weekContext.transition(() => setWeekView(view));
    else setWeekView(view);
  };

  const projectNameMap = new Map(projects.map((p) => [p.id, p.name]));
  useEffect(() => {
    if (filter === "week") window.localStorage.setItem("feat007-week-view", weekView);
  }, [filter, weekView]);

  const load = () => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setError(false);
    const url = tagId ? `/api/tasks?tag_id=${tagId}` : projectId != null ? `/api/tasks?project_id=${projectId}` : filter ? `/api/tasks?filter=${filter}` : "/api/tasks";
    api
      .get<Task[]>(url + (filter === "week" && weekContext ? `&week_start=${weekContext.weekStart}` : ""))
      .then((list) => {
        if (sequence !== loadSequence.current) return;
        setTasks(list);
        list.forEach((t) => loadSubtaskProgress(t.id));
      })
      .catch(() => { if (sequence === loadSequence.current) setError(true); })
      .finally(() => { if (sequence === loadSequence.current) setLoading(false); });
  };

  const loadSubtaskProgress = (taskId: number) => {
    api.get<{ done: number; total: number }>(`/api/tasks/${taskId}/progress`)
      .then((r) => setSubtaskMap((m) => ({ ...m, [taskId]: r })))
      .catch(() => {});
  };

  useEffect(() => {
    load();
    api.get<Project[]>("/api/projects").then(setProjects).catch(() => {});
    return () => { loadSequence.current++; };
  }, [filter, tagId, projectId, weekContext?.weekStart]);

  const notify = () => {
    onChanged?.();
  };

  const quickAddTask = async () => {
    if (!quickAdd.trim()) return;
    // feat-006 S-04：清单页快速添加默认归属本清单（PRD R3）
    try {
    const task = await api.post<Task>("/api/tasks", { title: quickAdd.trim(), gtd_state: ["action", "waiting", "reference", "someday"].includes(filter) ? filter : "inbox", ...(projectId != null ? { project_id: projectId } : {}) });
    if (tagId) await api.put(`/api/tasks/${task.id}/tags`, { tag_ids: [tagId] });
    setQuickAdd("");
    load();
    notify();
    } catch { setError(true); }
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
  const displayTasks = (filter === "all" && tagId == null ? sortTasksBySchedule(tasks, timeSortDirection) : tasks).filter(t => !search || `${t.title} ${t.notes ?? ""}`.toLowerCase().includes(search.toLowerCase()));

  const [toolbarTarget, setToolbarTarget] = useState<HTMLElement | null>(null);
  useEffect(() => { setToolbarTarget(document.getElementById("action-toolbar-actions")); }, [filter]);
  const actionView = ["action", "today", "week"].includes(filter);
  const compactHeader = ["inbox", "action", "waiting", "reference", "someday"].includes(filter);
  const weekViewSwitch = <div className="week-view-switch" role="group" aria-label="本周视图"><button className={weekView === "list" ? "active" : ""} aria-pressed={weekView === "list"} onClick={() => changeWeekView("list")}>列表</button><button className={weekView === "timeline" ? "active" : ""} aria-pressed={weekView === "timeline"} onClick={() => changeWeekView("timeline")}>时间线</button></div>;

  return (
    <>
      {/* 顶部工具栏（滴答结构） */}
      {!actionView && (!compactHeader || sidebarCollapsed) && <div className="topbar">
        <button
          className="collapse-btn"
          title={sidebarCollapsed ? "展开侧栏" : "收起侧栏"}
          onClick={toggleSidebar}
        >
          <Icon name={sidebarCollapsed ? "sidebar-expand" : "sidebar-collapse"} />
        </button>
        {!compactHeader && !(filter === "all" && projectId == null && tagId == null) && <div className="page-title breadcrumb-title"><span>{projectId != null ? "清单" : "任务"}</span><span className="breadcrumb-separator">›</span><span>{title}</span></div>}
        <div className="topbar-actions">
          {filter === "week" && (
            <div className="week-view-switch" role="group" aria-label="本周视图">
              <button className={weekView === "list" ? "active" : ""} aria-pressed={weekView === "list"} onClick={() => changeWeekView("list")}>列表</button>
              <button className={weekView === "timeline" ? "active" : ""} aria-pressed={weekView === "timeline"} onClick={() => changeWeekView("timeline")}>时间线</button>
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
      </div>}

      {filter === "week" && (toolbarTarget ? createPortal(weekViewSwitch, toolbarTarget) : weekViewSwitch)}
      {filter === "week" && weekView === "timeline" ? (
        <WeekTimelineView tags={tags} onTagsChanged={onTagsChanged} onChanged={() => { load(); notify(); }} weekStart={weekContext?.weekStart} focusDate={weekContext?.focusDate} navigationSequence={weekContext?.navigationSequence} onReturnToThisWeek={weekContext?.returnToThisWeek} />
      ) : (

      <div className="list-detail-wrap">
        <div className="task-scroll">
          <div className="list-page-heading">
            <div className="list-page-icon"><Icon name={container ? (container.icon || "folder") : tagId ? "tag" : "all-list"} /></div>
            <div>
              <h1>{filter === "week" ? "本周行动 · " + weekContext?.weekStart : title}</h1>
              <p>{projectId != null ? "无终点的事务清单 · 勾选完成不留痕" : tagId ? "按标签筛选的任务" : filter === "all" ? "所有未完成任务" : filter === "today" ? "今天安排的任务" : filter === "week" ? "本周安排的任务" : MODULE_DESCRIPTIONS[filter] ?? ""}</p>
            </div>
          </div>
          {filter === "reference" && <input aria-label="搜索参考" placeholder="搜索参考标题或备注" value={search} onChange={e=>setSearch(e.target.value)} />}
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
                onReprocess={(id) => { setSelectedId(id); setReprocess(true); }}
                onDelete={async (id) => { try { await api.delete(`/api/tasks/${id}`); if (selectedId === id) setSelectedId(null); load(); notify(); } catch { setError(true); } }}
                onToggle={toggleTask}
                onOpen={(id) => { setReprocess(false); setSelectedId(id); }}
              />
            </div>
          )}
        </div>

        {/* 右侧常驻详情面板（滴答：36% 宽） */}
        {selectedTask && (reprocess || filter === "inbox" ? <GtdProcessPanel key={selectedTask.id} task={selectedTask} projects={projects} onClose={() => {setSelectedId(null);setReprocess(false);}} onSaved={() => { const next = tasks.find(t => t.id !== selectedTask.id && t.status !== "done"); setSelectedId(filter === "inbox" ? next?.id ?? null : null); setReprocess(false); load(); notify(); window.dispatchEvent(new Event("gtd-projects-changed")); }} /> : (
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
        ))}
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
  onReprocess,
  onDelete,
}: {
  tasks: Task[];
  projectNameMap: Map<number, string>;
  subtaskMap: Record<number, { done: number; total: number }>;
  selectedId: number | null;
  onToggle: (t: Task) => void;
  onOpen: (id: number) => void;
  onReprocess: (id: number) => void;
  onDelete: (id: number) => void;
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
        const groupName = isInbox ? "未归属" : projectNameMap.get(Number(key.slice(1))) ?? "未命名清单";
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
                  onReprocess={() => onReprocess(t.id)}
                  onDelete={() => onDelete(t.id)}
                />
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}
