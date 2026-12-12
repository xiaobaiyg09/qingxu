import { NavLink, useLocation } from "react-router-dom";
import type { Project, Task } from "../types";
import { Icon } from "../icons/Icon";

// 左侧主侧栏（滴答结构）：
// 置顶宫格 → 智能清单（所有/收集箱/今天/明天）→ 分隔线 → 清单 → 标签 → 底部迷你月历
export function Sidebar({ projects, tasks }: { projects: Project[]; tasks: Task[] }) {
  const location = useLocation();

  // 迷你月历：本月，标记有任务的日子（含今天高亮）
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDay = new Date(year, month, 1);
  const startWeekday = (firstDay.getDay() + 6) % 7; // 周一=0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayDate = `${year}-${String(month + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const taskDates = new Set(tasks.filter((t) => t.due_date).map((t) => t.due_date!));

  const cells: (number | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const inboxCount = tasks.filter((t) => !t.project_id && t.status !== "done").length;
  const todayCount = tasks.filter((t) => t.due_date === todayDate && t.status !== "done").length;

  // 本周 = 自然周（周一至周日），与后端 weekRange / PRD R9 一致
  const dayOfWeek = (now.getDay() + 6) % 7; // 周一=0
  const monday = new Date(now);
  monday.setDate(now.getDate() - dayOfWeek);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const weekStart = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
  const weekEnd = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, "0")}-${String(sunday.getDate()).padStart(2, "0")}`;
  const weekCount = tasks.filter((t) => t.due_date && t.due_date >= weekStart && t.due_date <= weekEnd).length;

  const smartItems = [
    { to: "/all", label: "所有", icon: "all-list", count: tasks.filter((t) => t.parent_id === null).length },
    { to: "/inbox", label: "收集箱", icon: "inbox-list", count: inboxCount },
    { to: "/today", label: "今天", icon: "today-list", count: todayCount },
    { to: "/week", label: "本周", icon: "tomorrow-list", count: weekCount },
  ];

  const activeProjects = projects.filter((p) => p.status === "active");

  return (
    <aside className="sidebar">
      {/* 置顶清单宫格 */}
      <div className="pin-area">
        <div className="pinned-grid">
          {activeProjects.slice(0, 8).map((p) => (
            <NavLink key={p.id} to={`/project/${p.id}`} className="pinned-item" title={p.name}>
              <span className="pinned-icon">
                <Icon name="custom-smart-list" />
              </span>
              <span className="pinned-label">{p.name}</span>
            </NavLink>
          ))}
        </div>
      </div>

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

        {/* 清单（项目） */}
        <div className="sidebar-section">
          <div className="sidebar-section-title">清单</div>
          <NavLink to="/projects" className={({ isActive }) => `sidebar-item${isActive ? " active" : ""}`}>
            <span className="item-icon">
              <Icon name="folder" />
            </span>
            <span className="item-label">全部项目</span>
          </NavLink>
          {activeProjects.map((p) => (
            <NavLink
              key={p.id}
              to={`/project/${p.id}`}
              className={({ isActive }) => `sidebar-item${isActive ? " active" : ""}`}
            >
              <span className="item-icon">
                <Icon name="normal-list" />
              </span>
              <span className="item-label">{p.name}</span>
              <span className="item-color-dot" style={{ background: p.color || "#4772fa" }} />
            </NavLink>
          ))}
          <NavLink to="/projects" className="sidebar-add">
            <Icon name="add" />
            添加清单
          </NavLink>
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

      {/* 底部迷你月历 */}
      <div className="mini-calendar">
        <div className="mini-cal-header">
          {["一", "二", "三", "四", "五", "六", "日"].map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        {Array.from({ length: Math.ceil(cells.length / 7) }, (_, row) => (
          <div key={row} className="mini-cal-row">
            {cells.slice(row * 7, row * 7 + 7).map((d, i) => {
              if (d == null) return <span key={`e${i}`} style={{ width: 28, height: 28 }} />;
              const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
              const isToday = ds === todayDate;
              const hasTask = taskDates.has(ds);
              return (
                <div key={d} className={`mini-cal-day${isToday ? " today" : ""}`}>
                  <span className="day-num">{d}</span>
                  {hasTask && !isToday && <span className="task-dot" />}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </aside>
  );
}
