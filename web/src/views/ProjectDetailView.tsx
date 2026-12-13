import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import type { Project, Task, ProgressLog, Stakeholder, CommunicationLog } from "../types";
import { Icon } from "../icons/Icon";
import { TaskRow } from "../components/TaskRow";
import { TaskDetailPanel } from "../components/TaskDetailPanel";
import { KanbanBoard } from "../components/KanbanBoard";
import { CalendarView } from "../components/CalendarView";
import { useLayout } from "../components/LayoutContext";

const STATUS_LABEL: Record<string, string> = {
  active: "活跃", paused: "暂停", someday: "Someday", completed: "已完成", archived: "归档",
};

export function ProjectDetailView({ onChanged }: { onChanged?: () => void }) {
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
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const { sidebarCollapsed, toggleSidebar } = useLayout();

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

  const notify = () => onChanged?.();

  const toggleTask = async (task: Task) => {
    const newStatus = task.status === "done" ? "todo" : "done";
    await api.patch(`/api/tasks/${task.id}`, { status: newStatus });
    load();
    notify();
  };

  const quickAddTask = async () => {
    if (!id || !quickAdd.trim()) return;
    await api.post("/api/tasks", { title: quickAdd.trim(), project_id: Number(id) });
    setQuickAdd("");
    load();
    notify();
  };

  const saveNextAction = async () => {
    if (!id) return;
    await api.patch(`/api/projects/${id}`, {
      next_action_text: nextActionText.trim() || null,
      next_action_task_id: null,
    });
    setEditingNextAction(false);
    load();
    notify();
  };

  const clearNextAction = async () => {
    if (!id) return;
    await api.patch(`/api/projects/${id}`, { next_action_text: null, next_action_task_id: null });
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
    return <div className="page-title">加载中…</div>;
  }

  return (
    <>
      {/* 顶部工具栏（滴答 tl-bar） */}
      <div className="topbar">
        <button
          className="collapse-btn"
          title={sidebarCollapsed ? "展开侧栏" : "收起侧栏"}
          onClick={toggleSidebar}
        >
          <Icon name={sidebarCollapsed ? "sidebar-expand" : "sidebar-collapse"} />
        </button>
        <div className="page-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span className="project-color-dot" style={{ background: project.color || "var(--dida-primary)" }} />
          {project.name}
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
          <button className="action-icon" title="排序"><Icon name="sort" /></button>
          <button className="action-icon" title="更多"><Icon name="more-titlebar" /></button>
        </div>
      </div>

      {/* 项目元信息行：状态 / 进度 / 下一步 */}
      <div className="project-meta">
        <button className="project-status" onClick={() => setShowStatusMenu(!showStatusMenu)}>
          {STATUS_LABEL[project.status]} <span className="meta-arrow">▾</span>
        </button>
        {stuck && <span className="stuck-badge">⚠ 卡住</span>}
        <span className="meta-text">进度 {progress}%</span>
        {!editingNextAction && (
          <span className="meta-text">
            下一步：{project.next_action_text || (stuck ? "无（卡住）" : "未设置")}
            <button className="meta-link" onClick={() => { setNextActionText(project.next_action_text ?? ""); setEditingNextAction(true); }}>设置</button>
          </span>
        )}
      </div>

      {/* 状态下拉 */}
      {showStatusMenu && (
        <div className="status-menu">
          {Object.entries(STATUS_LABEL).map(([key, label]) => (
            <button key={key} className={`filter-tab${project.status === key ? " active" : ""}`} onClick={() => changeStatus(key)}>
              {label}
            </button>
          ))}
        </div>
      )}

      {/* 下一步行动编辑 */}
      {editingNextAction && (
        <div className="task-detail-inline" style={{ margin: "0 22px 12px", width: "calc(100% - 44px)" }}>
          <div className="detail-label">下一步行动</div>
          <input
            className="detail-input"
            value={nextActionText}
            onChange={(e) => setNextActionText(e.target.value)}
            placeholder="下一步要做什么（例如：写 PRD 初稿）"
            autoFocus
          />
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button className="btn" onClick={() => setEditingNextAction(false)}>取消</button>
            {project.next_action_text && <button className="btn" style={{ color: "var(--dida-dark-red)" }} onClick={clearNextAction}>清除</button>}
            <button className="btn btn-primary" onClick={saveNextAction}>保存</button>
          </div>
        </div>
      )}

      {/* 视图切换 */}
      <div className="view-tabs">
        {(["list", "kanban", "calendar"] as const).map((v) => (
          <button key={v} className={`filter-tab${view === v ? " active" : ""}`} onClick={() => setView(v)}>
            {v === "list" ? "列表" : v === "kanban" ? "看板" : "日历"}
          </button>
        ))}
      </div>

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
            <div className="task-list">
              {tasks.length === 0 ? (
                <div className="empty-state"><p>暂无任务，添加一个开始</p></div>
              ) : (
                tasks.map((t) => (
                  <div key={t.id}>
                    <TaskRow
                      task={t}
                      subtaskInfo={subtaskMap[t.id]}
                      onToggle={() => toggleTask(t)}
                      onOpen={() => setExpandedId(expandedId === t.id ? null : t.id)}
                    />
                    {expandedId === t.id && (
                      <TaskDetailPanel
                        task={t}
                        projects={projects}
                        onChanged={() => { load(); loadSubtaskProgress(t.id); notify(); }}
                      />
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
        {view === "kanban" && <div className="task-scroll"><KanbanBoard tasks={tasks} onMove={(taskId, status) => api.patch(`/api/tasks/${taskId}`, { status }).then(() => { load(); notify(); })} /></div>}
        {view === "calendar" && <CalendarView tasks={tasks} />}

        {view !== "calendar" && (
          <ProjectPanels projectId={Number(id)} project={project} onProjectChange={() => { load(); notify(); }} />
        )}
      </div>
    </>
  );
}

function ProjectPanels({ projectId, project, onProjectChange }: { projectId: number; project: Project; onProjectChange: () => void }) {
  return (
    <div className="project-panels">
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
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [influence, setInfluence] = useState("medium");
  const [expectation, setExpectation] = useState("");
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
    <section className="panel">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <h3>干系人</h3>
        <button className="btn" onClick={() => setShowAdd(!showAdd)}>＋ 新增</button>
      </div>

      {showAdd && (
        <div style={{ background: "var(--dida-grey-8)", borderRadius: 8, padding: 12, marginBottom: 12 }}>
          <div className="detail-label">姓名</div>
          <input className="detail-input" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="detail-label" style={{ marginTop: 8 }}>角色/关系</div>
          <input className="detail-input" value={role} onChange={(e) => setRole(e.target.value)} />
          <div className="detail-label" style={{ marginTop: 8 }}>利益影响力</div>
          <select className="detail-select" value={influence} onChange={(e) => setInfluence(e.target.value)}>
            <option value="high">高</option>
            <option value="medium">中</option>
            <option value="low">低</option>
          </select>
          <div className="detail-label" style={{ marginTop: 8 }}>预期/关注点</div>
          <textarea className="detail-textarea" rows={2} value={expectation} onChange={(e) => setExpectation(e.target.value)} />
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button className="btn" onClick={() => setShowAdd(false)}>取消</button>
            <button className="btn btn-primary" onClick={addStakeholder}>保存</button>
          </div>
        </div>
      )}

      {stakeholders.length === 0 ? (
        <p className="muted">暂无干系人</p>
      ) : (
        stakeholders.map((s) => (
          <div key={s.id} className="timeline-item">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong>{s.name}</strong>
                {s.role && <span style={{ fontSize: 12, color: "var(--dida-grey-40)" }}> · {s.role}</span>}
                {s.influence !== "medium" && (
                  <span style={{ fontSize: 12, color: s.influence === "high" ? "var(--dida-priority-high)" : "var(--dida-grey-40)", marginLeft: 8 }}>
                    影响力{s.influence === "high" ? "高" : "低"}
                  </span>
                )}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn" style={{ padding: "2px 8px", fontSize: 12 }}
                  onClick={() => {
                    if (expanded === s.id) setExpanded(null);
                    else { setExpanded(s.id); loadLogs(s.id); }
                  }}>
                  {expanded === s.id ? "收起" : "沟通记录"}
                </button>
                <button className="btn" style={{ padding: "2px 8px", fontSize: 12, color: "var(--dida-dark-red)" }} onClick={() => removeStakeholder(s.id)}>删除</button>
              </div>
            </div>
            {s.expectation && <p style={{ fontSize: 13, marginTop: 4 }}>{s.expectation}</p>}

            {expanded === s.id && (
              <div style={{ marginTop: 8 }}>
                {(logs[s.id] ?? []).length === 0 && (
                  <p className="muted">暂无沟通记录</p>
                )}
                {(logs[s.id] ?? []).map((l) => (
                  <div key={l.id} style={{ fontSize: 13, padding: "4px 0", borderTop: "1px solid var(--dida-grey-10)" }}>
                    <span style={{ color: "var(--dida-grey-40)" }}>{l.date} </span>
                    {l.content}
                  </div>
                ))}
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <input
                    className="detail-input"
                    style={{ flex: 1 }}
                    placeholder="记录一次沟通…"
                    value={logContent}
                    onChange={(e) => setLogContent(e.target.value)}
                  />
                  <button className="btn btn-primary" onClick={() => addLog(s.id)}>记录</button>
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
    <section className="panel">
      <h3>进展记录</h3>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <input
          className="detail-input"
          style={{ flex: 1 }}
          placeholder="这个项目最近做了什么…"
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <button className="btn btn-primary" onClick={addLog}>录入</button>
      </div>
      {logs.length === 0 ? (
        <p className="muted">暂无进展记录</p>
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
    <section className="panel">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <h3>项目备注</h3>
        {!editing && <button className="btn" style={{ padding: "2px 8px", fontSize: 12 }} onClick={() => setEditing(true)}>编辑</button>}
      </div>
      {editing ? (
        <div>
          <textarea
            className="detail-textarea"
            rows={6}
            placeholder="项目背景、目标、说明…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button className="btn" onClick={() => { setNotes(project.notes ?? ""); setEditing(false); }}>取消</button>
            <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "保存中…" : "保存"}</button>
          </div>
        </div>
      ) : notes ? (
        <p style={{ whiteSpace: "pre-wrap", fontSize: 13 }}>{notes}</p>
      ) : (
        <p className="muted">暂无备注，记录项目背景与目标</p>
      )}
    </section>
  );
}
