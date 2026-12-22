import { useRef, useState } from "react";
import { api } from "../api";
import type { Project } from "../types";
import { Icon } from "../icons/Icon";
import { ProjectIconPicker, ProjectThemePicker } from "./ProjectAppearance";
import { useLayout } from "./LayoutContext";

export function ProjectCreateForm({ onCreated }: { onCreated: () => void }) {
  const { closeCreateProject, previewProjectColor } = useLayout();
  const [name, setName] = useState("");
  const [group, setGroup] = useState("");
  const [icon, setIcon] = useState<Project["icon"]>("folder");
  const [color, setColor] = useState<string | null>("#0090FF");
  const [showIcons, setShowIcons] = useState(false);
  const [showTheme, setShowTheme] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  async function create() {
    if (!name.trim() || group.trim().length > 30 || submitting.current) return;
    submitting.current = true; setSaving(true); setError("");
    try {
      await api.post<Project>("/api/projects", { name: name.trim(), icon, color, group_name: group.trim() || null });
      onCreated(); closeCreateProject();
    } catch {
      setError("创建失败，请重试。已保留你的输入。");
    } finally { submitting.current = false; setSaving(false); }
  }
  return <form className="project-create-form" aria-label="新建项目" onSubmit={(event) => { event.preventDefault(); void create(); }} onKeyDown={(event) => { if (event.key === "Escape" && !saving) { event.preventDefault(); closeCreateProject(); } }}>
    <fieldset disabled={saving}>
      <div className="project-create-name"><button type="button" className="project-icon-toggle" aria-label="选择项目图标" aria-expanded={showIcons} onClick={() => setShowIcons(!showIcons)}><Icon name={icon} /></button><input autoFocus aria-label="项目名称" placeholder="项目名称" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></div>
      <input className="detail-input" aria-label="分组" placeholder="分组（可选）" value={group} onChange={(event) => setGroup(event.target.value)} />
      {group.trim().length > 30 && <p className="project-form-error" role="alert">分组名称不能超过 30 个字符</p>}
      {showIcons && <ProjectIconPicker value={icon} onChange={(value) => { setIcon(value); setShowIcons(false); }} />}
      <button type="button" className="btn project-theme-toggle" aria-expanded={showTheme} onClick={() => setShowTheme(!showTheme)}>选择主题…</button>
      {showTheme && <ProjectThemePicker value={color} onChange={(value) => { setColor(value); previewProjectColor(value); }} />}
      <button type="submit" className="btn btn-primary" disabled={!name.trim() || group.trim().length > 30 || saving}>{saving ? "创建中…" : "创建项目"}</button>
      <button type="button" className="btn project-create-cancel" onClick={closeCreateProject}>取消</button>
    </fieldset>
    {error && <p className="project-form-error" role="alert">{error}</p>}
  </form>;
}
