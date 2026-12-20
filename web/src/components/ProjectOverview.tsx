import { useState } from "react";
import type { Project, Stakeholder } from "../types";
import { api } from "../api";
import { renderMarkdown } from "../lib/markdown";
import { MarkdownEditor } from "./MarkdownEditor";
import { StakeholderPanel } from "./StakeholderPanel";

// feat-005 S-03：项目概览——下一步横幅（S-04 填充）、三个 Markdown 信息字段、干系人。
// 字段映射（PRD 第五部分）：项目背景 → notes，目标 → goal，关键举措 → initiatives。

type FieldKey = "notes" | "goal" | "initiatives";

const FIELD_META: Record<FieldKey, { label: string; placeholder: string; emptyHint: string }> = {
  notes: { label: "项目背景", placeholder: "记录这个项目为什么存在、从哪里来。支持 Markdown：**加粗**、- 列表、## 标题", emptyHint: "记录这个项目为什么存在、从哪里来。" },
  goal: { label: "目标", placeholder: "这个项目要达成什么结果。支持 Markdown。", emptyHint: "尚未填写目标结果。" },
  initiatives: { label: "关键举措", placeholder: "为了达成目标，要做哪几件关键的事。支持 Markdown。", emptyHint: "尚未填写关键举措。" },
};

function FieldPanel({
  projectId,
  field,
  label,
  placeholder,
  emptyHint,
  value,
  onSaved,
}: {
  projectId: number;
  field: FieldKey;
  label: string;
  placeholder: string;
  emptyHint: string;
  value: string | null;
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async (raw: string) => {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await api.patch(`/api/projects/${projectId}`, { [field]: raw.trim() || null });
      setEditing(false);
      onSaved();
    } catch {
      setError("保存失败，请重试。已保留你的输入。");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="info-panel" data-field={field}>
      <div className="info-panel-head">
        <span className="info-panel-hint">{label}</span>
        {!editing && (
          <button type="button" className="btn btn-sm" onClick={() => { setError(""); setEditing(true); }}>编辑</button>
        )}
      </div>
      {editing ? (
        <>
          <MarkdownEditor
            value={value ?? ""}
            placeholder={placeholder}
            onSave={save}
            onCancel={() => setEditing(false)}
          />
          {error && <p className="form-error" role="alert">{error}</p>}
        </>
      ) : value ? (
        <div className="editable-view" dangerouslySetInnerHTML={{ __html: renderMarkdown(value) }} />
      ) : (
        <p className="muted">{emptyHint}</p>
      )}
    </div>
  );
}

export function ProjectOverview({
  project,
  stakeholders,
  onChanged,
}: {
  project: Project;
  stakeholders: Stakeholder[];
  onChanged: () => void;
}) {
  return (
    <div className="overview-stack">
      {/* 下一步横幅占位：S-04 实现 */}
      <div className="info-panel overview-next-placeholder">
        <div className="info-panel-head">
          <span className="info-panel-hint">下一步行动</span>
        </div>
        <p className="muted">
          {project.next_action_text
            ? `旧文本：${project.next_action_text}`
            : "尚未指定下一步 · 在待办中标记"}
        </p>
      </div>

      {(Object.keys(FIELD_META) as FieldKey[]).map((key) => (
        <FieldPanel
          key={key}
          projectId={project.id}
          field={key}
          label={FIELD_META[key].label}
          placeholder={FIELD_META[key].placeholder}
          emptyHint={FIELD_META[key].emptyHint}
          value={project[key]}
          onSaved={onChanged}
        />
      ))}

      <div className="info-panel">
        <div className="info-panel-head">
          <span className="info-panel-hint">干系人</span>
        </div>
        <StakeholderPanel projectId={project.id} stakeholders={stakeholders} onChanged={onChanged} />
      </div>
    </div>
  );
}
