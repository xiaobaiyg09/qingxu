import { ProjectCreateForm } from "./ProjectCreateForm";
import { NavLink, useLocation } from "react-router-dom";
import type { Project, Tag, Task } from "../types";
import { Icon } from "../icons/Icon";
import { useLayout } from "./LayoutContext";

// 左侧主侧栏：收集 → 执行 → 组织 → 浏览
export function Sidebar({
  projects,
  tasks,
  onProjectsChanged,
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
  const inboxCount = tasks.filter((t) => t.gtd_state === "inbox" && t.parent_id === null && t.status !== "done").length;

  const smartItems = [
    { to: "/inbox", label: "收集箱", icon: "inbox-list", count: inboxCount },
  ];
  const executionItems: Array<{to:string;label:string;icon:string}> = [
    { to: "/action", label: "下一步行动", icon: "all-list" },
    { to: "/waiting", label: "等待", icon: "all-list" },
    { to: "/reference", label: "参考", icon: "all-list" },
    { to: "/someday", label: "将来也许", icon: "all-list" },
  ];
  const allCount = tasks.filter((t) => t.parent_id === null && t.status !== "done").length;

  // 侧栏只展示「需要关注」的项目：手动星标 + 卡住（活跃但无下一步行动）
  // feat-006 S-03：清单不参与关注筛选（PRD C5）
  const focusedProjects = projects.filter(
    (p) => p.kind === "project" && p.status === "active" && (p.pinned === 1 || p.stuck === true)
  );

  return (
    <aside className="sidebar">
      <div className="sidebar-chrome">
        {!activeProject && <img className="sidebar-brand-mark" src="/brand/mark-mono.svg?v=cards" alt="" width="24" height="24" />}
        <span className="sidebar-workspace-name">{activeProject?.name || "轻序"}</span>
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
            <NavLink key={item.to} aria-label={item.label} to={item.to} className={({ isActive }) => `sidebar-item${isActive || (item.to === "/action" && ["/today", "/week", "/calendar"].includes(location.pathname)) ? " active" : ""}`}>
              <span className="item-icon"><Icon name={item.icon} /></span>
              <span className="item-label">{item.label}</span>
            </NavLink>
          ))}
        </div>

        <div className="sidebar-divider" />

        {/* 组织：项目 */}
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
        </div>

      </div>}
      <div className="sidebar-footer">
        <NavLink to="/settings" className={({ isActive }) => "sidebar-settings" + (isActive ? " is-active" : "")} aria-label="设置" title="设置">
          <span className="sidebar-settings-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M4 7.5h16M4 16.5h16" opacity=".65" /><circle className="settings-slider-top" cx="9" cy="7.5" r="2.75" /><circle className="settings-slider-bottom" cx="15" cy="16.5" r="2.75" /></svg></span>
          <span className="sidebar-settings-label">设置</span>
          <span className="sidebar-settings-indicator" aria-hidden="true" />
        </NavLink>
      </div>
    </aside>
  );
}
