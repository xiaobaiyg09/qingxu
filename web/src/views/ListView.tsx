import { localToday } from "../../../server/dates";
import { Link } from "react-router-dom";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { WeeklyWorkspace, type WeekContext } from "../components/WeeklyPlanPanel";
import { GtdProcessPanel } from "../components/GtdProcessPanel";
import { InboxGuidedPanel } from "../components/InboxGuidedPanel";
import { TaskGtdFilter, type TaskGtdFilterValue } from "../components/TaskGtdFilter";
import { FilterDropdown } from "../components/FilterDropdown";
import { api } from "../api";
import type { Task, Project, Tag, GtdState } from "../types";
import { Icon } from "../icons/Icon";
import { TaskRow } from "../components/TaskRow";
import { TaskDetailPanel } from "../components/TaskDetailPanel";
import { EmptyState } from "../components/EmptyState";
import { useLayout } from "../components/LayoutContext";
import { sortTasks, type TaskSortField } from "../taskSort";
import { WeekTimelineView } from "./WeekTimelineView";

const MODULE_DESCRIPTIONS: Record<string, string> = {
  inbox: "先记下想到的事情，再逐条整理：创建项目、开始行动、等待、留作参考，或以后再考虑。",
  action: "已经决定要做的具体事情。有无日期，都可以放在这里。",
  waiting: "正在等别人回复或某个条件就绪的事情。记下等待对象和跟进日期，方便之后跟进。",
  reference: "不需要采取行动、但以后可能用到的信息，保存在这里，随时查阅。",
  someday: "现在还不承诺去做的想法，先留在这里。决定开始时，再转为行动或项目。",
};

const PRIORITY_CYCLE = ["none", "low", "medium", "high"] as const;
type InboxQueueState = { ids: number[]; index: number };

// 滴答清单列表页：顶部工具栏 + 快速添加栏 + 任务列表（分组暂用单组）
export function ListView(props: ListViewProps) {
  if (props.filter === "week") return <WeeklyWorkspace beforePlan={context => <ListPageHeading title={props.title} filter={props.filter} allTasks={props.allTasks} weekContext={context} />}>
    {context => <ListViewContent {...props} weekContext={context} hidePageHeading />}
  </WeeklyWorkspace>;
  return <ListViewContent {...props} />;
}

