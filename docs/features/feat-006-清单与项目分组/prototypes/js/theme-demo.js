(function () {
  const STORAGE_KEY = "feat004-demo-projects-v4";
  const palettePages = [
    { name: "鲜艳颜色", colors: ["#E5484D", "#F76B15", "#FFC53D", "#46A758", "#12A594", "#0090FF", "#3E63DD", "#8E4EC6", "#D6409F"] },
    { name: "柔和颜色", colors: ["#F4C2C2", "#F8D5B5", "#F6E7A8", "#C8E6C0", "#B8E3DC", "#BBD8F2", "#C9C8F2", "#DCC6EE", "#F1C4DD"] },
    { name: "中性色", colors: [null, "#FFFFFF", "#E4E4E4", "#C4C4C4", "#9C9C9C", "#747474", "#4E4E4E", "#2C2C2C", "#000000"] },
  ];
  const palette = palettePages[0].colors;
  const icons = [
    ["folder", "文件夹"], ["flags", "旗帜"], ["calendar-classic", "日历"],
    ["people-body", "人物"], ["timeline", "时间线"], ["tag", "标签"],
  ];
  const defaults = [
    { id: 11, name: "产品工作台（示例）", color: "#4772fa", icon: "folder", sidebar_mode: "light", pinned: true, group: "产品", status: "active" },
    { id: 12, name: "内容项目（示例）", color: "#8E4EC6", theme_colors: ["#8E4EC6"], icon: "timeline", sidebar_mode: "light", pinned: true, group: "内容", status: "paused" },
    { id: 13, name: "个人计划（空色示例）", color: null, icon: "calendar-classic", sidebar_mode: "light", pinned: true, group: "个人", status: "someday" },
  ];

  function load() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : defaults.map((p) => ({ ...p }));
    } catch (_) {
      return defaults.map((p) => ({ ...p }));
    }
  }
  let projects = load();

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
      return true;
    } catch (_) {
      return false;
    }
  }
  function primary(project) {
    if (project.theme_colors?.[0] === null || project.color === null) return "#90c9c2";
    return project.color || palette[(project.id - 1) % palette.length];
  }
  function blend(hex, other, amount) {
    const a = hex.replace("#", "");
    const b = other.replace("#", "");
    const channels = [0, 2, 4].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * amount + parseInt(b.slice(i, i + 2), 16) * (1 - amount)));
    return "#" + channels.map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  function theme(project) {
    const color = primary(project);
    return { primary: color, soft: blend(color, "#ffffff", .4), deep: blend(color, "#000000", .7) };
  }
  function luminance(hex) {
    const channels = [0, 2, 4].map((i) => parseInt(hex.slice(i + 1, i + 3), 16) / 255).map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
  }
  function applyTheme(project) {
    const t = theme(project);
    const root = document.documentElement;
    const darkText = "#1d302e";
    const useLightText = 1.05 / (luminance(t.primary) + .05) > (luminance(t.primary) + .05) / (luminance(darkText) + .05);
    root.style.setProperty("--accent", t.primary);
    root.style.setProperty("--accent-soft", t.soft);
    root.style.setProperty("--accent-deep", t.deep);
    root.style.setProperty("--frame-bg", t.primary);
    root.style.setProperty("--sidebar-bg", t.primary);
    root.style.setProperty("--sidebar-fg", useLightText ? "#ffffff" : darkText);
    root.style.setProperty("--sidebar-muted", useLightText ? "rgba(255,255,255,.82)" : "rgba(29,48,46,.78)");
    root.style.setProperty("--sidebar-hover", useLightText ? "rgba(255,255,255,.16)" : "rgba(29,48,46,.08)");
    document.body.classList.toggle("sidebar-dark", project.sidebar_mode === "dark");
  }
  function iconSvg(name) {
    const paths = {
      folder: '<path d="M3 7.5h7l2 2h9v9H3z"/><path d="M3 7.5V5h7l2 2.5"/>',
      flags: '<path d="M5 21V4"/><path d="M5 5c5-4 8 3 14-1v9c-6 4-9-3-14 1"/>',
      "calendar-classic": '<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M7 3v4M17 3v4M4 9h16"/>',
      "people-body": '<circle cx="9" cy="8" r="3"/><path d="M3.5 20c0-3.2 2.2-5 5.5-5s5.5 1.8 5.5 5M16 5.5a3 3 0 0 1 0 5.8M17 15c2.3.4 3.5 2 3.5 4"/>',
      timeline: '<path d="M4 6h5M4 12h10M4 18h15"/><circle cx="12" cy="6" r="2"/><circle cx="17" cy="12" r="2"/>',
      tag: '<path d="M3.5 12V5h7l10 10-5.5 5.5z"/><circle cx="7.5" cy="8.5" r="1"/>',
      "all-list": '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
      "inbox-list": '<path d="M4 5h16v14H4z"/><path d="M4 13h4l2 3h4l2-3h4"/>',
      "today-list": '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 2.5v4M16 2.5v4M4 9h16"/>',
      "project-list": '<path d="M4 5h16M4 10h16M4 15h10M4 20h8"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 1.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.2h-2.6v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1-1.8-1.8.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H6v-2.6h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 1.8-1.8.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5V5h2.6v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.8 1.8-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.2v2.6h-.2a1.7 1.7 0 0 0-1.5 1z"/>',
      sort: '<path d="M4 7h16M7 12h10M10 17h4"/>',
      more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
      star: '<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
      edit: '<path d="m4 16.5-.8 4.3 4.3-.8L19 8.5 15.5 5z"/><path d="m13.8 6.7 3.5 3.5"/>',
      trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"/>',
      close: '<path d="m6 6 12 12M18 6 6 18"/>',
      chevron: '<path d="m7 10 5 5 5-5"/>',
      retry: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9a7 7 0 0 1 12-2L20 12M4 12l2.5 5a7 7 0 0 0 12-2"/>',
      task: '<circle cx="12" cy="12" r="8.5"/>',
      board: '<rect x="3" y="4" width="8" height="16" rx="2"/><rect x="13" y="4" width="8" height="10" rx="2"/>',
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (paths[name] || paths.folder) + '</svg>';
  }
  function get(id) { return projects.find((p) => Number(p.id) === Number(id)); }
  function nextId() { return Math.max(0, ...projects.map((p) => p.id)) + 1; }
  function create(data) {
    const id = nextId();
    const color = data.theme_colors ? data.theme_colors[0] : (data.color || palette[(id - 1) % palette.length]);
    const project = { id, name: data.name, color, theme_colors: data.theme_colors || [color], icon: data.icon || "folder", sidebar_mode: data.sidebar_mode || "system", sidebar_opacity: data.sidebar_opacity ?? 46, sidebar_grain: data.sidebar_grain ?? 46, pinned: false, group: "未分组", status: "active" };
    projects.unshift(project);
    return save() ? project : null;
  }
  function update(id, data) {
    const p = get(id);
    if (!p) return false;
    p.name = data.name;
    p.theme_colors = data.theme_colors || [data.color || p.color || primary(p)];
    p.color = p.theme_colors[0];
    p.icon = data.icon;
    p.sidebar_mode = data.sidebar_mode;
    return save();
  }
  function remove(id) {
    projects = projects.filter((p) => Number(p.id) !== Number(id));
    return save();
  }
  function togglePin(id) {
    const p = get(id);
    if (!p) return false;
    p.pinned = !p.pinned;
    return save();
  }
  function setActive(id) { try { sessionStorage.setItem("feat004-demo-active", String(id)); } catch (_) {} }
  function activeId() { try { return Number(sessionStorage.getItem("feat004-demo-active")) || projects[0].id; } catch (_) { return projects[0].id; } }
  function navItem(label, icon, href, active, project) {
    const tint = project ? 'style="--project-color:' + primary(project) + '"' : "";
    return '<a class="nav-item' + (active ? ' active' : '') + '" href="' + href + '" ' + tint + '>' +
      '<span class="item-icon">' + (project ? iconSvg(project.icon || "folder") : iconSvg(icon)) + '</span>' +
      '<span class="nav-label">' + label + '</span>' +
      (project && project.pinned ? '<span class="side-star" title="已关注">★</span>' : '') +
      (project ? '<span class="tiny-dot" title="项目主题色" style="background:' + primary(project) + '"></span>' : '') + '</a>';
  }
  function sidebar(activeProject, mode = "global") {
    const themed = mode === "project" && activeProject;
    const logo = themed ? iconSvg(activeProject.icon) : iconSvg("folder");
    const workspaceLabel = themed ? activeProject.name : "我的工作台";
    const focused = projects.filter((p) => p.pinned);
    return '<aside class="sidebar' + (themed && activeProject.sidebar_mode === "dark" ? ' sidebar-dark' : '') + '">' +
      '<div class="sidebar-head"><div class="workspace-name"><span class="project-icon" style="--project-color:' + (themed ? primary(activeProject) : "#4d7e76") + '">' + logo + '</span><span class="workspace-label">' + workspaceLabel + '</span></div><span>⌄</span></div>' +
      '<div class="sidebar-scroll"><div class="nav-group">' +
      navItem("所有", "all-list", "projects.html", false) + navItem("收集箱", "inbox-list", "projects.html", false) + navItem("今天", "today-list", "projects.html", false) +
      '</div><div class="divider"></div><div class="nav-group">' + navItem("全部项目", "project-list", "projects.html", mode === "global") +
      '<div class="nav-caption">关注项目</div>' + focused.map((p) => navItem(p.name, p.icon, 'project-detail.html?id=' + p.id, themed && p.id === activeProject.id, p)).join("") +
      '</div><div class="divider"></div><div class="nav-group"><div class="nav-caption">标签</div>' + navItem("工作", "tag", "projects.html", false) + navItem("个人", "tag", "projects.html", false) + '</div></div></aside>';
  }

  window.ProjectDemo = { palette, palettePages, icons, projects, primary, theme, applyTheme, iconSvg, get, create, update, remove, togglePin, setActive, activeId, sidebar, save };
})();
