import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import type { Project } from "../types";
import { Icon } from "../icons/Icon";
import { ProjectIconPicker, ProjectThemePicker } from "./ProjectAppearance";
import { useLayout } from "./LayoutContext";

export function ProjectCreateForm({ onCreated }: { onCreated: () => void }) {
  const { closeCreateProject, previewProjectColor } = useLayout();
  const [name, setName] = useState("");
  const [groupId, setGroupId] = useState("");
  const [priority, setPriority] = useState(3);
  const [groups, setGroups] = useState<Array<{id:number;name:string}>>([]);
  useEffect(() => { void api.get<Array<{id:number;name:string}>>("/api/project-groups").then(setGroups).catch(() => {}); }, []);
  const [icon, setIcon] = useState<Project["icon"]>("folder");
  const [color, setColor] = useState<string | null>("#0090FF");
  const [showIcons, setShowIcons] = useState(false);
  const [showTheme, setShowTheme] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  async function create() {
    if (!name.trim() || submitting.current) return;
    submitting.current = true; setSaving(true); setError("");
    try {
      await api.post<Project>("/api/projects", { name: name.trim(), icon, color, group_id: groupId ? Number(groupId) : null, priority });
      onCreated(); closeCreateProject();
    } catch {
      setError("创建失败，请重试。已保留你的输入。");
    } finally { submitting.current = false; setSaving(false); }
  }
  return <form className="project-create-form" aria-label="新建项目" onSubmit={(event) => { event.preventDefault(); void create(); }} onKeyDown={(event) => { if (event.key === "Escape" && !saving) { event.preventDefault(); closeCreateProject(); } }}>
    <fieldset disabled={saving}>
      <div className="project-create-name"><button type="button" className="project-icon-toggle" aria-label="选择项目图标" aria-expanded={showIcons} onClick={() => setShowIcons(!showIcons)}><Icon name={icon} /></button><input autoFocus aria-label="项目名称" placeholder="项目名称" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></div>
      <label>项目分组<select aria-label="项目分组" value={groupId} onChange={event => setGroupId(event.target.value)}><option value="">未分组</option>{groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
      <label>优先级<select aria-label="项目优先级" value={priority} onChange={event => setPriority(Number(event.target.value))}>{[1,2,3,4,5].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
      {showIcons && <ProjectIconPicker value={icon} onChange={(value) => { setIcon(value); setShowIcons(false); }} />}
      <button type="button" className="btn project-theme-toggle" aria-expanded={showTheme} onClick={() => setShowTheme(!showTheme)}>选择主题…</button>
      {showTheme && <ProjectThemePicker value={color} onChange={(value) => { setColor(value); previewProjectColor(value); }} />}
      <button type="submit" className="btn btn-primary" disabled={!name.trim() || saving}>{saving ? "创建中…" : "创建项目"}</button>
      <button type="button" className="btn project-create-cancel" onClick={closeCreateProject}>取消</button>
    </fieldset>
    {error && <p className="project-form-error" role="alert">{error}</p>}
  </form>;
}
