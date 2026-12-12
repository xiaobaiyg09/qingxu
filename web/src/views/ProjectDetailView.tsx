import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import type { Project, Task, ProgressLog, Stakeholder } from "../types";
import { TaskRow } from "../components/TaskRow";
import { TaskEditorModal } from "../components/TaskEditorModal";
import { KanbanBoard } from "../components/KanbanBoard";
import { CalendarView } from "../components/CalendarView";

const STATUS_LABEL: Record<string, string> = {
  active: "活跃", paused: "暂停", someday: "Someday", completed: "已完成", archived: "归档",
};

export function ProjectDetailView() {
  const { id } = useParams();
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [progress, setProgress] = useState(0);
  const [stuck, setStuck] = useState(false);
  const [view, setView] = useState<"list" | "kanban" | "calendar">("list");
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);

  const load = () => {
    if (!id) return;
    api.get<Project>(`/api/projects/${id}`).then(setProject).catch(() => {});
    api.get<Task[]>(`/api/tasks?project_id=${id}`).then(setTasks).catch(() => {});
    api.get<{ percent: number }>(`/api/projects/${id}/progress`).then((r) => setProgress(r.percent)).catch(() => {});
    api.get<{ stuck: boolean }>(`/api/projects/${id}/stuck`).then((r) => setStuck(r.stuck)).catch(() => {});
    api.get<Project[]>("/api/projects").then(setProjects).catch(() => {});
  };

  useEffect(() => { load(); }, [id]);

  const toggleTask = async (task: Task) => {
    const newStatus = task.status === "done" ? "todo" : "done";
    await api.patch(`/api/tasks/${task.id}`, { status: newStatus });
    load();
  };

  if (!project) {
    return <div className="page-title">加载中…</div>;
  }

  return (
    <div>
      <div className="project-header">
        <h1 className="page-title" style={{ margin: 0 }}>
          <span className="dot" style={{ display: "inline-block", width: 14, height: 14, borderRadius: "50%", background: project.color || "#94a3b8", marginRight: 8 }} />
          {project.name}
        </h1>
        <span className="filter-tab">{STATUS_LABEL[project.status]}</span>
        {stuck && <span className="stuck-badge">⚠ 卡住</span>}
        <span style={{ fontSize: 13, color: "#64748b" }}>进度 {progress}%</span>
        {project.next_action_text && (
          <span style={{ fontSize: 13 }}>下一步：{project.next_action_text}</span>
        )}
        <div style={{ marginLeft: "auto" }}>
          <button className="btn btn-primary" onClick={() => { setEditing(null); setShowTaskModal(true); }}>新建任务</button>
        </div>
      </div>

      <div className="view-tabs">
        {(["list", "kanban", "calendar"] as const).map((v) => (
          <button key={v} className={`view-tab${view === v ? " active" : ""}`} onClick={() => setView(v)}>
            {v === "list" ? "列表" : v === "kanban" ? "看板" : "日历"}
          </button>
        ))}
      </div>

      {view === "list" && (
        <div className="task-list">
          {tasks.length === 0 ? (
            <div className="empty-state"><p>暂无任务，新建一个</p></div>
          ) : (
            tasks.map((t) => (
              <TaskRow key={t.id} task={t} onToggle={() => toggleTask(t)} onEdit={() => { setEditing(t); setShowTaskModal(true); }} />
            ))
          )}
        </div>
      )}
      {view === "kanban" && <KanbanBoard tasks={tasks} onMove={(taskId, status) => api.patch(`/api/tasks/${taskId}`, { status }).then(load)} />}
      {view === "calendar" && <CalendarView tasks={tasks} />}

      <ProjectPanels projectId={Number(id)} />

      {showTaskModal && (
        <TaskEditorModal task={editing} projects={projects} defaultProjectId={Number(id)} onClose={() => setShowTaskModal(false)} onSaved={load} />
      )}
    </div>
  );
}

function ProjectPanels({ projectId }: { projectId: number }) {
  return (
    <div style={{ marginTop: 32, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
      <StakeholderPanel projectId={projectId} />
      <ProgressPanel projectId={projectId} />
    </div>
  );
}

function StakeholderPanel({ projectId }: { projectId: number }) {
  const [stakeholders, setStakeholders] = useState<Stakeholder[]>([]);
  const [logs, setLogs] = useState<Record<number, any[]>>({});

  useEffect(() => {
    api.get<Stakeholder[]>(`/api/projects/${projectId}/stakeholders`).then(setStakeholders).catch(() => {});
  }, [projectId]);

  return (
    <section>
      <h3>干系人</h3>
      {stakeholders.length === 0 ? (
        <p style={{ color: "#64748b", fontSize: 13 }}>暂无干系人</p>
      ) : (
        stakeholders.map((s) => (
          <div key={s.id} className="timeline-item">
            <strong>{s.name}</strong>
            {s.role && <span style={{ fontSize: 12, color: "#64748b" }}> · {s.role}</span>}
            {s.influence !== "medium" && <span className="priority-badge medium" style={{ marginLeft: 8 }}>影响力{s.influence === "high" ? "高" : "低"}</span>}
            {s.expectation && <p style={{ fontSize: 13, marginTop: 4 }}>{s.expectation}</p>}
          </div>
        ))
      )}
    </section>
  );
}

function ProgressPanel({ projectId }: { projectId: number }) {
  const [logs, setLogs] = useState<ProgressLog[]>([]);
  const [content, setContent] = useState("");

  const load = () => {
    api.get<ProgressLog[]>(`/api/projects/${projectId}/progress-logs`).then(setLogs).catch(() => {});
  };

  useEffect(() => { load(); }, [projectId]);

  const addLog = async () => {
    if (!content.trim()) return;
    await api.post(`/api/projects/${projectId}/progress-logs`, { content: content.trim() });
    setContent("");
    load();
  };

  return (
    <section>
      <h3>进展记录</h3>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <input
          style={{ flex: 1, padding: "8px 12px", border: "1px solid var(--border)", borderRadius: 8 }}
          placeholder="这个项目最近做了什么…"
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <button className="btn btn-primary" onClick={addLog}>录入</button>
      </div>
      {logs.length === 0 ? (
        <p style={{ color: "#64748b", fontSize: 13 }}>暂无进展记录</p>
      ) : (
        logs.map((l) => (
          <div key={l.id} className="timeline-item">
            <div className="date">{l.date}</div>
            <p>{l.content}</p>
          </div>
        ))
      )}
    </section>
  );
}
