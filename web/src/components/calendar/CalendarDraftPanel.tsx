import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { GtdState, Project, Task, TaskPriority } from "../../types";
import type { ScheduleDraft } from "../../calendar/scheduleRules";
import { formatScheduleSummary } from "../../calendar/formatSchedule";
import { toLocalDateString } from "../../localDate";
import { Icon } from "../../icons/Icon";
import { TaskDatePicker } from "./TaskDatePicker";
import { anchorPosition, type CalendarAnchor } from "../../calendar/popoverPosition";
import { PriorityMenu } from "../PriorityMenu";

// 用排期草稿构造只读任务外壳，供 TaskDatePicker 复用同一套日期规则。
function draftTask(schedule: ScheduleDraft): Task {
  return {
    id: -1, title: "", project_id: null, status: "todo", priority: "none",
    due_date: schedule.due_date, schedule_type: schedule.schedule_type,
    start_date: schedule.start_date, end_date: schedule.end_date,
    start_time: schedule.start_time, end_time: schedule.end_time,
    notes: null, parent_id: null, sort_order: null, completed_at: null,
    created_at: "", updated_at: "",
  };
}

// 日历新建任务的统一详情草稿：与任务详情同栏同层级，取消不写库。
export function CalendarDraftPanel({
  initialSchedule, projects, lockedProjectId, onCreate, onClose, anchor, saveOnTitleBlur = false,
}: {
  initialSchedule: ScheduleDraft;
  projects: Project[];
  lockedProjectId?: number;
  saveOnTitleBlur?: boolean;
  onCreate: (input: { title: string; projectId: number | null; gtdState: GtdState; notes: string | null; priority: TaskPriority; schedule: ScheduleDraft }, shouldOpenDetails?: () => boolean) => Promise<boolean>;
  onClose: () => void;
  anchor?: Pick<CalendarAnchor, "top" | "left"> & Partial<Pick<CalendarAnchor, "width" | "height">>;
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [projectId, setProjectId] = useState<number | null>(lockedProjectId ?? null);
  const [gtdState, setGtdState] = useState<GtdState>("action");
  const [priority, setPriority] = useState<TaskPriority>("none");
  const [schedule, setSchedule] = useState(initialSchedule);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);
  const dismissAfterCreateRef = useRef(false);
  const [error, setError] = useState("");
  const titleRef = useRef<HTMLInputElement>(null);
  const dateButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const datePickerRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const scheduleKey = [initialSchedule.schedule_type, initialSchedule.start_date, initialSchedule.start_time, initialSchedule.end_date, initialSchedule.end_time].join("|");

  useEffect(() => { titleRef.current?.focus(); }, []);

  // 选中新的日期/时间后，草稿字段和占位块同步到最新选区。
  useEffect(() => { setSchedule(initialSchedule); }, [scheduleKey]);

  useLayoutEffect(() => {
    const panelElement = panelRef.current;
    const parent = panelElement?.parentElement;
    if (!anchor || !panelElement || !parent) {
      setPosition(null);
      return;
    }
    const bounds = parent.getBoundingClientRect();
    const panel = panelElement.getBoundingClientRect();
    const eventRect = parent.querySelector<HTMLElement>(".calendar-draft-event")?.getBoundingClientRect();
    setPosition(anchorPosition(
      eventRect && eventRect.width > 0 && eventRect.height > 0
        ? { top: eventRect.top - bounds.top, left: eventRect.left - bounds.left, width: eventRect.width, height: eventRect.height }
        : { ...anchor, width: anchor.width ?? 0, height: anchor.height ?? 0 },
      { width: bounds.width, height: bounds.height },
      { width: panel.width || 400, height: panel.height || 320 },
    ));
  }, [anchor?.top, anchor?.left, scheduleKey]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !showDatePicker && !submittingRef.current) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, showDatePicker]);

  const create = async () => {
    const value = title.trim();
    if (!value || submittingRef.current) return;
    submittingRef.current = true;
    setSaving(true);
    setError("");
    const ok = await onCreate({ title: value, projectId: lockedProjectId ?? projectId, gtdState, notes: notes || null, priority, schedule }, () => !dismissAfterCreateRef.current);
    setSaving(false);
    if (!ok) {
      submittingRef.current = false;
      dismissAfterCreateRef.current = false;
      setError("任务创建失败，请重试");
    }
  };

  const submitTitle = () => {
    if (saving) return;
    void create();
  };

  useEffect(() => {
    if (!saveOnTitleBlur) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Element;
      if (panelRef.current?.contains(target) || datePickerRef.current?.querySelector(".task-date-picker")?.contains(target) || target.closest(".calendar-draft-event")) return;
      // 本次点击用于关闭草稿，避免同时在时间轴创建另一份草稿。
      event.preventDefault();
      event.stopPropagation();
      dismissAfterCreateRef.current = true;
      if (!title.trim() && !submittingRef.current) onClose();
      else void create();
    };
    document.addEventListener("pointerdown", closeOutside, true);
    return () => document.removeEventListener("pointerdown", closeOutside, true);
  }, [saveOnTitleBlur, title, create, onClose]);

  return (
    <div
      ref={panelRef}
      className="inline-detail docked floating calendar-draft"
      role="dialog"
      aria-label="新建任务"
      aria-busy={saving}
      inert={saving}
      style={position ? { top: position.top, left: position.left, transform: "none" } : undefined}
    >
      <div className="td-bar">
        <button className="detail-close-btn" title="取消" aria-label="取消新建任务" onMouseDown={(event) => event.preventDefault()} onClick={onClose}>
          <Icon name="close" />
        </button>
        <button className="td-bar-btn td-check" disabled aria-label="新建任务尚未创建">
          <Icon name="checkbox" />
        </button>
        <div className="td-bar-btn td-date">
          <button ref={dateButtonRef} className="td-date-trigger" aria-label="编辑新任务日期和时间" onClick={() => setShowDatePicker((v) => !v)}>
            <Icon name="date-unselected" />
            <span>{formatScheduleSummary(schedule, toLocalDateString(new Date()))}</span>
          </button>
          {showDatePicker && createPortal(
            <div ref={datePickerRef} className="td-date-picker-popover">
              <TaskDatePicker
                task={draftTask(schedule)}
                today={toLocalDateString(new Date())}
                anchorRef={dateButtonRef}
                onSave={async (next) => { setSchedule(next); }}
                onClose={() => setShowDatePicker(false)}
              />
            </div>,
            panelRef.current?.closest(".project-detail") ?? panelRef.current?.closest(".main-content") ?? document.body,
          )}
        </div>
        <PriorityMenu priority={priority} onChange={setPriority} ariaLabelPrefix="新任务优先级" />
      </div>

      <div className="td-caption">
        <input
          ref={titleRef}
          className="td-title"
          value={title}
          disabled={saving}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={saveOnTitleBlur ? submitTitle : undefined}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submitTitle();
            }
          }}
          placeholder="准备做什么？"
          aria-label="新任务标题"
        />
      </div>

      <div className="td-section">
        <textarea
          className="td-content"
          rows={4}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="输入内容或使用 / 快速插入"
          aria-label="新任务正文"
        />
      </div>

      <div className="td-section td-tag-view">
        <div className="td-chip-row">
          <label className="td-chip td-chip-list">去向<select aria-label="任务去向" value={gtdState} onChange={(event) => setGtdState(event.target.value as GtdState)}><option value="action">行动</option><option value="inbox">收集箱</option><option value="waiting">等待</option><option value="reference">参考</option><option value="someday">将来也许</option></select></label>
          <label className="td-chip td-chip-list">
            <Icon name="normal-list" />
            {lockedProjectId == null ? (
              <select aria-label="所属项目" value={projectId ?? ""} onChange={(event) => setProjectId(event.target.value ? Number(event.target.value) : null)}>
                <option value="">未分类</option>
                <optgroup label="清单">
                  {projects.filter((project) => project.kind === "list").map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                </optgroup>
                <optgroup label="项目">
                  {projects.filter((project) => project.kind === "project").map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                </optgroup>
              </select>
            ) : (
              <span>{projects.find((project) => project.id === lockedProjectId)?.name ?? "当前项目"}</span>
            )}
          </label>
        </div>
      </div>

      {saving && <div className="td-section" role="status">正在保存…</div>}
      {error && <div className="calendar-quick-error" role="alert">{error}</div>}
    </div>
  );
}
