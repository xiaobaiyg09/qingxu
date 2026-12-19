import { useEffect, useState, type CSSProperties } from "react";
import { useParams } from "react-router-dom";
import { projectDetailTheme, projectTheme } from "../projectTheme";
import { api } from "../api";
import type { Project, Task, Tag, ProgressLog, Stakeholder, CommunicationLog } from "../types";
import { Icon } from "../icons/Icon";
import { TaskRow } from "../components/TaskRow";
import { TaskDetailPanel } from "../components/TaskDetailPanel";
import { KanbanBoard } from "../components/KanbanBoard";
import { ProjectCalendarView } from "../components/calendar/ProjectCalendarView";
import { useLayout } from "../components/LayoutContext";
import type { CalendarAnchor } from "../calendar/popoverPosition";

const STATUS_LABEL: Record<string, string> = {
  active: "活跃", paused: "暂停", someday: "Someday", completed: "已完成", archived: "归档",
};

// 项目信息区的三个标签：干系人 / 进展记录 / 备注
type InfoTab = "stakeholders" | "progress" | "notes";

const INFO_TABS: { key: InfoTab; label: string; icon: string }[] = [
  { key: "stakeholders", label: "干系人", icon: "people-body" },
  { key: "progress", label: "进展记录", icon: "timeline" },
  { key: "notes", label: "备注", icon: "item-note" },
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
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [progress, setProgress] = useState(0);
  const [stuck, setStuck] = useState(false);
  const [view, setView] = useState<"list" | "kanban" | "calendar">("list");
  const [calendarRefresh, setCalendarRefresh] = useState(0);
  const [detailAnchor, setDetailAnchor] = useState<CalendarAnchor | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [quickAdd, setQuickAdd] = useState("");
  const [subtaskMap, setSubtaskMap] = useState<Record<number, { done: number; total: number }>>({});
  const [editingNextAction, setEditingNextAction] = useState(false);
  const [nextActionText, setNextActionText] = useState("");
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  // 项目信息区：标签页 + 折叠
  const [infoTab, setInfoTab] = useState<InfoTab>("stakeholders");
  const [infoCollapsed, setInfoCollapsed] = useState(false);
  // 项目管理数据提到父级，便于在标签上显示计数
  const [stakeholders, setStakeholders] = useState<Stakeholder[]>([]);
  const [progressLogs, setProgressLogs] = useState<ProgressLog[]>([]);
  const { sidebarCollapsed, toggleSidebar, setProjectTheme } = useLayout();
  const [projectError, setProjectError] = useState(false);
  useEffect(() => { setProjectTheme(project); return () => setProjectTheme(null); }, [project, setProjectTheme]);

  const load = () => {
    if (!id) return;
    setProjectError(false);
    api.get<Project>(`/api/projects/${id}`).then(setProject).catch(() => { setProject(null); setProjectError(true); });
    api.get<Task[]>(`/api/tasks?project_id=${id}`).then((list) => {
      setTasks(list);
      list.forEach((t) => loadSubtaskProgress(t.id));
    }).catch(() => {});
    api.get<{ percent: number }>(`/api/projects/${id}/progress`).then((r) => setProgress(r.percent)).catch(() => {});
    api.get<{ stuck: boolean }>(`/api/projects/${id}/stuck`).then((r) => setStuck(r.stuck)).catch(() => {});
    api.get<Project[]>("/api/projects").then(setProjects).catch(() => {});
    api.get<Stakeholder[]>(`/api/projects/${id}/stakeholders`).then(setStakeholders).catch(() => {});
    api.get<ProgressLog[]>(`/api/projects/${id}/progress-logs`).then(setProgressLogs).catch(() => {});
  };

  const loadSubtaskProgress = (taskId: number) => {
    api.get<{ done: number; total: number }>(`/api/tasks/${taskId}/progress`)
      .then((r) => setSubtaskMap((m) => ({ ...m, [taskId]: r })))
      .catch(() => {});
  };

  useEffect(() => { setExpandedId(null); setDetailAnchor(null); load(); }, [id]);

  const notify = () => onChanged?.();
  const selectedTask = tasks.find((task) => task.id === expandedId) ?? null;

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
    return <div className="project-load-state" role="status">{projectError ? <><h2>项目加载失败</h2><button className="btn" onClick={load}>重试</button></> : "加载中…"}</div>;
  }

  return (
    <div className="project-detail" style={projectDetailTheme(project.color) as CSSProperties}>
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
          <button className="action-icon" title="排序"><Icon name="sort" /></button>
          <button className="action-icon" title="更多"><Icon name="more-titlebar" /></button>
        </div>
      </div>

      <div className="project-identity">
        <div className="project-identity-icon" style={{ color: projectTheme(project.color)["--space-text"], background: projectTheme(project.color)["--space-color"] }}>
          <Icon name={project.icon || "folder"} />
        </div>
        <div className="project-identity-copy">
          <h1>{project.name}</h1>
          {project.goal && <p>{project.goal}</p>}
        </div>
      </div>

      {/* 项目元信息行：状态 / 进度 / 下一步 */}
      <div className="project-meta">
        <button className="project-status" onClick={() => setShowStatusMenu(!showStatusMenu)}>
          {STATUS_LABEL[project.status]} <span className="meta-arrow">▾</span>
        </button>
        {stuck && (
          <span className="stuck-badge">
            <Icon name="warning" /> 卡住
          </span>
        )}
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

      {/* 项目信息区：干系人 / 进展记录 / 备注 —— 标签页切换，一次只展开一个 */}
      <div className={`project-info${infoCollapsed ? " collapsed" : ""}`}>
        <div className="project-info-head">
          <div className="project-info-tabs" role="tablist">
            {INFO_TABS.map((t) => {
              const count =
                t.key === "stakeholders" ? stakeholders.length
                : t.key === "progress" ? progressLogs.length
                : project.notes ? 1 : 0;
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={infoTab === t.key}
                  className={`info-tab${infoTab === t.key && !infoCollapsed ? " active" : ""}`}
                  onClick={() => {
                    if (infoTab === t.key) setInfoCollapsed((v) => !v);
                    else { setInfoTab(t.key); setInfoCollapsed(false); }
                  }}
                >
                  <Icon name={t.icon} />
                  <span>{t.label}</span>
                  {count > 0 && <span className="info-tab-count">{count}</span>}
                </button>
              );
            })}
          </div>
          <button
            className="info-collapse-btn"
            title={infoCollapsed ? "展开项目信息" : "收起项目信息"}
            onClick={() => setInfoCollapsed((v) => !v)}
          >
            <Icon name="thin-triangle-down" />
          </button>
        </div>

        {!infoCollapsed && (
          <div className="project-info-body">
            {infoTab === "stakeholders" && (
              <StakeholderPanel
                projectId={Number(id)}
                stakeholders={stakeholders}
                onChanged={() => { load(); notify(); }}
              />
            )}
            {infoTab === "progress" && (
              <ProgressPanel
                projectId={Number(id)}
                logs={progressLogs}
                onChanged={() => { load(); notify(); }}
              />
            )}
            {infoTab === "notes" && (
              <NotesPanel project={project} onSaved={() => { load(); notify(); }} />
            )}
          </div>
        )}
      </div>

      {/* 视图切换 */}
      <div className="view-tabs">
        {(["list", "kanban", "calendar"] as const).map((v) => (
          <button key={v} className={`filter-tab${view === v ? " active" : ""}`} onClick={() => setView(v)}>
            {v === "list" ? "列表" : v === "kanban" ? "看板" : "日历"}
          </button>
        ))}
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
            <div className="task-list">
              {tasks.length === 0 ? (
                <div className="empty-state"><p>暂无任务，添加一个开始</p></div>
              ) : (
                tasks.map((t) => (
                  <div key={t.id} className={expandedId === t.id ? "task-row-selected" : ""}>
                    <TaskRow
                      task={t}
                      subtaskInfo={subtaskMap[t.id]}
                      onToggle={() => toggleTask(t)}
                      onOpen={() => setExpandedId(t.id)}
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
                tasks={tasks}
                onOpen={setExpandedId}
                onMove={(taskId, status) => api.patch(`/api/tasks/${taskId}`, { status }).then(() => { load(); notify(); })}
              />
            </div>
          )}
          {view === "calendar" && id && (
            <ProjectCalendarView
              projectId={Number(id)}
              projects={projects}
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
  );
}

function StakeholderPanel({
  projectId,
  stakeholders,
  onChanged,
}: {
  projectId: number;
  stakeholders: Stakeholder[];
  onChanged: () => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [logs, setLogs] = useState<Record<number, CommunicationLog[]>>({});
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [influence, setInfluence] = useState("medium");
  const [expectation, setExpectation] = useState("");
  const [logContent, setLogContent] = useState("");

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
    onChanged();
  };

  const addLog = async (sid: number) => {
    if (!logContent.trim()) return;
    await api.post(`/api/stakeholders/${sid}/communications`, { content: logContent.trim() });
    setLogContent("");
    loadLogs(sid);
  };

  const removeStakeholder = async (sid: number) => {
    await api.delete(`/api/stakeholders/${sid}`);
    onChanged();
  };

  return (
    <div className="info-panel">
      <div className="info-panel-head">
        <span className="info-panel-hint">
          {stakeholders.length} 位干系人
        </span>
        <button className="btn btn-sm" onClick={() => setShowAdd(!showAdd)}>
          <Icon name="add" /> 新增
        </button>
      </div>

      {showAdd && (
        <div className="info-form">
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
            <div className="timeline-item-head">
              <div>
                <strong>{s.name}</strong>
                {s.role && <span className="meta-sub"> · {s.role}</span>}
                {s.influence !== "medium" && (
                  <span className={`influence-tag ${s.influence}`}>
                    影响力{s.influence === "high" ? "高" : "低"}
                  </span>
                )}
              </div>
              <div className="timeline-item-actions">
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    if (expanded === s.id) setExpanded(null);
                    else { setExpanded(s.id); loadLogs(s.id); }
                  }}
                >
                  {expanded === s.id ? "收起" : "沟通记录"}
                </button>
                <button className="btn btn-sm danger" onClick={() => removeStakeholder(s.id)}>删除</button>
              </div>
            </div>
            {s.expectation && <p className="meta-sub block">{s.expectation}</p>}

            {expanded === s.id && (
              <div className="comm-log">
                {(logs[s.id] ?? []).length === 0 && (
                  <p className="muted">暂无沟通记录</p>
                )}
                {(logs[s.id] ?? []).map((l) => (
                  <div key={l.id} className="comm-log-item">
                    <span className="meta-sub">{l.date} </span>
                    {l.content}
                  </div>
                ))}
                <div className="comm-log-add">
                  <input
                    className="detail-input"
                    placeholder="记录一次沟通…"
                    value={logContent}
                    onChange={(e) => setLogContent(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") addLog(s.id); }}
                  />
                  <button className="btn btn-primary" onClick={() => addLog(s.id)}>记录</button>
                </div>
              </div>
            )}
          </div>
        ))
      )}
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
            <div className="date">{l.date}</div>
            <p>{l.content}</p>
          </div>
        ))
      )}
    </div>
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
    <div className="info-panel">
      <div className="info-panel-head">
        <span className="info-panel-hint">项目背景与目标</span>
        {!editing && (
          <button className="btn btn-sm" onClick={() => setEditing(true)}>
            <Icon name="edit" /> 编辑
          </button>
        )}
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
        <p className="notes-body">{notes}</p>
      ) : (
        <p className="muted">暂无备注，记录项目背景与目标</p>
      )}
    </div>
  );
}
