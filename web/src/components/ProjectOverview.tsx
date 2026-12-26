import { useState } from "react";
import type { Project, Stakeholder, Task } from "../types";
import { api } from "../api";
import { renderMarkdown } from "../lib/markdown";
import { MarkdownEditor } from "./MarkdownEditor";
import { StakeholderPanel } from "./StakeholderPanel";
import { Icon } from "../icons/Icon";

// feat-005：项目概览、下一步行动和干系人。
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
  const [expanded, setExpanded] = useState(false);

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
          <button type="button" className="btn btn-sm icon-btn" aria-label={`编辑${label}`} title={`编辑${label}`} onClick={() => { setError(""); setEditing(true); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.8V20h3.2L18.7 8.5l-3.2-3.2L4 16.8Zm17.7-10a.85.85 0 0 0 0-1.2l-2-2a.85.85 0 0 0-1.2 0l-1.6 1.6 3.2 3.2 1.6-1.6Z" /></svg></button>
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
        <>
          <div className={`editable-view${expanded ? " is-expanded" : " is-collapsed"}`} dangerouslySetInnerHTML={{ __html: renderMarkdown(value) }} />
          <button type="button" className="field-expand-btn" aria-expanded={expanded} onClick={() => setExpanded((open) => !open)}>{expanded ? "收起" : "展开"}</button>
        </>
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
  nextAction,
  onGoToTodo,
}: {
  project: Project;
  stakeholders: Stakeholder[];
  onChanged: () => void;
  nextAction?: Task;
  onGoToTodo?: () => void;
}) {
  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState("");
  const completeNextAction = async () => {
    if (!nextAction || completing) return;
    setCompleting(true); setCompleteError("");
    try {
      await api.patch(`/api/tasks/${nextAction.id}`, { status: "done" });
      onChanged();
    } catch { setCompleteError("完成失败，请重试。"); }
    finally { setCompleting(false); }
  };
  return (
    <div className="overview-stack">
      <div className={`info-panel overview-next-action${nextAction ? " has-next-action" : ""}`} aria-busy={completing}>
        <span className="next-action-mark" aria-hidden="true"><Icon name="flags" /></span>
        <div className="next-action-copy" key={nextAction?.id ?? "empty"}>
          <span className="next-action-eyebrow">项目下一步</span>
          {nextAction ? <>
            <h3>{nextAction.title}</h3>
            {nextAction.due_date && <span className="next-action-date"><Icon name="date-unselected" />{nextAction.due_date}</span>}
          </> : <p className="muted">{project.next_action_text ? `旧文本：${project.next_action_text}` : "尚未指定项目下一步 · 在待办中选择“设为项目下一步”"}</p>}
        </div>
        {nextAction
          ? <button type="button" className="btn next-action-complete" disabled={completing} onClick={() => void completeNextAction()}><Icon name="completed" /><span>{completing ? "完成中…" : "完成"}</span></button>
          : <button type="button" className="btn next-action-start" onClick={onGoToTodo}>去待办选择<span aria-hidden="true">↗</span></button>}
        {completeError && <p className="next-action-error" role="alert">{completeError}</p>}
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
