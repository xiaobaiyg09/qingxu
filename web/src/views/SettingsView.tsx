import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import type { Project, Tag } from "../types";
import { ListForm } from "../components/ListForm";
import { Icon } from "../icons/Icon";
import { useLayout } from "../components/LayoutContext";

type QuickShortcut = { mode: "double-modifier"; modifier: "Shift" | "Ctrl" } | { mode: "combo"; accelerator: string };
type QuickShortcutState = { config: QuickShortcut; status: string; message: string; activeShortcut: string | null };

declare global {
  interface Window {
    desktopRelease?: {
      getVersion: () => Promise<string>;
      openReleasePage: () => Promise<void>;
    };
    desktopQuickCapture?: {
      close: () => Promise<void>;
      notifyTasksChanged: () => Promise<void>;
      getState: () => Promise<QuickShortcutState>;
      setShortcut: (config: QuickShortcut) => Promise<QuickShortcutState>;
      openAccessibilitySettings: () => Promise<void>;
      onOpen: (callback: () => void) => () => void;
      onTasksChanged: (callback: () => void) => () => void;
      onState: (callback: (state: QuickShortcutState) => void) => () => void;
    };
  }
}

export function SettingsView({ projects, tags, onChanged, onTagsChanged }: {
  projects: Project[];
  tags: Tag[];
  onChanged: () => void;
  onTagsChanged: () => void | Promise<void>;
}) {
  const { sidebarCollapsed, toggleSidebar } = useLayout();
  const [editing, setEditing] = useState<Project | null | undefined>(undefined);
  const [tagForm, setTagForm] = useState(false);
  const [projectGroups, setProjectGroups] = useState<Array<{id:number;name:string;sort_order:number}>>([]);
  const [projectGroupName, setProjectGroupName] = useState("");
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
  const [projectGroupFormOpen, setProjectGroupFormOpen] = useState(false);
  const [tagName, setTagName] = useState("");
  const [tagId, setTagId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [desktopVersion, setDesktopVersion] = useState("");
  const [searchParams] = useSearchParams();
  const requestedSection = searchParams.get("section");
  const section = requestedSection === "project-groups" ? "project-groups" : requestedSection === "tags" || requestedSection === "about" || requestedSection === "updates" || requestedSection === "shortcuts" ? requestedSection : "lists";
  const hasDesktopRelease = typeof window !== "undefined" && Boolean(window.desktopRelease);
  const hasQuickCapture = typeof window !== "undefined" && Boolean(window.desktopQuickCapture);
  const [shortcutState, setShortcutState] = useState<QuickShortcutState | null>(null);
  const [recording, setRecording] = useState(false);
  const [recorded, setRecorded] = useState("");
  const lists = projects.filter(project => project.kind === "list");
  useEffect(() => {
    if (window.desktopRelease) void window.desktopRelease.getVersion().then(setDesktopVersion);
  }, []);
  useEffect(() => { if (section === "shortcuts") void window.desktopQuickCapture?.getState().then(setShortcutState); }, [section]);
  useEffect(() => { void api.get<typeof projectGroups>("/api/project-groups").then(setProjectGroups).catch(() => setProjectGroups([])); }, []);
  useEffect(() => {
    if (!recording) return;
    const listener = (event: KeyboardEvent) => {
      if (event.key === "Shift" || event.key === "Control") {
        event.preventDefault(); setRecorded(event.key); return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) {
        const parts = [event.metaKey ? "Command" : "", event.ctrlKey ? "Control" : "", event.altKey ? "Alt" : "", event.shiftKey ? "Shift" : "", event.key.length === 1 ? event.key.toUpperCase() : event.key].filter(Boolean);
        if (parts.length > 1) { event.preventDefault(); setRecorded(parts.join("+")); }
      }
    };
    window.addEventListener("keydown", listener); return () => window.removeEventListener("keydown", listener);
  }, [recording]);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try { await action(); onChanged(); await onTagsChanged(); }
    catch (error) { setError(error instanceof Error ? error.message : "保存失败，请重试"); }
    finally { setBusy(false); }
  };

  return <div className="settings-page">
    <header className="settings-heading">
      {sidebarCollapsed && <button type="button" className="action-sidebar-toggle" title="展开侧栏" aria-label="展开侧栏" aria-expanded={false} onClick={toggleSidebar}><Icon name="sidebar-expand" /></button>}
      <h1>设置</h1><p>管理你的工作台</p>
    </header>
    <div className="settings-layout">
      <nav className="settings-navigation" aria-label="设置分类">
        <div className="settings-navigation-label">工作组织</div>
        <Link to="/settings?section=lists" aria-current={section === "lists" ? "page" : undefined} className={"settings-navigation-item" + (section === "lists" ? " is-active" : "")}><Icon name="folder" /><span>清单</span><small>{lists.length}</small></Link>
        <Link to="/settings?section=project-groups" aria-current={section === "project-groups" ? "page" : undefined} className={"settings-navigation-item" + (section === "project-groups" ? " is-active" : "")}><Icon name="folder" /><span>项目分组</span><small>{projectGroups.length}</small></Link>
        <Link to="/settings?section=tags" aria-current={section === "tags" ? "page" : undefined} className={"settings-navigation-item" + (section === "tags" ? " is-active" : "")}><Icon name="tag" /><span>标签</span><small>{tags.length}</small></Link>
        <div className="settings-navigation-label settings-about-label">应用</div>
        {hasQuickCapture && <Link to="/settings?section=shortcuts" aria-current={section === "shortcuts" ? "page" : undefined} className={"settings-navigation-item" + (section === "shortcuts" ? " is-active" : "")}><span>⌨</span><span>快捷键</span></Link>}
        <Link to="/settings?section=about" aria-current={section === "about" ? "page" : undefined} className={"settings-navigation-item" + (section === "about" ? " is-active" : "")}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5m0-9v.5" /></svg><span>关于轻序</span></Link>
        {hasDesktopRelease && <Link to="/settings?section=updates" aria-current={section === "updates" ? "page" : undefined} className={"settings-navigation-item" + (section === "updates" ? " is-active" : "")}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v11m-4-4 4 4 4-4" /><path d="M5 17v4h14v-4" /></svg><span>软件更新</span></Link>}
      </nav>
      <div className="settings-content">
      {error && <p className="settings-error" role="alert">{error}</p>}
      <section id="settings-lists" className="settings-card" hidden={section !== "lists"} aria-labelledby="settings-lists-title">
        <header className="settings-card-heading"><div><h2 id="settings-lists-title">清单管理</h2><p>将同类事务放在一起，方便日常查看与处理。</p></div><button className="settings-add" onClick={() => setEditing(null)}>＋ 新建清单</button></header>
        {editing !== undefined && <div className="settings-editor"><div className="settings-editor-heading">{editing ? "编辑清单" : "创建清单"}</div><ListForm key={editing?.id ?? "new"} initial={{ editing: editing?.id ?? null, name: editing?.name ?? "", icon: editing?.icon ?? "folder", color: editing?.color ?? "#4d7e76" }} onCancel={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); onChanged(); }} /></div>}
        <div className="settings-resource-list"><div className="settings-list-heading"><span>全部清单</span><span>{lists.length} 个</span></div><div className="settings-list">{lists.map(list => <div className="settings-row" key={list.id}>
          <div className="settings-item-icon" style={{ color: list.color ?? "#4d7e76" }}><Icon name={list.icon || "folder"} /></div><div className="settings-item-name">{list.name}</div>
          <button className="settings-icon-button" aria-label={`编辑清单：${list.name}`} title="编辑清单" onClick={() => setEditing(list)}><Icon name="edit" /></button>
          <button className="settings-icon-button danger" aria-label={`删除清单：${list.name}`} title="删除清单" disabled={busy} onClick={() => { if (window.confirm(`删除清单“${list.name}”？清单内任务将一并删除。`)) void run(() => api.delete(`/api/projects/${list.id}`)); }}><Icon name="delete" /></button>
        </div>)}{!lists.length && <div className="settings-empty"><span className="settings-empty-symbol"><Icon name="folder" /></span><strong>还没有清单</strong><p>例如“工作事务”或“生活琐事”，<br />创建后即可在任务详情中归类。</p><button onClick={() => setEditing(null)}>创建第一个清单 →</button></div>}</div></div>
        <footer className="settings-card-footer">清单用于整理事务，不影响事项的处理去向。</footer>
      </section>
      <section className="settings-card" hidden={section !== "project-groups"} aria-labelledby="settings-project-groups-title">
        <header className="settings-card-heading"><div><h2 id="settings-project-groups-title">项目分组管理</h2><p>将相关项目放在一起，方便在全部项目页切换查看。</p></div><button className="settings-add" onClick={() => { setEditingGroupId(null); setProjectGroupName(""); setProjectGroupFormOpen(true); }}>＋ 新建分组</button></header>
        {projectGroupFormOpen && <div className="settings-editor"><div className="settings-editor-heading">{editingGroupId !== null ? "编辑分组" : "创建分组"}</div><form onSubmit={event => { event.preventDefault(); const name=projectGroupName.trim(); if (!name) return; void run(async () => { if (editingGroupId !== null) await api.patch(`/api/project-groups/${editingGroupId}`, { name }); else await api.post("/api/project-groups", { name }); setProjectGroupName(""); setEditingGroupId(null); setProjectGroups(await api.get<typeof projectGroups>("/api/project-groups")); }); }}><label className="settings-field-label">分组名称<input autoFocus value={projectGroupName} maxLength={30} disabled={busy} onChange={event => setProjectGroupName(event.target.value)} /></label><div className="settings-editor-actions"><button type="button" className="btn" disabled={busy} onClick={() => {setEditingGroupId(null);setProjectGroupName("");setProjectGroupFormOpen(false);}}>取消</button><button className="settings-add" disabled={busy || !projectGroupName.trim()}>{editingGroupId !== null ? "保存" : "创建分组"}</button></div></form></div>}
        <div className="settings-resource-list"><div className="settings-list-heading"><span>全部分组</span><span>{projectGroups.length} 个</span></div><div className="settings-list">{projectGroups.map(group => <div className="settings-row" key={group.id}><div className="settings-item-icon"><Icon name="folder" /></div><div className="settings-item-name">{group.name}</div><button className="settings-icon-button" aria-label={`编辑分组：${group.name}`} title="编辑分组" disabled={busy} onClick={() => {setEditingGroupId(group.id);setProjectGroupName(group.name);setProjectGroupFormOpen(true);}}><Icon name="edit" /></button><button className="settings-icon-button danger" aria-label={`删除分组：${group.name}`} title="删除分组" disabled={busy} onClick={() => {if(window.confirm(`删除分组“${group.name}”？项目会保留并转为未分组。`)) void run(async()=>{await api.delete(`/api/project-groups/${group.id}`);setProjectGroups(await api.get<typeof projectGroups>("/api/project-groups"));});}}><Icon name="delete" /></button></div>)}{!projectGroups.length && <div className="settings-empty"><span className="settings-empty-symbol"><Icon name="folder" /></span><strong>还没有项目分组</strong><p>创建分组后，可在全部项目页按分组切换查看。</p><button onClick={() => {setEditingGroupId(null);setProjectGroupName("");setProjectGroupFormOpen(true);}}>创建第一个分组 →</button></div>}</div></div>
        <footer className="settings-card-footer">删除分组不会删除项目，项目会转为未分组。</footer>
      </section>
      {hasQuickCapture && <section className="settings-card" hidden={section !== "shortcuts"} aria-labelledby="settings-shortcuts-title">
        <header className="settings-card-heading"><div><h2 id="settings-shortcuts-title">快捷键</h2><p>轻序在后台运行时也能打开快速记录。</p></div></header>
        <div className="settings-resource-list"><div className="settings-list-heading">快速记录入口</div><div className="settings-list">
          <div className="settings-row"><div className="settings-item-name"><strong>当前快捷键：{shortcutState ? shortcutState.config.mode === "combo" ? shortcutState.config.accelerator.replaceAll("+", " + ") : `双击 ${shortcutState.config.modifier}` : "正在读取…"}</strong><small style={{ display: "block", color: "#78877e" }}>{shortcutState?.activeShortcut ? `已生效：${shortcutState.activeShortcut.replaceAll("+", " + ")}` : "当前没有可用快捷键"}</small></div></div>
          <p className="settings-card-footer" role="status">{shortcutState?.message ?? "正在读取快捷键状态…"}</p>
          {shortcutState?.status === "modifier-unavailable" && <div className="settings-row"><button className="settings-add" onClick={() => { void window.desktopQuickCapture?.openAccessibilitySettings(); }}>打开 macOS 辅助功能设置</button><span>授权后重启轻序即可启用双击修饰键。</span></div>}
          <div className="settings-row"><button className="settings-add" onClick={() => { setRecording(true); setRecorded(""); }}>录制组合快捷键</button>{recording && <span>请按下组合键；按 Esc 取消</span>}</div>
          {recorded.includes("+") && <button className="settings-add" onClick={() => { void window.desktopQuickCapture?.setShortcut({ mode: "combo", accelerator: recorded }).then(value => { setShortcutState(value); setRecording(false); }); }}>保存 {recorded.replaceAll("+", " + ")}</button>}
          {shortcutState?.config.mode === "combo" && <div className="settings-row"><button className="settings-add" onClick={() => { void window.desktopQuickCapture?.setShortcut({ mode: "double-modifier", modifier: "Shift" }).then(value => { setShortcutState(value); setRecording(false); setRecorded(""); }); }}>删除组合键，恢复双击 Shift</button></div>}
          <div className="settings-row"><label>双击修饰键 <select value={shortcutState?.config.mode === "double-modifier" ? shortcutState.config.modifier : ""} onChange={event => { void window.desktopQuickCapture?.setShortcut({ mode: "double-modifier", modifier: event.target.value as "Shift" | "Ctrl" }).then(setShortcutState); }}><option value="" disabled>选择修饰键</option><option value="Shift">Shift</option><option value="Ctrl">Ctrl</option></select></label></div>
        </div></div>
      </section>}
      <section id="settings-tags" className="settings-card" hidden={section !== "tags"} aria-labelledby="settings-tags-title">
        <header className="settings-card-heading"><div><h2 id="settings-tags-title">标签管理</h2><p>用关键词串联不同清单和项目中的事项。</p></div><button className="settings-add" onClick={() => { setTagId(null); setTagName(""); setTagForm(true); }}>＋ 新建标签</button></header>
        {tagForm && <form className="settings-editor" onSubmit={event => { event.preventDefault(); if (tagName.trim()) void run(async () => { if (tagId) await api.patch(`/api/tags/${tagId}`, { name: tagName.trim() }); else await api.post("/api/tags", { name: tagName.trim() }); setTagName(""); setTagId(null); setTagForm(false); }); }}>
          <label>{tagId ? "重命名标签" : "标签名称"}<input autoFocus placeholder="例如：沟通、待确认、灵感" value={tagName} disabled={busy} onChange={event => setTagName(event.target.value)} /></label><div className="settings-editor-actions"><button type="button" className="btn" disabled={busy} onClick={() => setTagForm(false)}>取消</button><button className="settings-add" disabled={busy || !tagName.trim()}>{busy ? "保存中…" : "保存标签"}</button></div>
        </form>}
        <div className="settings-resource-list"><div className="settings-list-heading"><span>全部标签</span><span>{tags.length} 个</span></div><div className="settings-list">{tags.map(tag => <div className="settings-row" key={tag.id}><span className="settings-tag-mark">#</span><div className="settings-item-name">{tag.name}</div><button className="settings-icon-button" aria-label={`重命名标签：${tag.name}`} title="重命名标签" onClick={() => { setTagId(tag.id); setTagName(tag.name); setTagForm(true); }}><Icon name="edit" /></button><button className="settings-icon-button danger" aria-label={`删除标签：${tag.name}`} title="删除标签" disabled={busy} onClick={() => { if (window.confirm(`删除标签“${tag.name}”？仅解除关联，任务不会删除。`)) void run(() => api.delete(`/api/tags/${tag.id}`)); }}><Icon name="delete" /></button></div>)}{!tags.length && <div className="settings-empty"><span className="settings-empty-symbol"><Icon name="tag" /></span><strong>还没有标签</strong><p>例如“沟通”“待确认”或“灵感”，<br />同一个标签可以用于多件事项。</p><button onClick={() => { setTagId(null); setTagName(""); setTagForm(true); }}>创建第一个标签 →</button></div>}</div></div>
        <footer className="settings-card-footer">删除标签只解除关联，任务会完整保留。</footer>
      </section>
      <section id="settings-about" className="settings-card settings-about" hidden={section !== "about"} aria-labelledby="settings-about-title">
        <header className="settings-about-heading"><p className="settings-about-kicker">任务与时间管理</p><div className="settings-about-brand"><img src="/brand/mark.svg?v=cards" alt="" width="84" height="84" /><div><h2 id="settings-about-title">轻序</h2><p className="settings-about-pronunciation">qīng xù</p></div></div><p className="settings-about-tagline">轻松理清，从容推进。</p><p className="settings-about-meaning">轻盈、现代，有秩序但不制造压迫感。</p></header>
        <div className="settings-about-description">
          <p>轻序是一款融合 GTD 理念与现代清单、日历体验的个人任务与时间管理工具。它源于一个真实的需要：随手记下工作与生活中的大小事，也能看清每个项目的进展、项目下一步，以及需要跟进的人和事，让零散待办与长期目标有一个共同的归处。</p>
          <p>在轻序，你可以先把脑中的想法放进收集箱，再逐步理清：希望达成什么结果，下一步可以做什么，哪些需要等待，哪些留待将来。从项目到行动，从本周的关键结果到每天的时间安排，让想做的事逐渐成为做得动的计划。</p>
          <p>我们相信，可靠的系统能让人放下反复记挂的负担。轻序希望帮助你看清自己的承诺，为重要的事留出时间，也为生活保留余地。当事情得到妥善安放，头脑便有空间产生想法，行动也能更加专注、从容。</p>
        </div>
      </section>
      {hasDesktopRelease && <section id="settings-updates" className="settings-card settings-updates" hidden={section !== "updates"} aria-labelledby="settings-updates-title">
        <header className="settings-card-heading"><div className="settings-symbol"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v11m-4-4 4 4 4-4" /><path d="M5 17v4h14v-4" /></svg></div><div><h2 id="settings-updates-title">软件更新</h2><p>从 GitHub 下载并手动安装轻序的最新版本。</p></div></header>
        <div className="settings-update-panel"><div><strong>{desktopVersion ? `当前版本 v${desktopVersion}` : "轻序桌面版"}</strong><p>下载最新 DMG 后退出轻序，再用新版本替换当前应用。任务数据会保留。</p></div><button type="button" className="settings-add" onClick={() => { void window.desktopRelease?.openReleasePage().catch(() => setError("无法打开下载页，请稍后重试。")); }}>前往下载页 ↗</button></div>
      </section>}
      </div>
    </div>
  </div>;
}
