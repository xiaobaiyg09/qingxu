import { NavLink } from "react-router-dom";
import type { Project, Task } from "../types";
import { Icon } from "../icons/Icon";
import { scheduleRangeIncludesDate, scheduleRangeOverlaps } from "../scheduleRange";

// 左侧主侧栏（滴答结构）：
// 智能清单（所有/收集箱/今天/明天）→ 分隔线 → 项目（需关注）→ 标签
export function Sidebar({ projects, tasks }: { projects: Project[]; tasks: Task[] }) {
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
    { to: "/all", label: "所有", icon: "all-list", count: tasks.filter((t) => t.parent_id === null).length },
    { to: "/inbox", label: "收集箱", icon: "inbox-list", count: inboxCount },
    { to: "/today", label: "今天", icon: "today-list", count: todayCount },
    { to: "/week", label: "本周", icon: "tomorrow-list", count: weekCount },
  ];

  // 侧栏只展示「需要关注」的项目：手动星标 + 卡住（活跃但无下一步行动）
  const focusedProjects = projects.filter(
    (p) => p.status === "active" && (p.pinned === 1 || p.stuck === true)
  );

  return (
    <aside className="sidebar">
      <div className="sidebar-scroll">
        {/* 智能清单 */}
        <div className="sidebar-section">
          {smartItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `sidebar-item${isActive ? " active" : ""}`}
            >
              <span className="item-icon">
                <Icon name={item.icon} />
              </span>
              <span className="item-label">{item.label}</span>
              {item.count > 0 && <span className="item-count">{item.count}</span>}
            </NavLink>
          ))}
        </div>

        <div className="sidebar-divider" />

        {/* 项目：只列出需要关注的（星标 / 卡住） */}
        <div className="sidebar-section">
          <div className="sidebar-section-title">项目</div>
          <NavLink to="/projects" className={({ isActive }) => `sidebar-item${isActive ? " active" : ""}`}>
            <span className="item-icon">
              <Icon name="folder" />
            </span>
            <span className="item-label">全部项目</span>
          </NavLink>
          {focusedProjects.map((p) => (
            <NavLink
              key={p.id}
              to={`/project/${p.id}`}
              className={({ isActive }) => `sidebar-item${isActive ? " active" : ""}`}
            >
              <span className="item-icon">
                <Icon name="normal-list" />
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
        </div>

        {/* 标签 */}
        <div className="sidebar-section">
          <div className="sidebar-section-title">标签</div>
          <div className="sidebar-item">
            <span className="item-icon">
              <Icon name="tag" />
            </span>
            <span className="item-label" style={{ color: "var(--dida-grey-40)" }}>按标签查看</span>
          </div>
        </div>
      </div>

    </aside>
  );
}
