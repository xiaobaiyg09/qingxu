import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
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

const COLOR_CHOICES = ["#4772fa", "#e13e39", "#faa80c", "#0cce9c", "#9b59b6", "#3498db"];

export function ProjectsView({ projects, reload }: { projects: Project[]; reload: () => void }) {
  const navigate = useNavigate();
  const { sidebarCollapsed, toggleSidebar } = useLayout();
  const [filter, setFilter] = useState("active");
  const [progressMap, setProgressMap] = useState<Record<number, number>>({});
  const [stuckMap, setStuckMap] = useState<Record<number, boolean>>({});
  // 行内快速新建（不用模态框）
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLOR_CHOICES[0]);
  // 行内编辑的项目 id
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState(COLOR_CHOICES[0]);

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

  const createProject = async () => {
    if (!name.trim()) return;
    await api.post("/api/projects", { name: name.trim(), color });
    setName("");
    setColor(COLOR_CHOICES[0]);
    setAdding(false);
    reload();
  };

  const saveEdit = async (p: Project) => {
    if (!editName.trim()) return;
    await api.patch(`/api/projects/${p.id}`, { name: editName.trim(), color: editColor });
    setEditingId(null);
    reload();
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
          <button className="btn btn-primary" onClick={() => setAdding(true)}>
            <Icon name="add" /> 新建项目
          </button>
        </div>

        {/* 行内快速新建 */}
        {adding && (
          <div className="quick-add-bar" style={{ marginBottom: 12 }}>
            <span className="add-icon"><Icon name="add-kanban-task" /></span>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") createProject();
                if (e.key === "Escape") setAdding(false);
              }}
              placeholder="项目名称"
            />
            <div className="quick-color-row">
              {COLOR_CHOICES.map((c) => (
                <button
                  key={c}
                  className={`color-chip${color === c ? " on" : ""}`}
                  style={{ background: c }}
                  onClick={() => setColor(c)}
                  aria-label={`颜色 ${c}`}
                />
              ))}
            </div>
            <button className="btn btn-primary" onClick={createProject}>创建</button>
          </div>
        )}

        {visible.length === 0 ? (
          <EmptyState
            title="还没有项目"
            actionLabel="新建项目"
            onAction={() => setAdding(true)}
          />
        ) : (
          <div className="project-grid">
            {visible.map((p) => (
              <div
                key={p.id}
                className={`project-card${stuckMap[p.id] ? " stuck" : ""}`}
                onClick={() => (editingId === p.id ? undefined : navigate(`/project/${p.id}`))}
              >
                {editingId === p.id ? (
                  <div className="project-edit-row" onClick={(e) => e.stopPropagation()}>
                    <input
                      className="detail-input"
                      autoFocus
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveEdit(p);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                    />
                    <div className="quick-color-row">
                      {COLOR_CHOICES.map((c) => (
                        <button
                          key={c}
                          className={`color-chip${editColor === c ? " on" : ""}`}
                          style={{ background: c }}
                          onClick={() => setEditColor(c)}
                          aria-label={`颜色 ${c}`}
                        />
                      ))}
                    </div>
                    <button className="btn btn-primary" onClick={() => saveEdit(p)}>保存</button>
                    <button className="btn" onClick={() => setEditingId(null)}>取消</button>
                  </div>
                ) : (
                  <>
                    <div className="project-card-head">
                      <div className="project-card-title">
                        <span className="dot" style={{ background: p.color || "#94a3b8" }} />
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
                          onClick={() => { setEditingId(p.id); setEditName(p.name); setEditColor(p.color || COLOR_CHOICES[0]); }}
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
