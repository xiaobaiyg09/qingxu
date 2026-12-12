import { useEffect, useState } from "react";
import { api } from "../api";
import type { Task, Project } from "../types";
import { TaskRow } from "../components/TaskRow";
import { TaskEditorModal } from "../components/TaskEditorModal";
import { EmptyState } from "../components/EmptyState";

export function ListView({ title, filter }: { title: string; filter: string }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [showModal, setShowModal] = useState(false);

  const load = () => {
    setLoading(true);
    setError(false);
    const url = filter ? `/api/tasks?filter=${filter}` : "/api/tasks";
    api
      .get<Task[]>(url)
      .then(setTasks)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    api.get<Project[]>("/api/projects").then(setProjects).catch(() => {});
  }, [filter]);

  const toggleTask = async (task: Task) => {
    const newStatus = task.status === "done" ? "todo" : "done";
    await api.patch(`/api/tasks/${task.id}`, { status: newStatus });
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
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1 className="page-title">
          {title} <span style={{ fontSize: 14, color: "#64748b" }}>{tasks.length}</span>
        </h1>
        <button className="btn btn-primary" onClick={() => { setEditing(null); setShowModal(true); }}>
          新建任务
        </button>
      </div>
      {tasks.length === 0 ? (
        <EmptyState title={`${title}没有任务`} actionLabel="新建任务" onAction={() => { setEditing(null); setShowModal(true); }} />
      ) : (
        <div className="task-list">
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} onToggle={() => toggleTask(t)} onEdit={() => { setEditing(t); setShowModal(true); }} />
          ))}
        </div>
      )}
      {showModal && (
        <TaskEditorModal task={editing} projects={projects} onClose={() => setShowModal(false)} onSaved={load} />
      )}
    </div>
  );
}
