import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import type { Project, Task, ProgressLog, Stakeholder, CommunicationLog } from "../types";
import { TaskRow } from "../components/TaskRow";
import { TaskDetailPanel } from "../components/TaskDetailPanel";
import { KanbanBoard } from "../components/KanbanBoard";
import { CalendarView } from "../components/CalendarView";

const STATUS_LABEL: Record<string, string> = {
  active: "活跃", paused: "暂停", someday: "Someday", completed: "已完成", archived: "归档",
};

const PRIORITY_CYCLE = ["none", "low", "medium", "high"] as const;

export function ProjectDetailView() {
  const { id } = useParams();
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [progress, setProgress] = useState(0);
  const [stuck, setStuck] = useState(false);
  const [view, setView] = useState<"list" | "kanban" | "calendar">("list");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [quickAdd, setQuickAdd] = useState("");
  const [subtaskMap, setSubtaskMap] = useState<Record<number, { done: number; total: number }>>({});
  const [editingNextAction, setEditingNextAction] = useState(false);
  const [nextActionText, setNextActionText] = useState("");

  const load = () => {
    if (!id) return;
    api.get<Project>(`/api/projects/${id}`).then(setProject).catch(() => {});
    api.get<Task[]>(`/api/tasks?project_id=${id}`).then((list) => {
      setTasks(list);
      list.forEach((t) => loadSubtaskProgress(t.id));
    }).catch(() => {});
    api.get<{ percent: number }>(`/api/projects/${id}/progress`).then((r) => setProgress(r.percent)).catch(() => {});
    api.get<{ stuck: boolean }>(`/api/projects/${id}/stuck`).then((r) => setStuck(r.stuck)).catch(() => {});
    api.get<Project[]>("/api/projects").then(setProjects).catch(() => {});
  };

  const loadSubtaskProgress = (taskId: number) => {
    api.get<{ done: number; total: number }>(`/api/tasks/${taskId}/progress`)
      .then((r) => setSubtaskMap((m) => ({ ...m, [taskId]: r })))
      .catch(() => {});
  };

  useEffect(() => { load(); }, [id]);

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

  const quickAddTask = async () => {
    if (!id || !quickAdd.trim()) return;
    await api.post("/api/tasks", { title: quickAdd.trim(), project_id: Number(id) });
    setQuickAdd("");
    load();
  };

  const saveNextAction = async () => {
    if (!id) return;
    await api.patch(`/api/projects/${id}`, {
      next_action_text: nextActionText.trim() || null,
      next_action_task_id: null,
    });
    setEditingNextAction(false);
    load();
  };

  const clearNextAction = async () => {
    if (!id) return;
    await api.patch(`/api/projects/${id}`, { next_action_text: null, next_action_task_id: null });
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
        {!editingNextAction && (
          <span style={{ fontSize: 13 }}>
            下一步：{project.next_action_text || (stuck ? "无（卡住）" : "未设置")}
            <button className="btn" style={{ padding: "2px 8px", fontSize: 12, marginLeft: 8 }} onClick={() => { setNextActionText(project.next_action_text ?? ""); setEditingNextAction(true); }}>设置</button>
          </span>
        )}
      </div>

      {editingNextAction && (
        <div style={{ background: "#f8fafc", border: "1px solid var(--border)", borderRadius: 8, padding: 12, marginBottom: 16 }}>
          <div className="form-field">
            <label>下一步行动</label>
            <input
              value={nextActionText}
              onChange={(e) => setNextActionText(e.target.value)}
              placeholder="下一步要做什么（例如：写 PRD 初稿）"
              autoFocus
            />
          </div>
          <div className="modal-actions" style={{ marginTop: 8 }}>
            <button className="btn" onClick={() => setEditingNextAction(false)}>取消</button>
            {project.next_action_text && <button className="btn" style={{ color: "var(--error)" }} onClick={clearNextAction}>清除</button>}
            <button className="btn btn-primary" onClick={saveNextAction}>保存</button>
          </div>
        </div>
      )}

      <div className="view-tabs">
        {(["list", "kanban", "calendar"] as const).map((v) => (
          <button key={v} className={`view-tab${view === v ? " active" : ""}`} onClick={() => setView(v)}>
            {v === "list" ? "列表" : v === "kanban" ? "看板" : "日历"}
          </button>
        ))}
      </div>

      {view === "list" && (
        <div>
          <div className="quick-add">
            <span className="plus">＋</span>
            <input
              value={quickAdd}
              onChange={(e) => setQuickAdd(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") quickAddTask(); }}
              placeholder="添加任务，回车创建"
            />
          </div>
          <div className="task-list">
            {tasks.length === 0 ? (
              <div className="empty-state"><p>暂无任务，添加一个开始</p></div>
            ) : (
              tasks.map((t) => (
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
                      onChanged={() => { load(); loadSubtaskProgress(t.id); }}
                    />
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
      {view === "kanban" && <KanbanBoard tasks={tasks} onMove={(taskId, status) => api.patch(`/api/tasks/${taskId}`, { status }).then(load)} />}
      {view === "calendar" && <CalendarView tasks={tasks} />}

      <ProjectPanels projectId={Number(id)} project={project} onProjectChange={load} />
    </div>
  );
}

function ProjectPanels({ projectId, project, onProjectChange }: { projectId: number; project: Project; onProjectChange: () => void }) {
  return (
    <div style={{ marginTop: 32, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
      <StakeholderPanel projectId={projectId} />
      <ProgressPanel projectId={projectId} />
      <NotesPanel project={project} onSaved={onProjectChange} />
    </div>
  );
}

function StakeholderPanel({ projectId }: { projectId: number }) {
  const [stakeholders, setStakeholders] = useState<Stakeholder[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [logs, setLogs] = useState<Record<number, CommunicationLog[]>>({});
  const [showAdd, setShowAdd] = useState(false);
  // 新增干系人表单态
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [influence, setInfluence] = useState("medium");
  const [expectation, setExpectation] = useState("");
  // 追加沟通记录
  const [logContent, setLogContent] = useState("");

  const load = () => {
    api.get<Stakeholder[]>(`/api/projects/${projectId}/stakeholders`).then(setStakeholders).catch(() => {});
  };
  useEffect(() => { load(); }, [projectId]);

  const loadLogs = (sid: number) => {
    api.get<CommunicationLog[]>(`/api/stakeholders/${sid}/communications`).then((r) =>
      setLogs((m) => ({ ...m, [sid]: r }))
    ).catch(() => {});
  };

  const addStakeholder = async () => {
    if (!name.trim()) return;
    await api.post("/api/stakeholders", {
      project_id: projectId,
      name: name.trim(),
      role: role.trim() || null,
      influence,
      expectation: expectation.trim() || null,
    });
    setName(""); setRole(""); setInfluence("medium"); setExpectation("");
    setShowAdd(false);
    load();
  };

  const addLog = async (sid: number) => {
    if (!logContent.trim()) return;
    await api.post(`/api/stakeholders/${sid}/communications`, { content: logContent.trim() });
    setLogContent("");
    loadLogs(sid);
  };

  const removeStakeholder = async (sid: number) => {
    await api.delete(`/api/stakeholders/${sid}`);
    load();
  };

  return (
    <section>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <h3>干系人</h3>
        <button className="btn" onClick={() => setShowAdd(!showAdd)}>＋ 新增</button>
      </div>

      {showAdd && (
        <div style={{ background: "#f8fafc", border: "1px solid var(--border)", borderRadius: 8, padding: 12, marginBottom: 12 }}>
          <div className="form-field">
            <label>姓名</label>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="form-field">
            <label>角色/关系</label>
            <input value={role} onChange={(e) => setRole(e.target.value)} />
          </div>
          <div className="form-field">
            <label>利益影响力</label>
            <select value={influence} onChange={(e) => setInfluence(e.target.value)}>
              <option value="high">高</option>
              <option value="medium">中</option>
              <option value="low">低</option>
            </select>
          </div>
          <div className="form-field">
            <label>预期/关注点</label>
            <textarea rows={2} value={expectation} onChange={(e) => setExpectation(e.target.value)} />
          </div>
          <div className="modal-actions" style={{ marginTop: 8 }}>
            <button className="btn" onClick={() => setShowAdd(false)}>取消</button>
            <button className="btn btn-primary" onClick={addStakeholder}>保存</button>
          </div>
        </div>
      )}

      {stakeholders.length === 0 ? (
        <p style={{ color: "#64748b", fontSize: 13 }}>暂无干系人</p>
      ) : (
        stakeholders.map((s) => (
          <div key={s.id} className="timeline-item">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong>{s.name}</strong>
                {s.role && <span style={{ fontSize: 12, color: "#64748b" }}> · {s.role}</span>}
                {s.influence !== "medium" && <span className="priority-badge medium" style={{ marginLeft: 8 }}>影响力{s.influence === "high" ? "高" : "低"}</span>}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  className="btn"
                  style={{ padding: "2px 8px", fontSize: 12 }}
                  onClick={() => {
                    if (expanded === s.id) setExpanded(null);
                    else { setExpanded(s.id); loadLogs(s.id); }
                  }}
                >
                  {expanded === s.id ? "收起" : "沟通记录"}
                </button>
                <button className="btn" style={{ padding: "2px 8px", fontSize: 12, color: "var(--error)" }} onClick={() => removeStakeholder(s.id)}>删除</button>
              </div>
            </div>
            {s.expectation && <p style={{ fontSize: 13, marginTop: 4 }}>{s.expectation}</p>}

            {expanded === s.id && (
              <div style={{ marginTop: 8 }}>
                {(logs[s.id] ?? []).length === 0 && (
                  <p style={{ fontSize: 12, color: "#64748b" }}>暂无沟通记录</p>
                )}
                {(logs[s.id] ?? []).map((l) => (
                  <div key={l.id} style={{ fontSize: 13, padding: "4px 0", borderTop: "1px solid var(--border)" }}>
                    <span className="date" style={{ color: "#64748b" }}>{l.date} </span>
                    {l.content}
                  </div>
                ))}
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <input
                    style={{ flex: 1, padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 8, fontSize: 13 }}
                    placeholder="记录一次沟通…"
                    value={logContent}
                    onChange={(e) => setLogContent(e.target.value)}
                  />
                  <button className="btn btn-primary" style={{ padding: "6px 12px", fontSize: 13 }} onClick={() => addLog(s.id)}>记录</button>
                </div>
              </div>
            )}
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

function NotesPanel({ project, onSaved }: { project: Project; onSaved: () => void }) {
  const [notes, setNotes] = useState(project.notes ?? "");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    await api.patch(`/api/projects/${project.id}`, { notes: notes || null });
    setSaving(false);
    setEditing(false);
    onSaved();
  };

  return (
    <section>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <h3>项目备注</h3>
        {!editing && <button className="btn" style={{ padding: "2px 8px", fontSize: 12 }} onClick={() => setEditing(true)}>编辑</button>}
      </div>
      {editing ? (
        <div>
          <textarea
            rows={6}
            style={{ width: "100%", padding: "8px 12px", border: "1px solid var(--border)", borderRadius: 8, fontSize: 14 }}
            placeholder="项目背景、目标、说明…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="modal-actions" style={{ marginTop: 8 }}>
            <button className="btn" onClick={() => { setNotes(project.notes ?? ""); setEditing(false); }}>取消</button>
            <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "保存中…" : "保存"}</button>
          </div>
        </div>
      ) : notes ? (
        <p style={{ whiteSpace: "pre-wrap", fontSize: 13 }}>{notes}</p>
      ) : (
        <p style={{ color: "#64748b", fontSize: 13 }}>暂无备注，记录项目背景与目标</p>
      )}
    </section>
  );
}
