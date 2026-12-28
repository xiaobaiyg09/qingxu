import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../api";
import type { Task, Project, Tag } from "../types";
import { Icon } from "../icons/Icon";
import { TaskDatePicker } from "./calendar/TaskDatePicker";
import { formatScheduleSummary } from "../calendar/formatSchedule";
import type { ScheduleDraft } from "../calendar/scheduleRules";
import { toLocalDateString } from "../localDate";
import { PriorityMenu } from "./PriorityMenu";
import { MarkdownEditor } from "./MarkdownEditor";
import { anchorPosition, type CalendarAnchor } from "../calendar/popoverPosition";
import {
  closeSchedulePicker, createScheduleSync, detailStateFromTask, observeScheduleProps, saveScheduleLocally,
  scheduleFingerprint,
} from "./taskDetailState";

// 任务详情面板（滴答结构：header 工具栏 → 标题 → 正文 → 清单/标签 → 子任务）
export function TaskDetailPanel({
  task,
  projects,
  tags,
  onTagsChanged,
  onChanged,
  onClose,
  docked,
  floating,
  panelStyle,
  floatingAnchor,
}: {
  task: Task;
  projects: Project[];
  tags?: Tag[];
  onTagsChanged?: () => void | Promise<void>;
  onChanged: () => void;
  onClose?: () => void;
  docked?: boolean;
  floating?: boolean;
  panelStyle?: import("react").CSSProperties;
  floatingAnchor?: CalendarAnchor | null;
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
  const [tagSuggestionsOpen, setTagSuggestionsOpen] = useState(false);
  const [activeTagSuggestion, setActiveTagSuggestion] = useState(0);
  const [subtasks, setSubtasks] = useState<Task[]>([]);
  const [newSubtask, setNewSubtask] = useState("");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [taskMenu, setTaskMenu] = useState<{ x: number; y: number } | null>(null);
  const taskMenuRef = useRef<HTMLDivElement>(null);
  const dateButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [calculatedFloatingStyle, setCalculatedFloatingStyle] = useState<import("react").CSSProperties>();

  const done = task.status === "done";
  const overdue = !!task.overdue && !done;

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const parent = panel?.parentElement;
    if (!floating || !floatingAnchor || !panel || !parent) {
      setCalculatedFloatingStyle(undefined);
      return;
    }
    const bounds = parent.getBoundingClientRect();
    const size = panel.getBoundingClientRect();
    const next = anchorPosition(floatingAnchor, { width: bounds.width, height: bounds.height }, { width: size.width, height: size.height });
    setCalculatedFloatingStyle({ top: next.top, left: next.left, transform: "none" });
  }, [floating, floatingAnchor?.top, floatingAnchor?.left, floatingAnchor?.width, floatingAnchor?.height, task.id]);

  useEffect(() => {
    const state = detailStateFromTask(task);
    setTitle(state.title);
    setProjectId(state.projectId);
    setPriority(state.priority);
    setSavedSchedule(state.savedSchedule);
    scheduleSyncRef.current = createScheduleSync(task);
    setNotes(state.notes);
    setShowDatePicker(false);
    setNewTag("");
    setTagSuggestionsOpen(false);
    setActiveTagSuggestion(0);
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
    // 捕获阶段晚于浮层自身处理，用事件是否已被浮层消费来避免一次关闭两层。
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, showDatePicker]);

  useEffect(() => {
    if (tags) return;
    api.get<Tag[]>("/api/tags").then(setLoadedTags).catch(() => {});
  }, [tags]);

  const availableTags = tags ?? loadedTags;
  const normalizedTagQuery = newTag.trim().toLocaleLowerCase();
  const tagSuggestions = availableTags
    .filter((tag) => !selectedTags.includes(tag.id) && (!normalizedTagQuery || tag.name.toLocaleLowerCase().includes(normalizedTagQuery)))
    .slice(0, 8);
  const exactTagExists = availableTags.some((tag) => tag.name.toLocaleLowerCase() === normalizedTagQuery);
  const canCreateTag = !!normalizedTagQuery && !exactTagExists;
  const tagSuggestionCount = tagSuggestions.length + (canCreateTag ? 1 : 0);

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

  const addTag = async () => {
    if (!newTag.trim()) return;
    const t = await api.post<Tag>("/api/tags", { name: newTag.trim() });
    const next = selectedTags.includes(t.id) ? selectedTags : [...selectedTags, t.id];
    setSelectedTags(next);
    await api.put(`/api/tasks/${task.id}/tags`, { tag_ids: next });
    setNewTag("");
    setTagSuggestionsOpen(false);
    setActiveTagSuggestion(0);
    await onTagsChanged?.();
    onChanged();
  };

  const selectTagSuggestion = async (tag: Tag) => {
    if (selectedTags.includes(tag.id)) return;
    const next = [...selectedTags, tag.id];
    setSelectedTags(next);
    await api.put("/api/tasks/" + task.id + "/tags", { tag_ids: next });
    setNewTag("");
    setTagSuggestionsOpen(false);
    setActiveTagSuggestion(0);
    onChanged();
  };

  const onTagInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setTagSuggestionsOpen(false);
      return;
    }
    if (event.key === "ArrowDown" && tagSuggestionsOpen && tagSuggestionCount) {
      event.preventDefault();
      setActiveTagSuggestion((index) => Math.min(index + 1, tagSuggestionCount - 1));
      return;
    }
    if (event.key === "ArrowUp" && tagSuggestionsOpen && tagSuggestionCount) {
      event.preventDefault();
      setActiveTagSuggestion((index) => Math.max(index - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (tagSuggestions[activeTagSuggestion]) void selectTagSuggestion(tagSuggestions[activeTagSuggestion]);
      else if (newTag.trim() && !exactTagExists) void addTag();
    }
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

  const removeTask = async () => {
    await api.delete(`/api/tasks/${task.id}`);
    onChanged();
    onClose?.();
  };

  useEffect(() => {
    if (!taskMenu) return;
    const closeOutside = (event: PointerEvent) => {
      if (!taskMenuRef.current?.contains(event.target as Node)) setTaskMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setTaskMenu(null); };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [taskMenu]);

  return (
    <div
      className={`inline-detail${docked ? " docked" : ""}${floating ? " floating" : ""}`}
      role={floating ? "dialog" : undefined}
      aria-label={floating ? "任务详情" : undefined}
      ref={panelRef}
      style={calculatedFloatingStyle ?? panelStyle}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(event) => { event.preventDefault(); setTaskMenu({ x: event.clientX, y: event.clientY }); }}
    >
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
          {showDatePicker && createPortal(
            <div className="td-date-picker-popover">
              <TaskDatePicker
                task={savedSchedule}
                today={toLocalDateString(new Date())}
                anchorRef={dateButtonRef}
                onSave={saveSchedule}
                onClose={closeDatePicker}
              />
            </div>,
            panelRef.current?.closest(".project-detail") ?? panelRef.current?.closest(".main-content") ?? document.body,
          )}
        </div>

        <PriorityMenu priority={priority} onChange={(next) => { setPriority(next); void saveField({ priority: next }); }} />
      </div>
      {taskMenu && <div ref={taskMenuRef} className="task-context-menu" role="menu" style={{ left: taskMenu.x, top: taskMenu.y }}>
        <button type="button" role="menuitem" onClick={() => void removeTask()}>删除任务</button>
      </div>}

      {/* 标题（19px 粗体，可编辑） */}
      <div className="td-caption">
        <textarea
          className="td-title"
          rows={1}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => saveField({ title: title.trim() || task.title })}
          placeholder="任务标题"
        />
      </div>

      {/* 正文 */}
      <div className="td-section">
        <MarkdownEditor
          value={notes}
          onSave={(raw) => { setNotes(raw); void saveField({ notes: raw || null }); }}
          onCancel={() => {}}
          livePreview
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
              <option value="">未分类</option>
              {/* feat-006 S-05：清单区在前、项目区在后（PRD C3） */}
              <optgroup label="清单">
                {projects.filter((p) => p.kind === "list").map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </optgroup>
              <optgroup label="项目">
                {projects.filter((p) => p.kind === "project").map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </optgroup>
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

          <div className="td-chip-autocomplete" onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTagSuggestionsOpen(false);
          }}>
            <input
              className="td-chip-input"
              placeholder="添加标签…"
              value={newTag}
              aria-label="添加标签"
              aria-expanded={tagSuggestionsOpen}
              aria-controls={"task-" + task.id + "-tag-suggestions"}
              aria-autocomplete="list"
              onFocus={() => { setTagSuggestionsOpen(true); setActiveTagSuggestion(0); }}
              onChange={(e) => { setNewTag(e.target.value); setTagSuggestionsOpen(true); setActiveTagSuggestion(0); }}
              onKeyDown={onTagInputKeyDown}
            />
            {tagSuggestionsOpen && (tagSuggestions.length > 0 || (newTag.trim() && !exactTagExists)) && (
              <div className="td-chip-suggestions" id={"task-" + task.id + "-tag-suggestions"} role="listbox" aria-label="标签候选">
                {tagSuggestions.map((tag, index) => (
                  <button
                    key={tag.id}
                    type="button"
                    role="option"
                    aria-selected={index === activeTagSuggestion}
                    className={index === activeTagSuggestion ? "active" : ""}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => void selectTagSuggestion(tag)}
                  >{tag.name}</button>
                ))}
                {newTag.trim() && !exactTagExists && (
                  <button
                    type="button"
                    role="option"
                    aria-selected={activeTagSuggestion === tagSuggestions.length}
                    className={activeTagSuggestion === tagSuggestions.length ? "active create" : "create"}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => void addTag()}
                  >创建“{newTag.trim()}”</button>
                )}
              </div>
            )}
          </div>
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
