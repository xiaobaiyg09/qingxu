import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import type { Project } from "../types";
import { Icon } from "../icons/Icon";
import { EmptyState } from "../components/EmptyState";

const STATUS_LABEL: Record<string, string> = {
  active: "活跃",
  paused: "暂停",
  someday: "Someday",
  completed: "已完成",
  archived: "归档",
};

export function ProjectsView({ projects, reload }: { projects: Project[]; reload: () => void }) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState("active");
  const [progressMap, setProgressMap] = useState<Record<number, number>>({});
  const [stuckMap, setStuckMap] = useState<Record<number, boolean>>({});
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#3b82f6");
  const [editingProject, setEditingProject] = useState<Project | null>(null);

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
    setShowModal(false);
    reload();
  };

  const saveEdit = async () => {
    if (!editingProject || !name.trim()) return;
    await api.patch(`/api/projects/${editingProject.id}`, { name: name.trim(), color });
    setName("");
    setEditingProject(null);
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
        <button className="collapse-btn" title="收起侧栏">
          <Icon name="sidebar-collapse" />
        </button>
        <div className="page-title">项目</div>
        <div className="topbar-actions">
          <button className="action-icon" title="排序"><Icon name="sort" /></button>
          <button className="action-icon" title="更多"><Icon name="more-titlebar" /></button>
        </div>
      </div>

      <div className="task-scroll">
        <div className="projects-head">
          <div className="filter-bar">
            {["active", "paused", "someday", "completed", "archived", "all"].map((s) => (
              <button key={s} className={`filter-tab${filter === s ? " active" : ""}`} onClick={() => setFilter(s)}>
                {s === "all" ? "全部" : STATUS_LABEL[s]}
              </button>
            ))}
          </div>
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>新建项目</button>
        </div>

        {visible.length === 0 ? (
          <EmptyState title="还没有项目" actionLabel="新建项目" onAction={() => setShowModal(true)} />
        ) : (
          <div className="project-grid">
            {visible.map((p) => (
              <div
                key={p.id}
                className={`project-card${stuckMap[p.id] ? " stuck" : ""}`}
                onClick={() => navigate(`/project/${p.id}`)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="dot" style={{ width: 12, height: 12, borderRadius: "50%", background: p.color || "#94a3b8" }} />
                    <strong>{p.name}</strong>
                  </div>
                  <div style={{ display: "flex", gap: 4 }} onClick={(e) => e.stopPropagation()}>
                    <button className="btn" style={{ padding: "2px 8px", fontSize: 12 }} onClick={() => { setEditingProject(p); setName(p.name); setColor(p.color || "#3b82f6"); }}>编辑</button>
                    <button className="btn" style={{ padding: "2px 8px", fontSize: 12, color: "var(--dida-dark-red)" }} onClick={() => deleteProject(p)}>删除</button>
                  </div>
                </div>
                {p.group_name && <div style={{ fontSize: 12, color: "var(--dida-grey-40)" }}>{p.group_name}</div>}
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${progressMap[p.id] ?? 0}%` }} />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 12, color: "var(--dida-grey-40)" }}>
                  <span>进度 {progressMap[p.id] ?? 0}%</span>
                  {stuckMap[p.id] && <span className="stuck-badge">⚠ 卡住</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>新建项目</h2>
            <div className="form-field">
              <label>名称</label>
              <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </div>
            <div className="form-field">
              <label>颜色</label>
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowModal(false)}>取消</button>
              <button className="btn btn-primary" onClick={createProject}>保存</button>
            </div>
          </div>
        </div>
      )}
      {editingProject && (
        <div className="modal-overlay" onClick={() => setEditingProject(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>编辑项目</h2>
            <div className="form-field">
              <label>名称</label>
              <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </div>
            <div className="form-field">
              <label>颜色</label>
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setEditingProject(null)}>取消</button>
              <button className="btn btn-primary" onClick={saveEdit}>保存</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
