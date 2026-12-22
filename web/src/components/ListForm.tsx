import { useRef, useState } from "react";
import { api } from "../api";
import type { Project } from "../types";
import { Icon } from "../icons/Icon";
import { ProjectIconPicker, ProjectThemePicker } from "./ProjectAppearance";

// feat-006 S-03：清单创建/编辑行内表单（PRD C1/C4）。
// 与项目表单的差异：无分组输入、无「项目」字样；提交 kind='list'。
// 语义字段（目标/进度/下一步等）由服务端拒绝，前端不提供入口。
export function ListForm({
  initial,
  onCancel,
  onSaved,
}: {
  initial: { editing: number | null; name: string; icon: Project["icon"]; color: string | null };
  onCancel: () => void;
  onSaved: () => void;
}) {
  const editing = initial.editing;
  const [name, setName] = useState(initial.name);
  const [icon, setIcon] = useState<Project["icon"]>(initial.icon);
  const [color, setColor] = useState<string | null>(initial.color);
  const [showIcons, setShowIcons] = useState(false);
  const [showTheme, setShowTheme] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);

  const submit = async () => {
    if (!name.trim() || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      if (editing != null) {
        await api.patch(`/api/projects/${editing}`, { name: name.trim(), icon, color });
      } else {
        await api.post("/api/projects", { name: name.trim(), kind: "list", icon, color });
      }
      onSaved();
    } catch {
      setError("保存失败，请重试。已保留你的输入。");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <form
      className="sidebar-list-form"
      aria-label={editing != null ? "编辑清单" : "新建清单"}
      onSubmit={(event) => { event.preventDefault(); void submit(); }}
      onKeyDown={(event) => { if (event.key === "Escape" && !saving) { event.preventDefault(); onCancel(); } }}
    >
      <fieldset disabled={saving}>
        <div className="list-form-name">
          <button type="button" className="list-icon-toggle" aria-label="选择清单图标" aria-expanded={showIcons} onClick={() => setShowIcons(!showIcons)}>
            <Icon name={icon} />
          </button>
          <input
            autoFocus
            aria-label="清单名称"
            placeholder="清单名称"
            maxLength={80}
            value={name}
            disabled={saving}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        {showIcons && <ProjectIconPicker value={icon} onChange={(value) => { setIcon(value); setShowIcons(false); }} />}
        {editing != null && <button type="button" className="btn list-theme-toggle" aria-expanded={showTheme} onClick={() => setShowTheme(!showTheme)}>选择主题…</button>}
        {showTheme && <ProjectThemePicker value={color} onChange={(value) => setColor(value)} />}
        <div className="list-form-actions">
          <button type="submit" className="btn btn-primary" disabled={!name.trim() || saving}>
            {saving ? "保存中…" : editing != null ? "保存" : "创建清单"}
          </button>
          <button type="button" className="btn" disabled={saving} onClick={onCancel}>取消</button>
        </div>
        {error && <p className="project-form-error" role="alert">{error}</p>}
      </fieldset>
    </form>
  );
}