function ListPageHeading({ title, filter, allTasks = false, weekContext, container, tagId, projectId }: {
  title: string;
  filter: string;
  allTasks?: boolean;
  weekContext?: WeekContext;
  container?: Project;
  tagId?: number;
  projectId?: number;
}) {
  const pageTitle = filter === "week" ? (allTasks ? "本周任务 · " : "本周行动 · ") + weekContext?.weekStart : title;
  const description = projectId != null ? "无终点的事务清单 · 勾选完成不留痕" : tagId ? "按标签筛选的任务" : filter === "all" ? "汇总行动、等待、参考与将来也许；收集箱事项整理后进入" : filter === "today" ? "今天安排的任务" : filter === "week" ? "本周安排的任务" : MODULE_DESCRIPTIONS[filter] ?? "";
  return <div className="list-page-heading">
    <div className="list-page-icon"><Icon name={container ? (container.icon || "folder") : tagId ? "tag" : "all-list"} /></div>
    <div><h1>{pageTitle}</h1><p>{description}</p></div>
  </div>;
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
  allTasks?: boolean;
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
  allTasks = false,
  hidePageHeading = false,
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
  allTasks?: boolean;
  hidePageHeading?: boolean;
}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState("");
  const [reprocess, setReprocess] = useState(false);
  const [inboxQueue, setInboxQueue] = useState<InboxQueueState | null>(null);
  const [quickAdd, setQuickAdd] = useState("");
  const [collectionNotice, setCollectionNotice] = useState(false);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [gtdStateFilter, setGtdStateFilter] = useState<TaskGtdFilterValue>("all");
  const [sortField, setSortField] = useState<TaskSortField>("schedule");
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
      .get<Task[]>(url + (allTasks ? "&scope=all" : "") + (filter === "week" && weekContext ? `&week_start=${weekContext.weekStart}` : ""))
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
  }, [filter, tagId, projectId, weekContext?.weekStart, allTasks]);

  const notify = () => {
    onChanged?.();
  };

  const quickAddTask = async () => {
    if (!quickAdd.trim()) return;
    // feat-006 S-04：清单页快速添加默认归属本清单（PRD R3）
    try {
    const task = await api.post<Task>("/api/tasks", { title: quickAdd.trim(), gtd_state: projectId != null ? "action" : (["action", "waiting", "reference", "someday"].includes(filter) ? filter : "inbox"), ...(allTasks && ["today", "week"].includes(filter) ? { due_date: filter === "week" ? weekContext?.focusDate ?? localToday() : localToday() } : {}), ...(projectId != null ? { project_id: projectId } : {}) });
    if (tagId) await api.put(`/api/tasks/${task.id}/tags`, { tag_ids: [tagId] });
    setQuickAdd("");
    setCollectionNotice(allTasks);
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

  const hasMixedGtdStates = allTasks || tagId != null || projectId != null;
  const gtdFilteredTasks = hasMixedGtdStates && gtdStateFilter !== "all" ? tasks.filter(task => task.gtd_state === gtdStateFilter) : tasks;
  const displayTasks = (allTasks ? sortTasks(gtdFilteredTasks, sortField, sortDirection) : gtdFilteredTasks)
    .filter(t => !search || `${t.title} ${t.notes ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  const selectedTask = gtdFilteredTasks.find((task) => task.id === selectedId) ?? null;

  const startInboxQueue = () => {
    const ids = displayTasks.filter(task => task.gtd_state === "inbox" && task.status !== "done").map(task => task.id);
    if (ids.length === 0) return;
    setInboxQueue({ ids, index: 0 });
    setSelectedId(ids[0]);
    setReprocess(false);
  };

  const closeInboxQueue = () => {
    setInboxQueue(null);
    setSelectedId(null);
    setReprocess(false);
  };

  const advanceInboxQueue = (saved: boolean) => {
    if (!inboxQueue) return;
    if (saved) {
      load();
      notify();
      window.dispatchEvent(new Event("gtd-projects-changed"));
    }
    const nextIndex = inboxQueue.ids.findIndex((id, index) => index > inboxQueue.index && gtdFilteredTasks.some(task => task.id === id && task.gtd_state === "inbox" && task.status !== "done"));
    if (nextIndex < 0) {
      closeInboxQueue();
      return;
    }
    setInboxQueue({ ...inboxQueue, index: nextIndex });
    setSelectedId(inboxQueue.ids[nextIndex]);
  };

  const [toolbarTarget, setToolbarTarget] = useState<HTMLElement | null>(null);
  useEffect(() => { setToolbarTarget(document.getElementById("action-toolbar-actions")); }, [filter]);
  const actionView = allTasks || ["action", "today", "week"].includes(filter);
  const compactHeader = ["inbox", "action", "waiting", "reference", "someday"].includes(filter);
  const allTaskControls = <AllTaskControls
    gtdStateFilter={gtdStateFilter}
    setGtdStateFilter={setGtdStateFilter}
    sortField={sortField}
    setSortField={setSortField}
    sortDirection={sortDirection}
    setSortDirection={setSortDirection}
    showSorting={filter !== "week" || weekView === "list"}
  />;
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
          {!allTasks && hasMixedGtdStates && <TaskGtdFilter value={gtdStateFilter} onChange={setGtdStateFilter} label="按任务去向筛选" />}
        </div>
      </div>}

      {allTasks && toolbarTarget && createPortal(allTaskControls, toolbarTarget)}
      {filter === "week" && (toolbarTarget ? createPortal(weekViewSwitch, toolbarTarget) : weekViewSwitch)}
      {filter === "week" && weekView === "timeline" ? (
        <WeekTimelineView allTasks={allTasks} gtdStateFilter={gtdStateFilter} tags={tags} onTagsChanged={onTagsChanged} onChanged={() => { load(); notify(); }} weekStart={weekContext?.weekStart} focusDate={weekContext?.focusDate} navigationSequence={weekContext?.navigationSequence} onReturnToThisWeek={weekContext?.returnToThisWeek} />
      ) : (

      <div className="list-detail-wrap">
        <div className="task-scroll">
          {!hidePageHeading && <ListPageHeading title={title} filter={filter} allTasks={allTasks} weekContext={weekContext} container={container} tagId={tagId} projectId={projectId} />}
          {filter === "inbox" && displayTasks.length > 0 && <div className="inbox-queue-start"><button className="btn btn-primary" onClick={startInboxQueue}>整理收集箱（{displayTasks.length}）</button></div>}
          {(filter === "reference" || allTasks) && <div className="list-search-field">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.4" stroke="currentColor" strokeWidth="1.7"/><path d="m15.5 15.5 4.2 4.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
            <input aria-label={filter === "reference" ? "搜索参考" : "搜索所有任务"} placeholder={filter === "reference" ? "搜索参考标题或备注" : "搜索任务标题或备注"} value={search} onChange={e=>setSearch(e.target.value)} />
            {search && <button type="button" aria-label="清除搜索" onClick={() => setSearch("")}>×</button>}
          </div>}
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

          {collectionNotice && <p className="collection-notice" role="status">已加入收集箱，整理后出现在所有任务。<Link to="/inbox">前往整理 →</Link></p>}
          {loading ? (
            <div className="empty-state">加载中…</div>
          ) : error ? (
            <div className="error-state">
              <p>加载失败</p>
              <button className="btn" onClick={load}>重试</button>
            </div>
          ) : tasks.length === 0 ? (
            <EmptyState title={`${title}没有任务`} />
          ) : displayTasks.length === 0 ? (
            <EmptyState title="没有符合条件的任务" />
          ) : (
            <div className="task-list">
              <GroupedTasks
                tasks={displayTasks}
                projectNameMap={projectNameMap}
                subtaskMap={subtaskMap}
                selectedId={selectedId}
                onGtdStateChange={filter === "inbox" ? undefined : async (id, state) => {
                  await api.patch('/api/tasks/' + id, { gtd_state: state });
                  if (allTasks && state === "inbox") { setSelectedId(null); setCollectionNotice(true); }
                  load(); notify(); window.dispatchEvent(new Event("gtd-projects-changed"));
                }}
                onReprocess={(id) => { setInboxQueue({ ids: [id], index: 0 }); setSelectedId(id); setReprocess(false); }}
                onDelete={async (id) => { try { await api.delete(`/api/tasks/${id}`); if (selectedId === id) setSelectedId(null); load(); notify(); } catch { setError(true); } }}
                onToggle={toggleTask}
                onOpen={(id) => { setInboxQueue(null); setReprocess(false); setSelectedId(id); }}
              />
            </div>
          )}
        </div>

        {/* 右侧常驻详情面板（滴答：36% 宽） */}
        {selectedTask && (inboxQueue ? <InboxGuidedPanel key={selectedTask.id} task={selectedTask} projects={projects} position={inboxQueue.index + 1} total={inboxQueue.ids.length} onClose={closeInboxQueue} onSkip={() => advanceInboxQueue(false)} onSaved={() => advanceInboxQueue(true)} /> : reprocess ? <GtdProcessPanel key={selectedTask.id} task={selectedTask} projects={projects} onClose={() => {setSelectedId(null);setReprocess(false);}} onSaved={() => { setSelectedId(null); setReprocess(false); load(); notify(); window.dispatchEvent(new Event("gtd-projects-changed")); }} /> : (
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

export function AllTaskControls({ gtdStateFilter, setGtdStateFilter, sortField, setSortField, sortDirection, setSortDirection, showSorting = true }: {
  gtdStateFilter: TaskGtdFilterValue;
  setGtdStateFilter: (value: TaskGtdFilterValue) => void;
  sortField: TaskSortField;
  setSortField: (value: TaskSortField) => void;
  sortDirection: "asc" | "desc";
  setSortDirection: (update: (value: "asc" | "desc") => "asc" | "desc") => void;
  showSorting?: boolean;
}) {
  return <div className="all-task-controls" role="group" aria-label="所有任务筛选与排序">
    <TaskGtdFilter value={gtdStateFilter} onChange={setGtdStateFilter} label="按任务去向筛选" showLabel={false} />
    {showSorting && <>
      <FilterDropdown value={sortField} onChange={setSortField} ariaLabel="任务排序方式" className="task-sort-filter" options={[{value:"schedule",label:"排期时间"},{value:"created",label:"创建时间"},{value:"title",label:"名称"},{value:"priority",label:"优先级"}]} />
      <button className="all-task-sort-direction" aria-label={sortDirection === "asc" ? "当前升序，点击切换为降序" : "当前降序，点击切换为升序"} title={sortDirection === "asc" ? "升序" : "降序"} onClick={() => setSortDirection(value => value === "asc" ? "desc" : "asc")}><Icon name="sort" /><span>{sortDirection === "asc" ? "升序" : "降序"}</span></button>
    </>}
  </div>;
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
  onGtdStateChange,
  onDelete,
}: {
  tasks: Task[];
  projectNameMap: Map<number, string>;
  subtaskMap: Record<number, { done: number; total: number }>;
  selectedId: number | null;
  onToggle: (t: Task) => void;
  onOpen: (id: number) => void;
  onReprocess: (id: number) => void;
  onGtdStateChange?: (id: number, state: GtdState) => Promise<void>;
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
                  onGtdStateChange={onGtdStateChange ? state => onGtdStateChange(t.id, state) : undefined}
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
