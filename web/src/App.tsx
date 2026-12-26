import { useCallback, useEffect, useMemo, useState, useRef, type CSSProperties } from "react";
import { Routes, Route, useParams, useLocation, useNavigate, NavLink } from "react-router-dom";
import { projectTheme } from "./projectTheme";
import { SettingsView } from "./views/SettingsView";
import { api } from "./api";
import type { Project, Tag, Task } from "./types";
import { Icon } from "./icons/Icon";
import { IconSprite } from "./icons/Sprite";
import { Sidebar } from "./components/Sidebar";
import { LayoutContext } from "./components/LayoutContext";
import { ListView } from "./views/ListView";
import { ProjectsView } from "./views/ProjectsView";
import { ProjectDetailView } from "./views/ProjectDetailView";
import { GlobalCalendarView } from "./views/GlobalCalendarView";
import { DesktopUpdater } from "./components/DesktopUpdater";

export function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [creatingProject, setCreatingProject] = useState(false);
  const [previewColor, setPreviewColor] = useState<string | null>("#0090FF");
  const [activeTheme, setProjectTheme] = useState<Project | null>(null);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [projectsError, setProjectsError] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [taskRevision, setTaskRevision] = useState(0);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const projectsRequest = useRef(0);
  const loadProjects = () => {
    const request = ++projectsRequest.current;
    setProjectsLoading(true); setProjectsError(false);
    api.get<Project[]>("/api/projects").then((data) => {
      if (request === projectsRequest.current) setProjects(data);
    }).catch(() => {
      if (request === projectsRequest.current) setProjectsError(true);
    }).finally(() => {
      if (request === projectsRequest.current) setProjectsLoading(false);
    });
  };

  useEffect(() => { const refresh = () => loadProjects(); window.addEventListener("gtd-projects-changed", refresh); return () => window.removeEventListener("gtd-projects-changed", refresh); }, []);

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

  const startCreateProject = useCallback(() => {
    setSidebarCollapsed(false);
    setPreviewColor("#0090FF");
    setCreatingProject(true);
    navigate("/projects");
  }, [navigate]);
  const closeCreateProject = useCallback(() => setCreatingProject(false), []);
  useEffect(() => { if (location.pathname !== "/projects") setCreatingProject(false); }, [location.pathname]);
  const layout = useMemo(() => ({ sidebarCollapsed, toggleSidebar, creatingProject, startCreateProject,
    closeCreateProject, previewProjectColor: setPreviewColor, setProjectTheme }),
    [sidebarCollapsed, toggleSidebar, creatingProject, startCreateProject, closeCreateProject]);
  const routeId = /^\/project\/(\d+)$/.exec(location.pathname)?.[1];
  const color = creatingProject ? previewColor : (activeTheme && String(activeTheme.id) === routeId ? activeTheme.color : null);

  return (
    <LayoutContext.Provider value={layout}>
      <div className={`app${sidebarCollapsed ? " sidebar-collapsed" : ""}${creatingProject ? " creating-project" : ""}`} style={projectTheme(color) as CSSProperties}>
        <IconSprite />
        <DesktopUpdater />
        <Sidebar projects={projects} tasks={allTasks} tags={tags} onTagsChanged={loadTags} onProjectsChanged={loadProjects} onListDeleted={(id) => {
          loadAllTasks();
          setTaskRevision((value) => value + 1);
          if (location.pathname === `/list/${id}`) navigate("/all");
        }} />

        <main className="main-content">
          {["/action", "/today", "/week", "/calendar"].includes(location.pathname) && <nav className="action-view-tabs" aria-label="下一步行动视图">{sidebarCollapsed && <button className="action-sidebar-toggle" title="展开侧栏" aria-label="展开侧栏" onClick={toggleSidebar}><Icon name="sidebar-expand" /></button>}<span>下一步行动</span>{[["/action","全部行动"],["/today","今天"],["/week","本周"],["/calendar","日历"]].map(([path,label]) => <NavLink key={path} to={path} className={({isActive})=>isActive?"active":""}>{label}</NavLink>)}<div id="action-toolbar-actions" /></nav>}
          <Routes key={location.pathname === "/week" ? "week" : taskRevision}>
            <Route path="/settings" element={<SettingsView projects={projects} tags={tags} onChanged={() => {loadProjects();loadAllTasks();}} onTagsChanged={loadTags} />} />
            {([['action','下一步行动'],['waiting','等待'],['reference','参考'],['someday','将来也许']] as const).map(([filter,title]) => <Route key={filter} path={`/${filter}`} element={<ListView title={title} filter={filter} tags={tags} onTagsChanged={loadTags} onChanged={() => {loadAllTasks();loadProjects();}} />} />)}
            <Route path="/inbox" element={<ListView title="收集箱" filter="inbox" tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
            <Route path="/today" element={<ListView title="今天" filter="today" tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
            <Route path="/week" element={<ListView title="本周" filter="week" tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
            <Route path="/all" element={<ListView title="所有" filter="all" tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
            <Route path="/calendar" element={<GlobalCalendarView projects={projects} tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
            <Route path="/tag/:id" element={<TagListRoute tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
            <Route path="/list/:id" element={<ListRoute projects={projects} tags={tags} onTagsChanged={loadTags} onChanged={loadAllTasks} />} />
            <Route path="/projects" element={<ProjectsView projects={projects} reload={loadProjects} loading={projectsLoading} error={projectsError} />} />
            <Route path="/project/:id" element={<ProjectDetailView tags={tags} onTagsChanged={loadTags} onChanged={() => { loadAllTasks(); loadProjects(); }} />} />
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

// feat-006 S-04：清单页路由——从 projects 取容器渲染 ListView
function ListRoute({
  projects,
  tags,
  onTagsChanged,
  onChanged,
}: {
  projects: Project[];
  tags: Tag[];
  onTagsChanged: () => void | Promise<void>;
  onChanged: () => void;
}) {
  const { id } = useParams();
  const listId = Number(id);
  const container = projects.find((item) => item.id === listId && item.kind === "list");

  return (
    <ListView
      title={container?.name ?? "清单"}
      filter=""
      projectId={listId}
      container={container}
      tags={tags}
      onTagsChanged={onTagsChanged}
      onChanged={onChanged}
    />
  );
}

