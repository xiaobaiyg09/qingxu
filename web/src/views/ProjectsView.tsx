import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { projectTheme } from "../projectTheme";
import { api } from "../api";
import type { Project } from "../types";
import { Icon } from "../icons/Icon";
import { ProjectIconPicker, ProjectThemePicker } from "../components/ProjectAppearance";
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
  const [progressMap, setProgressMap] = useState<Record<number, number>>({});
  const [stuckMap, setStuckMap] = useState<Record<number, boolean>>({});
  // 行内编辑的项目 id
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState<string | null>("#0090FF");
  const [editIcon, setEditIcon] = useState<Project["icon"]>("folder");
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const submitting = useRef(false);

  useEffect(() => {
    projects.forEach((p) => {
      api.get<{ percent: number }>(`/api/projects/${p.id}/progress`).then((r) =>
        setProgressMap((m) => ({ ...m, [p.id]: r.percent }))
      ).catch(() => {});
      api.get<{ stuck: boolean }>(`/api/projects/${p.id}/stuck`).then((r) =>
        setStuckMap((m) => ({ ...m, [p.id]: r.stuck }))
      ).catch(() => {});
    });
  }, [projects]);

  const visible = projects.filter((p) => (filter === "all" ? true : p.status === filter));

  const saveEdit = async (p: Project) => {
    if (!editName.trim() || submitting.current) return;
    submitting.current = true; setSaving(true); setEditError("");
    try {
      await api.patch(`/api/projects/${p.id}`, { name: editName.trim(), color: editColor, icon: editIcon });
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
        <div className="page-title breadcrumb-title"><span>项目</span><span className="breadcrumb-separator">›</span><span>全部项目</span></div>
        <div className="topbar-actions">
          <button className="action-icon" title="排序"><Icon name="sort" /></button>
          <button className="action-icon" title="更多"><Icon name="more-titlebar" /></button>
        </div>
      </div>

      <div className="task-scroll">
        <div className="projects-page-heading">
          <div className="projects-page-icon"><Icon name="folder" /></div>
          <div><h1>全部项目</h1><p>管理你的项目</p></div>
        </div>
        <div className="projects-head">
          <div className="filter-bar">
            {["active", "paused", "someday", "completed", "archived", "all"].map((s) => (
              <button key={s} className={`filter-tab${filter === s ? " active" : ""}`} onClick={() => setFilter(s)}>
                {s === "all" ? "全部" : STATUS_LABEL[s]}
              </button>
            ))}
          </div>
          <button className="btn btn-primary" onClick={startCreateProject}>
            <Icon name="add" /> 新建项目
          </button>
        </div>

        {loading ? <div role="status">项目加载中…</div> : error ? <div role="alert">项目加载失败 <button className="btn" onClick={reload}>重试</button></div> : visible.length === 0 ? (
          <EmptyState
            title="还没有项目"
            actionLabel="新建项目"
            onAction={startCreateProject}
          />
        ) : (
          <div className="project-grid">
            {visible.map((p) => (
              <div
                key={p.id}
                className={`project-card${stuckMap[p.id] ? " stuck" : ""}`}
                role={editingId === p.id ? undefined : "link"}
                tabIndex={editingId === p.id ? undefined : 0}
                onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); navigate(`/project/${p.id}`); } }}
                onClick={() => (editingId === p.id ? undefined : navigate(`/project/${p.id}`))}
              >
                {editingId === p.id ? (
                  <fieldset disabled={saving} className="project-edit-row" onClick={(e) => e.stopPropagation()}>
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
                    <ProjectIconPicker value={editIcon} onChange={setEditIcon} />
                    <ProjectThemePicker value={editColor} onChange={setEditColor} />
                    <button className="btn btn-primary" disabled={!editName.trim() || saving} onClick={() => saveEdit(p)}>{saving ? "保存中…" : "保存"}</button>
                    <button className="btn" disabled={saving} onClick={() => setEditingId(null)}>取消</button>
                    {editError && <p className="project-form-error" role="alert">{editError}</p>}
                  </fieldset>
                ) : (
                  <>
                    <div className="project-card-head">
                      <div className="project-card-title">
                        <span className="project-card-emblem" style={{ color: projectTheme(p.color)["--space-text"], background: projectTheme(p.color)["--space-color"] }}><Icon name={p.icon || "folder"} /></span>
                        <strong>{p.name}</strong>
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
                          onClick={() => { setEditingId(p.id); setEditName(p.name); setEditColor(p.color); setEditIcon(p.icon || "folder"); setEditError(""); }}
                        >
                          <Icon name="edit" />
                        </button>
                        <button
                          className="icon-action danger"
                          title="删除"
                          onClick={() => deleteProject(p)}
                        >
                          <Icon name="delete" />
                        </button>
                      </div>
                    </div>
                    {p.group_name && <div className="project-sub">{p.group_name}</div>}
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width: `${progressMap[p.id] ?? 0}%` }} />
                    </div>
                    <div className="project-card-foot">
                      <span>进度 {progressMap[p.id] ?? 0}%</span>
                      {stuckMap[p.id] && (
                        <span className="stuck-badge">
                          <Icon name="warning" /> 卡住
                        </span>
                      )}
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
