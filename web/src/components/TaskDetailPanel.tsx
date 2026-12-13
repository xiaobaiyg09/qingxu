import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import type { Task, Project, Tag } from "../types";
import { Icon } from "../icons/Icon";
import { TaskDatePicker } from "./calendar/TaskDatePicker";
import { formatScheduleSummary } from "../calendar/formatSchedule";
import type { ScheduleDraft } from "../calendar/scheduleRules";
import { toLocalDateString } from "../localDate";
import {
  closeSchedulePicker, createScheduleSync, detailStateFromTask, observeScheduleProps, saveScheduleLocally,
  scheduleFingerprint,
} from "./taskDetailState";

const PRIORITY_CYCLE = ["none", "low", "medium", "high"] as const;

// 优先级图标对应滴答 priority-0/1/2/3（p0 灰 / p1 蓝 / p2 橙 / p3 红）
const PRIORITY_ICON: Record<string, string> = {
  none: "priority-0",
  low: "priority-1",
  medium: "priority-2",
  high: "priority-3",
};

const PRIORITY_LABEL: Record<string, string> = {
  none: "无",
  low: "低",
  medium: "中",
  high: "高",
};

// 任务详情面板（滴答结构：header 工具栏 → 标题 → 正文 → 清单/标签 → 子任务）
export function TaskDetailPanel({
  task,
  projects,
  tags,
  onTagsChanged,
  onChanged,
  onClose,
  docked,
}: {
  task: Task;
  projects: Project[];
  tags?: Tag[];
  onTagsChanged?: () => void | Promise<void>;
  onChanged: () => void;
  onClose?: () => void;
  docked?: boolean;
}) {
  const [title, setTitle] = useState(task.title);
  const [projectId, setProjectId] = useState(task.project_id);
  const [priority, setPriority] = useState(task.priority);
  const [savedSchedule, setSavedSchedule] = useState(task);
  const scheduleSyncRef = useRef(createScheduleSync(task));
  const [notes, setNotes] = useState(task.notes ?? "");
  const [loadedTags, setLoadedTags] = useState<Tag[]>([]);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [newTag, setNewTag] = useState("");
  const [subtasks, setSubtasks] = useState<Task[]>([]);
  const [newSubtask, setNewSubtask] = useState("");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const dateButtonRef = useRef<HTMLButtonElement>(null);

  const done = task.status === "done";
  const overdue = !!task.overdue && !done;

  useEffect(() => {
    const state = detailStateFromTask(task);
    setTitle(state.title);
    setProjectId(state.projectId);
    setPriority(state.priority);
    setSavedSchedule(state.savedSchedule);
    scheduleSyncRef.current = createScheduleSync(task);
    setNotes(state.notes);
    setShowDatePicker(false);
    api.get<Task[]>(`/api/tasks?parent_id=${task.id}`).then(setSubtasks).catch(() => {});
  }, [task.id]);

  useEffect(() => {
    scheduleSyncRef.current = observeScheduleProps(scheduleSyncRef.current, task, showDatePicker);
    setSavedSchedule(scheduleSyncRef.current.displayed);
  }, [scheduleFingerprint(task), showDatePicker]);

  useEffect(() => {
    api.get<Tag[]>(`/api/tasks/${task.id}/tags`).then((t) => setSelectedTags(t.map((x) => x.id))).catch(() => {});
  }, [task.id, tags]);

  // Esc 关闭详情：日期选择器打开时先由选择器处理，避免一次关闭两层。
  useEffect(() => {
    if (!onClose) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !showDatePicker) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, showDatePicker]);

  useEffect(() => {
    if (tags) return;
    api.get<Tag[]>("/api/tags").then(setLoadedTags).catch(() => {});
  }, [tags]);

  const availableTags = tags ?? loadedTags;

  const saveField = async (payload: Record<string, unknown>) => {
    await api.patch(`/api/tasks/${task.id}`, payload);
    onChanged();
  };

  const saveSchedule = async (schedule: ScheduleDraft) => {
    const updated = await api.patch<Task>(`/api/tasks/${task.id}`, schedule);
    scheduleSyncRef.current = saveScheduleLocally(scheduleSyncRef.current, updated);
    setSavedSchedule(scheduleSyncRef.current.displayed);
    onChanged();
  };

  const closeDatePicker = () => {
    scheduleSyncRef.current = closeSchedulePicker(scheduleSyncRef.current);
    setSavedSchedule(scheduleSyncRef.current.displayed);
    setShowDatePicker(false);
  };

  const toggleDone = async () => {
    await saveField({ status: done ? "todo" : "done" });
  };

  const cyclePriority = async () => {
    const idx = PRIORITY_CYCLE.indexOf(priority as any);
    const next = PRIORITY_CYCLE[(idx + 1) % PRIORITY_CYCLE.length];
    setPriority(next);
    await saveField({ priority: next });
  };

  const addTag = async () => {
    if (!newTag.trim()) return;
    const t = await api.post<Tag>("/api/tags", { name: newTag.trim() });
    const next = selectedTags.includes(t.id) ? selectedTags : [...selectedTags, t.id];
    setSelectedTags(next);
    await api.put(`/api/tasks/${task.id}/tags`, { tag_ids: next });
    setNewTag("");
    await onTagsChanged?.();
    onChanged();
  };

  const toggleTag = async (tagId: number) => {
    const next = selectedTags.includes(tagId)
      ? selectedTags.filter((x) => x !== tagId)
      : [...selectedTags, tagId];
    setSelectedTags(next);
    await api.put(`/api/tasks/${task.id}/tags`, { tag_ids: next });
    onChanged();
  };

  const addSubtask = async () => {
    if (!newSubtask.trim()) return;
    await api.post("/api/tasks", { title: newSubtask.trim(), parent_id: task.id, project_id: task.project_id });
    setNewSubtask("");
    api.get<Task[]>(`/api/tasks?parent_id=${task.id}`).then(setSubtasks).catch(() => {});
    onChanged();
  };

  const toggleSubtask = async (sub: Task) => {
    const newStatus = sub.status === "done" ? "todo" : "done";
    await api.patch(`/api/tasks/${sub.id}`, { status: newStatus });
    api.get<Task[]>(`/api/tasks?parent_id=${task.id}`).then(setSubtasks).catch(() => {});
    onChanged();
  };

  const removeSubtask = async (sub: Task) => {
    await api.delete(`/api/tasks/${sub.id}`);
    api.get<Task[]>(`/api/tasks?parent_id=${task.id}`).then(setSubtasks).catch(() => {});
    onChanged();
  };

  return (
    <div className={`inline-detail${docked ? " docked" : ""}`} onClick={(e) => e.stopPropagation()}>
      {/* header 工具栏：完成态 + 日期 + 优先级（滴答 td-bar） */}
      <div className="td-bar">
        {onClose && (
          <button className="detail-close-btn" title="关闭" aria-label="关闭任务详情" onClick={onClose}>
            <Icon name="close" />
          </button>
        )}
        <button className="td-bar-btn td-check" title={done ? "标记未完成" : "标记完成"} onClick={toggleDone}>
          <Icon name={done ? "completed" : "checkbox"} className={`priority-${priority === "none" ? 0 : ["low", "medium", "high"].indexOf(priority) + 1}`} />
        </button>

        <div className="td-bar-btn td-date">
          <button ref={dateButtonRef} className="td-date-trigger" aria-label="编辑任务日期和时间" onClick={() => setShowDatePicker((v) => !v)}>
            <Icon name="date-unselected" className={overdue ? "overdue" : ""} />
            <span className={overdue ? "overdue" : ""}>
              {formatScheduleSummary(savedSchedule, toLocalDateString(new Date()))}
            </span>
          </button>
          {showDatePicker && (
            <div className="td-date-picker-popover">
              <TaskDatePicker
                task={savedSchedule}
                today={toLocalDateString(new Date())}
                anchorRef={dateButtonRef}
                onSave={saveSchedule}
                onClose={closeDatePicker}
              />
            </div>
          )}
        </div>

        <button className="td-bar-btn td-priority" title={`优先级：${PRIORITY_LABEL[priority]}`} onClick={cyclePriority}>
          <Icon name={PRIORITY_ICON[priority]} />
        </button>
      </div>

      {/* 标题（19px 粗体，可编辑） */}
      <div className="td-caption">
        <input
          className="td-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => saveField({ title: title.trim() || task.title })}
          placeholder="任务标题"
        />
      </div>

      {/* 正文 */}
      <div className="td-section">
        <textarea
          className="td-content"
          rows={4}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => saveField({ notes: notes || null })}
          placeholder="输入内容或使用 / 快速插入"
        />
      </div>

      {/* 清单 + 标签 */}
      <div className="td-section td-tag-view">
        <div className="td-chip-row">
          <label className="td-chip td-chip-list">
            <Icon name="normal-list" />
            <select
              value={projectId ?? ""}
              onChange={(e) => {
                const v = e.target.value ? Number(e.target.value) : null;
                setProjectId(v);
                saveField({ project_id: v });
              }}
            >
              <option value="">收集箱</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>

          {availableTags.filter((t) => selectedTags.includes(t.id)).map((t) => (
              <span key={t.id} className="td-chip-group on">
                <span className="td-chip on">
                  <Icon name="tag" />
                  {t.name}
                </span>
                  <button
                    className="td-chip-x"
                    onClick={() => toggleTag(t.id)}
                    title={`从当前任务移除“${t.name}”`}
                    aria-label={`从当前任务移除标签“${t.name}”`}
                  >
                    <Icon name="close" />
                  </button>
              </span>
          ))}

          <input
            className="td-chip-input"
            placeholder="添加标签…"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") addTag(); }}
            list={`task-${task.id}-tag-options`}
          />
          <datalist id={`task-${task.id}-tag-options`}>
            {availableTags.filter((t) => !selectedTags.includes(t.id)).map((t) => <option key={t.id} value={t.name} />)}
          </datalist>
        </div>
      </div>

      {/* 子任务 */}
      <div className="td-section">
        <div className="td-section-title">
          <Icon name="subtask" />
          子任务
          {subtasks.length > 0 && <span className="td-section-count">{subtasks.filter((s) => s.status === "done").length}/{subtasks.length}</span>}
        </div>

        {subtasks.map((sub) => (
          <div key={sub.id} className="td-subtask-row">
            <button
              className={`td-subtask-check${sub.status === "done" ? " done" : ""}`}
              onClick={() => toggleSubtask(sub)}
              aria-label={sub.status === "done" ? "标记未完成" : "标记完成"}
            >
              {sub.status === "done" && <Icon name="completed" />}
            </button>
            <span className={sub.status === "done" ? "done" : ""}>{sub.title}</span>
            <button className="td-subtask-del" onClick={() => removeSubtask(sub)} title="删除">
              <Icon name="close" />
            </button>
          </div>
        ))}

        <div className="td-subtask-add">
          <span className="td-subtask-check" />
          <input
            placeholder="添加子任务…"
            value={newSubtask}
            onChange={(e) => setNewSubtask(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") addSubtask(); }}
          />
        </div>
      </div>
    </div>
  );
}
