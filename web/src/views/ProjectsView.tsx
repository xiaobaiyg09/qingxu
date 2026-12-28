import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { projectTheme } from "../projectTheme";
import { api } from "../api";
import type { Project } from "../types";
import { Icon } from "../icons/Icon";
import { EmptyState } from "../components/EmptyState";
import { useLayout } from "../components/LayoutContext";

const STATUS_LABEL: Record<string, string> = {
  active: "活跃",
  paused: "暂停",
  someday: "Someday",
  completed: "已完成",
  archived: "归档",
};

export function ProjectsView({ projects, reload, loading = false, error = false }: { projects: Project[]; reload: () => void; loading?: boolean; error?: boolean }) {
  const navigate = useNavigate();
  const { sidebarCollapsed, toggleSidebar, startCreateProject } = useLayout();
  const [filter, setFilter] = useState("all");
  const [groups, setGroups] = useState<Array<{id:number;name:string;sort_order:number}>>([]);
  const [groupTab, setGroupTab] = useState<number | "all" | "ungrouped">("all");
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [orderError, setOrderError] = useState("");
  const [progressMap, setProgressMap] = useState<Record<number, number>>({});
  const [stuckMap, setStuckMap] = useState<Record<number, boolean>>({});
  // 行内编辑的项目 id
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editGroupId, setEditGroupId] = useState("");
  const [editPriority, setEditPriority] = useState(3);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const submitting = useRef(false);

  useEffect(() => {
    projects.filter((p) => p.kind === "project").forEach((p) => {
      api.get<{ percent: number }>(`/api/projects/${p.id}/progress`).then((r) =>
        setProgressMap((m) => ({ ...m, [p.id]: r.percent }))
      ).catch(() => {});
      api.get<{ stuck: boolean }>(`/api/projects/${p.id}/stuck`).then((r) =>
        setStuckMap((m) => ({ ...m, [p.id]: r.stuck }))
      ).catch(() => {});
    });
  }, [projects]);

  useEffect(() => { api.get<typeof groups>("/api/project-groups").then(setGroups).catch(() => setGroups([])); }, [projects]);
  const visible = projects.filter((p) => p.kind === "project" && (filter === "all" || p.status === filter) && (groupTab === "all" || (groupTab === "ungrouped" ? p.group_id == null : p.group_id === groupTab))).sort((a,b) => (a.sort_order ?? 0)-(b.sort_order ?? 0) || a.id-b.id);
  const reorder = async (targetId: number) => {
    if (draggingId == null || draggingId === targetId || filter !== "all" || groupTab !== "all") return;
    const old = visible;
    const from = old.findIndex(p => p.id === draggingId); const to = old.findIndex(p => p.id === targetId);
    const next = [...old]; const [moved] = next.splice(from,1); next.splice(to,0,moved);
    try { await api.put("/api/projects/order", { project_ids: next.map(p => p.id) }); setOrderError(""); reload(); }
    catch { setOrderError("排序未保存，已恢复原顺序。请重试。"); }
    finally { setDraggingId(null); }
  };

  const saveEdit = async (p: Project) => {
    if (!editName.trim() || submitting.current) return;
    submitting.current = true; setSaving(true); setEditError("");
    try {
      await api.patch(`/api/projects/${p.id}`, { name: editName.trim(), group_id: editGroupId ? Number(editGroupId) : null, priority: editPriority });
      setEditingId(null); reload();
    } catch { setEditError("保存失败，请重试。已保留你的输入。"); }
    finally { submitting.current = false; setSaving(false); }
  };

  const togglePin = async (p: Project) => {
    await api.patch(`/api/projects/${p.id}`, { pinned: p.pinned === 1 ? 0 : 1 });
    reload();
  };

  const deleteProject = async (p: Project) => {
    if (!confirm(`确定删除项目「${p.name}」？其下任务与记录将一并删除。`)) return;
    await api.delete(`/api/projects/${p.id}`);
    reload();
  };

  return (
    <div className="projects-view">
      {/* 顶部工具栏（滴答 tl-bar） */}
      <div className="topbar">
        <button
          className="collapse-btn"
          title={sidebarCollapsed ? "展开侧栏" : "收起侧栏"}
          onClick={toggleSidebar}
        >
          <Icon name={sidebarCollapsed ? "sidebar-expand" : "sidebar-collapse"} />
        </button>
      </div>

      <div className="task-scroll">
        <div className="projects-page-heading">
          <div className="projects-page-icon"><Icon name="folder" /></div>
          <div><h1>全部项目</h1><p>管理你的项目</p></div>
        </div>
        <div className="projects-head">
          <div className="filter-section"><span>项目状态</span><div className="filter-bar">
            {["all", "active", "paused", "someday", "completed", "archived"].map((s) => (
              <button key={s} className={`filter-tab${filter === s ? " active" : ""}`} onClick={() => setFilter(s)}>
                {s === "all" ? "全部" : STATUS_LABEL[s]}
              </button>
            ))}
          </div></div>

          <div className="filter-section"><span>项目分组</span><div className="filter-bar project-group-tabs" role="tablist" aria-label="项目分组">
            <button role="tab" aria-selected={groupTab === "all"} className={`filter-tab${groupTab === "all" ? " active" : ""}`} onClick={() => setGroupTab("all")}>全部</button>
            {groups.map(group => <button role="tab" aria-selected={groupTab === group.id} key={group.id} className={`filter-tab${groupTab === group.id ? " active" : ""}`} onClick={() => setGroupTab(group.id)}>{group.name}</button>)}
            <button role="tab" aria-selected={groupTab === "ungrouped"} className={`filter-tab${groupTab === "ungrouped" ? " active" : ""}`} onClick={() => setGroupTab("ungrouped")}>未分组</button>
          </div></div>
        </div>
        {orderError && <p role="alert" className="projects-order-error">{orderError}</p>}

        {loading ? <div role="status">项目加载中…</div> : error ? <div role="alert">项目加载失败 <button className="btn" onClick={reload}>重试</button></div> : visible.length === 0 ? (
          <EmptyState
            title="还没有项目"
            actionLabel="新建项目"
            onAction={startCreateProject}
          />
        ) : (
          <div className="project-groups">
                {visible.map((p) => (
                  <div
                    key={p.id}
                    className={`project-row${stuckMap[p.id] ? " stuck" : ""}`}
                    draggable={filter === "all" && groupTab === "all" && editingId !== p.id}
                    onDragStart={() => setDraggingId(p.id)} onDragOver={event => event.preventDefault()} onDrop={() => reorder(p.id)}
                    role={editingId === p.id ? undefined : "link"}
                    tabIndex={editingId === p.id ? undefined : 0}
                    onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); navigate(`/project/${p.id}`); } }}
                    onClick={() => (editingId === p.id ? undefined : navigate(`/project/${p.id}`))}
                  >
                    {editingId === p.id ? (
                      <fieldset disabled={saving} className="project-edit-row" onClick={(e) => e.stopPropagation()}>
                        <span className="project-card-emblem" style={{ color: projectTheme(p.color)["--space-text"], background: projectTheme(p.color)["--space-color"] }}><Icon name={p.icon || "folder"} /></span>
                        <label className="project-edit-field"><span>项目名称</span>
                        <input
                          className="detail-input"
                          aria-label="项目名称"
                          disabled={saving}
                          autoFocus
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveEdit(p);
                            if (e.key === "Escape" && !saving) setEditingId(null);
                          }}
                        />
                        </label>
                        <label className="project-edit-field"><span>所属分组</span>
                        <select className="detail-input" aria-label="分组" value={editGroupId} onChange={e => setEditGroupId(e.target.value)}><option value="">未分组</option>{groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}</select>
                        </label>
                        <label className="project-edit-field"><span>优先级</span><select className="detail-input" aria-label="优先级" value={editPriority} onChange={e => setEditPriority(Number(e.target.value))}>{[1,2,3,4,5].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
                        <div className="project-edit-actions">
                        <button className="btn" disabled={saving} onClick={() => setEditingId(null)}>取消</button>
                        <button className="btn btn-primary" disabled={!editName.trim() || saving} onClick={() => saveEdit(p)}>{saving ? "保存中…" : "保存"}</button>
                        </div>

                        {editError && <p className="project-form-error" role="alert">{editError}</p>}
                      </fieldset>
                    ) : (
                      <>
                        <div className="project-row-main">
                          <div className="project-row-title">
                            <span className="project-card-emblem" style={{ color: projectTheme(p.color)["--space-text"], background: projectTheme(p.color)["--space-color"] }}><Icon name={p.icon || "folder"} /></span>
                            <strong>{p.name}</strong>
                          </div>
                          <div className="project-row-info">
                            <span className="project-priority">P{p.priority ?? 3}</span><span>进度 {progressMap[p.id] ?? 0}%</span>
                            {stuckMap[p.id] && <span className="stuck-badge"><Icon name="warning" /> 卡住</span>}
                            {p.status !== "active" && <span className="project-row-status">{STATUS_LABEL[p.status]}</span>}
                          </div>
                          <div className="project-card-actions" onClick={(e) => e.stopPropagation()}>
                            <button
                              className={`icon-action${p.pinned === 1 ? " on" : ""}`}
                              title={p.pinned === 1 ? "取消关注标记" : "标记关注（显示在侧栏）"}
                              onClick={() => togglePin(p)}
                            >
                              <Icon name="think-star" />
                            </button>
                            <button
                              className="icon-action"
                              title="编辑"
                              onClick={() => { setEditingId(p.id); setEditName(p.name); setEditGroupId(p.group_id == null ? "" : String(p.group_id)); setEditPriority(p.priority ?? 3); setEditError(""); }}
                            >
                              <Icon name="edit" />
                            </button>
                            <div className="project-row-menu-wrap">
                              <button className="icon-action" aria-label={`项目操作：${p.name}`} aria-haspopup="menu" aria-expanded={openMenuId === p.id} title="更多操作" onClick={() => setOpenMenuId(openMenuId === p.id ? null : p.id)}><Icon name="more-for-task" /></button>
                              {openMenuId === p.id && <div className="project-row-menu" role="menu"><button role="menuitem" className="danger" onClick={() => { setOpenMenuId(null); deleteProject(p); }}><Icon name="delete" />删除项目</button></div>}
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                ))}
          </div>
        )}
      </div>
    </div>
  );
}
