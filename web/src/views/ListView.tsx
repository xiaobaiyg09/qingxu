import { useEffect, useState } from "react";
import { api } from "../api";
import type { Task, Project } from "../types";
import { TaskRow } from "../components/TaskRow";
import { EmptyState } from "../components/EmptyState";
import { TaskDetailPanel } from "../components/TaskDetailPanel";

const PRIORITY_CYCLE = ["none", "low", "medium", "high"] as const;

export function ListView({ title, filter }: { title: string; filter: string }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [quickAdd, setQuickAdd] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [subtaskMap, setSubtaskMap] = useState<Record<number, { done: number; total: number }>>({});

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

  // 快速添加：回车创建任务（滴答清单交互）
  const quickAddTask = async () => {
    if (!quickAdd.trim()) return;
    await api.post("/api/tasks", { title: quickAdd.trim() });
    setQuickAdd("");
    load();
  };

  const toggleTask = async (task: Task) => {
    const newStatus = task.status === "done" ? "todo" : "done";
    await api.patch(`/api/tasks/${task.id}`, { status: newStatus });
    load();
  };

  const cyclePriority = async (task: Task) => {
    const idx = PRIORITY_CYCLE.indexOf(task.priority as any);
    const next = PRIORITY_CYCLE[(idx + 1) % PRIORITY_CYCLE.length];
    await api.patch(`/api/tasks/${task.id}`, { priority: next });
    load();
  };

  if (loading) {
    return <div className="page-title">加载中…</div>;
  }
  if (error) {
    return (
      <div className="error-state">
        <p>加载失败</p>
        <button className="btn" onClick={load}>重试</button>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">
        {title} <span style={{ fontSize: 14, color: "#64748b" }}>{tasks.length}</span>
      </h1>

      {/* 快速添加栏（滴答清单：回车即创建） */}
      <div className="quick-add">
        <span className="plus">＋</span>
        <input
          value={quickAdd}
          onChange={(e) => setQuickAdd(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") quickAddTask();
          }}
          placeholder="添加任务，回车创建"
        />
      </div>

      {tasks.length === 0 ? (
        <EmptyState title={`${title}没有任务`} />
      ) : (
        <div className="task-list">
          {tasks.map((t) => (
            <div key={t.id}>
              <TaskRow
                task={t}
                onToggle={() => toggleTask(t)}
                onEdit={() => setExpandedId(expandedId === t.id ? null : t.id)}
                onCyclePriority={() => cyclePriority(t)}
                subtaskInfo={subtaskMap[t.id]}
              />
              {expandedId === t.id && (
                <TaskDetailPanel
                  task={t}
                  projects={projects}
                  onChanged={() => {
                    load();
                    loadSubtaskProgress(t.id);
                  }}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
