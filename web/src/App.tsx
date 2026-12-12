import { useEffect, useState } from "react";
import { Routes, Route, NavLink } from "react-router-dom";
import { api } from "./api";
import type { Project, Task } from "./types";
import { IconSprite } from "./icons/Sprite";
import { Icon } from "./icons/Icon";
import { Sidebar } from "./components/Sidebar";
import { ListView } from "./views/ListView";
import { ProjectsView } from "./views/ProjectsView";
import { ProjectDetailView } from "./views/ProjectDetailView";

export function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [allTasks, setAllTasks] = useState<Task[]>([]);

  const loadProjects = () => {
    api.get<Project[]>("/api/projects").then(setProjects).catch(() => {});
  };

  const loadAllTasks = () => {
    api.get<Task[]>("/api/tasks?filter=all").then(setAllTasks).catch(() => {});
  };

  useEffect(() => {
    loadProjects();
    loadAllTasks();
  }, []);

  return (
    <div className="app">
      <IconSprite />
      {/* 左侧图标窄栏 */}
      <nav className="icon-rail">
        <div className="avatar">高</div>
        <RailLink to="/all" iconName="all-list" title="任务" />
        <RailLink to="/today" iconName="today-list" title="今天" />
        <RailLink to="/projects" iconName="calendar-list" title="项目" />
        <div className="spacer" />
        <div className="icon-rail-item" title="同步">
          <Icon name="refresh" />
        </div>
        <div className="icon-rail-item" title="通知">
          <Icon name="notification-sidebar" />
        </div>
        <div className="icon-rail-item" title="帮助">
          <Icon name="question-sidebar" />
        </div>
      </nav>

      <Sidebar projects={projects} tasks={allTasks} />

      <main className="main-content">
        <Routes>
          <Route path="/inbox" element={<ListView title="收集箱" filter="" onChanged={loadAllTasks} />} />
          <Route path="/today" element={<ListView title="今天" filter="today" onChanged={loadAllTasks} />} />
          <Route path="/week" element={<ListView title="最近七天" filter="week" onChanged={loadAllTasks} />} />
          <Route path="/all" element={<ListView title="所有" filter="all" onChanged={loadAllTasks} />} />
          <Route path="/projects" element={<ProjectsView projects={projects} reload={loadProjects} />} />
          <Route path="/project/:id" element={<ProjectDetailView onChanged={loadAllTasks} />} />
        </Routes>
      </main>
    </div>
  );
}

function RailLink({ to, iconName, title }: { to: string; iconName: string; title: string }) {
  return (
    <NavLink
      to={to}
      title={title}
      className={({ isActive }) => `icon-rail-item${isActive ? " active" : ""}`}
    >
      <Icon name={iconName} />
    </NavLink>
  );
}
