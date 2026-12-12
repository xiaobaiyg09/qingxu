import { useEffect, useState } from "react";
import { Routes, Route, NavLink } from "react-router-dom";
import { api } from "./api";
import type { Project } from "./types";
import { ListView } from "./views/ListView";
import { ProjectsView } from "./views/ProjectsView";
import { ProjectDetailView } from "./views/ProjectDetailView";

export function App() {
  const [projects, setProjects] = useState<Project[]>([]);

  const loadProjects = () => {
    api.get<Project[]>("/api/projects").then(setProjects).catch(() => {});
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const navItems = [
    { to: "/inbox", label: "收件箱" },
    { to: "/today", label: "今天" },
    { to: "/week", label: "本周" },
    { to: "/all", label: "全部" },
  ];

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-header">任务管理</div>
        <div className="sidebar-section">
          <div className="sidebar-label">智能清单</div>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
            >
              {item.label}
            </NavLink>
          ))}
        </div>
        <div className="sidebar-section">
          <div className="sidebar-label">项目</div>
          <NavLink to="/projects" className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}>
            全部项目
          </NavLink>
          {projects
            .filter((p) => p.status === "active")
            .map((p) => (
              <NavLink
                key={p.id}
                to={`/project/${p.id}`}
                className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
              >
                <span className="dot" style={{ background: p.color || "#94a3b8" }} />
                {p.name}
              </NavLink>
            ))}
        </div>
      </aside>
      <main className="content">
        <Routes>
          <Route path="/inbox" element={<ListView title="收件箱" filter="" />} />
          <Route path="/today" element={<ListView title="今天" filter="today" />} />
          <Route path="/week" element={<ListView title="本周" filter="week" />} />
          <Route path="/all" element={<ListView title="全部" filter="all" />} />
          <Route path="/projects" element={<ProjectsView projects={projects} reload={loadProjects} />} />
          <Route path="/project/:id" element={<ProjectDetailView />} />
        </Routes>
      </main>
    </div>
  );
}
