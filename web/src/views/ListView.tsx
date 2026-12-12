import { useEffect, useState } from "react";
import { api } from "../api";
import type { Task, Project } from "../types";
import { Icon } from "../icons/Icon";
import { TaskRow } from "../components/TaskRow";
import { TaskDetailPanel } from "../components/TaskDetailPanel";
import { EmptyState } from "../components/EmptyState";

const PRIORITY_CYCLE = ["none", "low", "medium", "high"] as const;

// 滴答清单列表页：顶部工具栏 + 快速添加栏 + 任务列表（分组暂用单组）
export function ListView({
  title,
  filter,
  onChanged,
}: {
  title: string;
  filter: string;
  onChanged?: () => void;
}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [quickAdd, setQuickAdd] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [subtaskMap, setSubtaskMap] = useState<Record<number, { done: number; total: number }>>({});

  const projectNameMap = new Map(projects.map((p) => [p.id, p.name]));

  const load = () => {
    setLoading(true);
    setError(false);
    const url = filter ? `/api/tasks?filter=${filter}` : "/api/tasks";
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
  }, [filter]);

  const notify = () => {
    onChanged?.();
  };

  const quickAddTask = async () => {
    if (!quickAdd.trim()) return;
    await api.post("/api/tasks", { title: quickAdd.trim() });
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

  return (
    <>
      {/* 顶部工具栏（滴答结构） */}
      <div className="topbar">
        <button className="collapse-btn" title="收起侧栏">
          <Icon name="sidebar-collapse" />
        </button>
        <div className="page-title">{title}</div>
        <div className="topbar-actions">
          <button className="action-icon" title="排序">
            <Icon name="sort" />
          </button>
          <button className="action-icon" title="更多">
            <Icon name="more-titlebar" />
          </button>
        </div>
      </div>

      <div className="task-scroll">
        {/* 快速添加栏 */}
        <div className="quick-add-bar">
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
            {tasks.map((t) => (
              <div key={t.id}>
                <TaskRow
                  task={t}
                  projectName={t.project_id ? projectNameMap.get(t.project_id) : undefined}
                  subtaskInfo={subtaskMap[t.id]}
                  onToggle={() => toggleTask(t)}
                  onOpen={() => setExpandedId(expandedId === t.id ? null : t.id)}
                />
                {expandedId === t.id && (
                  <TaskDetailPanel
                    task={t}
                    projects={projects}
                    onChanged={() => {
                      load();
                      loadSubtaskProgress(t.id);
                      notify();
                    }}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
