import { ProjectCreateForm } from "./ProjectCreateForm";
import { ListForm } from "./ListForm";
import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { api } from "../api";
import type { Project, Tag, Task } from "../types";
import { Icon } from "../icons/Icon";
import { useLayout } from "./LayoutContext";
import { scheduleRangeIncludesDate, scheduleRangeOverlaps } from "../scheduleRange";

// 左侧主侧栏：收集 → 执行 → 组织 → 浏览
export function Sidebar({
  projects,
  tasks,
  tags,
  onTagsChanged,
  onProjectsChanged,
  onListDeleted,
}: {
  projects: Project[];
  tasks: Task[];
  tags: Tag[];
  onTagsChanged: () => void | Promise<void>;
  onProjectsChanged?: () => void;
  onListDeleted?: (id: number) => void;
}) {
  const { sidebarCollapsed, toggleSidebar, creatingProject, startCreateProject } = useLayout();
  const location = useLocation();
  const activeId = /^\/project\/(\d+)$/.exec(location.pathname)?.[1];
  const activeProject = projects.find((project) => String(project.id) === activeId);
  const [addingTag, setAddingTag] = useState(false);
  const [newTag, setNewTag] = useState("");
  // feat-006 S-03：清单行内表单状态（新建与编辑共用）
  const [listForm, setListForm] = useState<{ open: boolean; editing: number | null; name: string; icon: Project["icon"]; color: string | null }>({
    open: false, editing: null, name: "", icon: "folder", color: "#0090FF",
  });
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const todayDate = `${year}-${String(month + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const inboxCount = tasks.filter((t) => !t.project_id && t.status !== "done").length;
  const todayCount = tasks.filter((t) => scheduleRangeIncludesDate(t, todayDate) && t.status !== "done").length;

  // 本周 = 自然周（周一至周日），与后端 weekRange / PRD R9 一致
  const dayOfWeek = (now.getDay() + 6) % 7; // 周一=0
  const monday = new Date(now);
  monday.setDate(now.getDate() - dayOfWeek);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const weekStart = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
  const weekEnd = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, "0")}-${String(sunday.getDate()).padStart(2, "0")}`;
  const weekCount = tasks.filter(
    (t) => scheduleRangeOverlaps(t, weekStart, weekEnd) && t.status !== "done"
  ).length;

  const smartItems = [
    { to: "/inbox", label: "收集箱", icon: "inbox-list", count: inboxCount },
  ];
  const executionItems = [
    { to: "/today", label: "今天", icon: "today-list", count: todayCount },
    { to: "/week", label: "本周", icon: "tomorrow-list", count: weekCount },
    { to: "/calendar", label: "日历", icon: "today-icon-12" },
  ];
  const allCount = tasks.filter((t) => t.parent_id === null && t.status !== "done").length;

  // 侧栏只展示「需要关注」的项目：手动星标 + 卡住（活跃但无下一步行动）
  // feat-006 S-03：清单不参与关注筛选（PRD C5）
  const focusedProjects = projects.filter(
    (p) => p.kind === "project" && p.status === "active" && (p.pinned === 1 || p.stuck === true)
  );

  // feat-006 S-03：清单分区数据（PRD C5：全显、不折叠）
  const lists = projects.filter((p) => p.kind === "list");

  const addTag = async () => {
    const name = newTag.trim();
    if (!name) return;
    await api.post<Tag>("/api/tags", { name });
    setNewTag("");
    setAddingTag(false);
    await onTagsChanged();
  };

  const deleteTag = async (tag: Tag) => {
    if (!window.confirm(`删除标签“${tag.name}”？所有任务将解除此标签，任务不会被删除。`)) return;
    await api.delete(`/api/tags/${tag.id}`);
    await onTagsChanged();
  };

  // feat-006 S-03：删除清单——级联删除其下任务（PRD R4，与项目删除一致）
  const deleteList = async (list: Project) => {
    if (!window.confirm(`确定删除清单「${list.name}」？其下任务将一并删除。`)) return;
    await api.delete(`/api/projects/${list.id}`);
    onProjectsChanged?.();
    setListForm((form) => form.editing === list.id ? { ...form, open: false } : form);
    onListDeleted?.(list.id);
  };

  return (
    <aside className={`sidebar${listForm.open ? " editing-list" : ""}`}>
      <div className="sidebar-chrome">
        <span className="sidebar-workspace-name">{activeProject?.name || "我的工作台"}</span>
        <button
          className="sidebar-collapse-btn"
          title={sidebarCollapsed ? "展开侧栏" : "收起侧栏"}
          onClick={toggleSidebar}
        >
          <Icon name={sidebarCollapsed ? "sidebar-expand" : "sidebar-collapse"} />
        </button>
      </div>
      {creatingProject ? <ProjectCreateForm onCreated={() => onProjectsChanged?.()} /> : <div className="sidebar-scroll">
        {/* 浏览 */}
        <div className="sidebar-section">
          <div className="sidebar-section-title focused-projects-title">浏览</div>
          <NavLink aria-label="所有任务" to="/all" className={({ isActive }) => `sidebar-item${isActive ? " active" : ""}`}>
            <span className="item-icon"><Icon name="all-list" /></span>
            <span className="item-label">所有任务</span>
            {allCount > 0 && <span className="item-count">{allCount}</span>}
          </NavLink>
        </div>

        <div className="sidebar-divider" />

        {/* 收集 */}
        <div className="sidebar-section">
          <div className="sidebar-section-title focused-projects-title">收集</div>
          {smartItems.map((item) => (
            <NavLink
              key={item.to}
              aria-label={item.label}
              to={item.to}
              className={({ isActive }) => `sidebar-item${isActive ? " active" : ""}`}
            >
              <span className="item-icon">
                <Icon name={item.icon} />
              </span>
              <span className="item-label">{item.label}</span>
              {item.count != null && item.count > 0 && <span className="item-count">{item.count}</span>}
            </NavLink>
          ))}
        </div>

        <div className="sidebar-divider" />

        {/* 执行 */}
        <div className="sidebar-section">
          <div className="sidebar-section-title focused-projects-title">执行</div>
          {executionItems.map((item) => (
            <NavLink key={item.to} aria-label={item.label} to={item.to} className={({ isActive }) => `sidebar-item${isActive ? " active" : ""}`}>
              <span className="item-icon"><Icon name={item.icon} /></span>
              <span className="item-label">{item.label}</span>
              {item.count != null && item.count > 0 && <span className="item-count">{item.count}</span>}
            </NavLink>
          ))}
        </div>

        <div className="sidebar-divider" />

        {/* 组织：项目、清单 */}
        <div className="sidebar-section">
          <div className="sidebar-section-title focused-projects-title">组织</div>
          <div className="sidebar-project-heading"><NavLink aria-label="全部项目" to="/projects" className={({ isActive }) => `sidebar-item${isActive ? " active" : ""}`}>
            <span className="item-icon">
              <Icon name="folder" />
            </span>
            <span className="item-label">全部项目</span>
          </NavLink><button className="sidebar-project-add" aria-label="新建项目" title="新建项目" onClick={startCreateProject}><Icon name="add-small" /></button></div>
          <div className="sidebar-section-title focused-projects-title">关注项目</div>
          {focusedProjects.map((p) => (
            <NavLink
              key={p.id}
              aria-label={p.name}
              to={`/project/${p.id}`}
              className={({ isActive }) => `sidebar-item${isActive ? " active" : ""}`}
            >
              <span className="item-icon">
                <Icon name={p.icon || "folder"} />
              </span>
              <span className="item-label">{p.name}</span>
              {p.stuck === true && (
                <span className="item-warn" title="卡住：活跃项目缺少下一步行动">
                  <Icon name="warning" />
                </span>
              )}
              {p.pinned === 1 && (
                <span className="item-star" title="已标记关注">
                  <Icon name="think-star" />
                </span>
              )}
              <span className="item-color-dot" style={{ background: p.color || "#4772fa" }} />
            </NavLink>
          ))}
          {focusedProjects.length === 0 && <div className="sidebar-project-empty">暂无关注项目</div>}
          <div className="sidebar-section-title sidebar-list-title">
            <span className="sidebar-section-label">清单</span>
            <button className="sidebar-title-add" title="新建清单" aria-label="新建清单" onClick={() => setListForm({ open: true, editing: null, name: "", icon: "folder", color: "#0090FF" })}>
              <Icon name="add-small" />
            </button>
          </div>
          {listForm.open && <ListForm key={listForm.editing ?? "new"} initial={listForm} onCancel={() => setListForm((f) => ({ ...f, open: false }))} onSaved={() => { setListForm((f) => ({ ...f, open: false })); onProjectsChanged?.(); }} />}
          {lists.map((l) => (
            <div key={l.id} className="sidebar-list-row">
              <NavLink aria-label={l.name} to={`/list/${l.id}`} className={({ isActive }) => `sidebar-item sidebar-list-item${isActive ? " active" : ""}`}>
                <span className="item-icon"><Icon name={l.icon || "folder"} /></span>
                <span className="item-label">{l.name}</span>
                <span className="item-color-dot" style={{ background: l.color || "#4772fa" }} />
              </NavLink>
              <div className="list-row-actions">
                <button className="sidebar-list-action" title="编辑清单" aria-label="编辑清单" onClick={() => setListForm({ open: true, editing: l.id, name: l.name, icon: l.icon || "folder", color: l.color || "#0090FF" })}><Icon name="edit" /></button>
                <button className="sidebar-list-action" title="删除清单" aria-label="删除清单" onClick={() => deleteList(l)}><Icon name="delete" /></button>
              </div>
            </div>
          ))}
          {lists.length === 0 && !listForm.open && <div className="sidebar-project-empty">暂无清单</div>}
        </div>

        {/* 标签 */}
        <div className="sidebar-section">
          <div className="sidebar-section-title sidebar-tag-title">
            <button className="sidebar-section-label" onClick={() => setAddingTag(true)}>标签</button>
            <button className="sidebar-title-add" title="新增标签" aria-label="新增标签" onClick={() => setAddingTag(true)}>
              <Icon name="add-small" />
            </button>
          </div>
          {addingTag && (
            <div className="sidebar-tag-add">
              <Icon name="tag" />
              <input value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => {
                if (e.key === "Enter") addTag();
                if (e.key === "Escape") { setNewTag(""); setAddingTag(false); }
              }} onBlur={() => { if (!newTag.trim()) setAddingTag(false); }} placeholder="标签名称" aria-label="标签名称" autoFocus />
            </div>
          )}
          {tags.map((tag) => (
            <div className="sidebar-tag-row" key={tag.id}>
              <NavLink aria-label={tag.name} to={`/tag/${tag.id}`} className={({ isActive }) => `sidebar-item sidebar-tag-item${isActive ? " active" : ""}`}>
                <span className="item-icon"><Icon name="tag" /></span>
                <span className="item-label">{tag.name}</span>
              </NavLink>
              <button className="sidebar-tag-delete" title={`删除标签“${tag.name}”`} aria-label={`删除标签“${tag.name}”`} onClick={() => deleteTag(tag)}><Icon name="delete" /></button>
            </div>
          ))}
          {!addingTag && tags.length === 0 && <div className="sidebar-tag-empty">暂无标签</div>}
        </div>

      </div>}

    </aside>
  );
}
