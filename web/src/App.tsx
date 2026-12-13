import { useCallback, useEffect, useMemo, useState } from "react";
import { Routes, Route, NavLink, useParams } from "react-router-dom";
import { api } from "./api";
import type { Project, Tag, Task } from "./types";
import { IconSprite } from "./icons/Sprite";
import { Icon } from "./icons/Icon";
import { Sidebar } from "./components/Sidebar";
import { LayoutContext } from "./components/LayoutContext";
import { ListView } from "./views/ListView";
import { ProjectsView } from "./views/ProjectsView";
import { ProjectDetailView } from "./views/ProjectDetailView";
import { GlobalCalendarView } from "./views/GlobalCalendarView";

export function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const loadProjects = () => {
    api.get<Project[]>("/api/projects").then(setProjects).catch(() => {});
  };

  const loadAllTasks = () => {
    api.get<Task[]>("/api/tasks?filter=all").then(setAllTasks).catch(() => {});
  };

  const loadTags = () => {
    return api.get<Tag[]>("/api/tags").then(setTags).catch(() => {});
  };

  const toggleSidebar = useCallback(() => setSidebarCollapsed((v) => !v), []);

  useEffect(() => {
    loadProjects();
    loadAllTasks();
    loadTags();
  }, []);

  const layout = useMemo(
    () => ({ sidebarCollapsed, toggleSidebar }),
    [sidebarCollapsed, toggleSidebar]
  );

  return (
    <LayoutContext.Provider value={layout}>
      <div className={`app${sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
        <IconSprite />
        {/* 左侧图标窄栏（滴答：50px）
            注：滴答窄栏第 3、4 项是 AI 与搜索，V1 不在范围内，
            此处保留「任务 / 今天 / 项目」三个已有路由入口。 */}
        <nav className="icon-rail">
          <div className="avatar">高</div>
          <div className="rail-main">
            <RailLink to="/all" iconName="list-sidebar" title="任务" />
            <RailLink to="/today" iconName="today-icon-12" title="今天" />
            <RailLink to="/calendar" iconName="calendar-classic" title="日历" />
            <RailLink to="/projects" iconName="folder" title="项目" />
          </div>
        </nav>

        <Sidebar projects={projects} tasks={allTasks} tags={tags} onTagsChanged={loadTags} />

        <main className="main-content">
          <Routes>
            <Route path="/inbox" element={<ListView title="收集箱" filter="" tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
            <Route path="/today" element={<ListView title="今天" filter="today" tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
            <Route path="/week" element={<ListView title="本周" filter="week" tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
            <Route path="/all" element={<ListView title="所有" filter="all" tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
            <Route path="/calendar" element={<GlobalCalendarView projects={projects} tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
            <Route path="/tag/:id" element={<TagListRoute tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
            <Route path="/projects" element={<ProjectsView projects={projects} reload={loadProjects} />} />
            <Route path="/project/:id" element={<ProjectDetailView tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
          </Routes>
        </main>
      </div>
    </LayoutContext.Provider>
  );
}

function TagListRoute({
  tags,
  onTagsChanged,
  onChanged,
}: {
  tags: Tag[];
  onTagsChanged: () => void | Promise<void>;
  onChanged: () => void;
}) {
  const { id } = useParams();
  const tagId = Number(id);
  const tag = tags.find((item) => item.id === tagId);

  return (
    <ListView
      title={tag?.name ?? "标签"}
      filter=""
      tagId={tagId}
      tags={tags}
      onTagsChanged={onTagsChanged}
      onChanged={onChanged}
    />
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
