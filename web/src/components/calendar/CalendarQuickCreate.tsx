import { useEffect, useRef, useState } from "react";
import type { Project } from "../../types";
import { selectionToSchedule, type TimeSelection } from "../../calendar/quickCreate";
import { formatScheduleSummary } from "../../calendar/formatSchedule";
import { toLocalDateString } from "../../localDate";

export function CalendarQuickCreate({
  selection, projects, lockedProjectId, onCreate, onCancel,
}: {
  selection: TimeSelection;
  projects: Project[];
  lockedProjectId?: number;
  onCreate: (input: { title: string; projectId: number | null; schedule: ReturnType<typeof selectionToSchedule> }) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState<number | null>(lockedProjectId ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const schedule = selectionToSchedule(selection);
  const lockedProject = lockedProjectId == null ? undefined : projects.find((project) => project.id === lockedProjectId);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const submit = async () => {
    const value = title.trim();
    if (!value || saving) return;
    setSaving(true);
    setError("");
    const ok = await onCreate({ title: value, projectId: lockedProjectId ?? projectId, schedule });
    setSaving(false);
    if (!ok) setError("创建失败，请重试");
  };

  return (
    <div className="calendar-quick-create" role="dialog" aria-label="快速创建任务">
      <input
        ref={inputRef}
        aria-label="快速创建任务标题"
        placeholder="任务标题"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") void submit();
          if (event.key === "Escape") onCancel();
        }}
      />
      <div className="calendar-quick-summary">{formatScheduleSummary(schedule, toLocalDateString(new Date()))}</div>
      {lockedProjectId == null ? (
        <select aria-label="所属项目" value={projectId ?? ""} onChange={(event) => setProjectId(event.target.value ? Number(event.target.value) : null)}>
          <option value="">收集箱</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
      ) : (
        <span className="calendar-quick-locked">{lockedProject?.name ?? "当前项目"}</span>
      )}
      {error && <div className="calendar-quick-error" role="alert">{error}</div>}
      <div className="calendar-quick-actions">
        <button type="button" onClick={onCancel}>取消</button>
        <button type="button" onClick={() => void submit()} disabled={saving || !title.trim()}>{saving ? "创建中" : "创建"}</button>
      </div>
    </div>
  );
}
