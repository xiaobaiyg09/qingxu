import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Project, Task, TaskPriority } from "../../types";
import type { ScheduleDraft } from "../../calendar/scheduleRules";
import { formatScheduleSummary } from "../../calendar/formatSchedule";
import { toLocalDateString } from "../../localDate";
import { Icon } from "../../icons/Icon";
import { TaskDatePicker } from "./TaskDatePicker";
import { anchorPosition, type CalendarAnchor } from "../../calendar/popoverPosition";
import { nextTaskPriority, TASK_PRIORITY_ICON, TASK_PRIORITY_LABEL } from "../../taskPriority";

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
  initialSchedule, projects, lockedProjectId, onCreate, onClose, anchor,
}: {
  initialSchedule: ScheduleDraft;
  projects: Project[];
  lockedProjectId?: number;
  onCreate: (input: { title: string; projectId: number | null; notes: string | null; priority: TaskPriority; schedule: ScheduleDraft }) => Promise<boolean>;
  onClose: () => void;
  anchor?: Pick<CalendarAnchor, "top" | "left">;
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [projectId, setProjectId] = useState<number | null>(lockedProjectId ?? null);
  const [priority, setPriority] = useState<TaskPriority>("none");
  const [schedule, setSchedule] = useState(initialSchedule);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const titleRef = useRef<HTMLInputElement>(null);
  const dateButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const scheduleKey = [initialSchedule.schedule_type, initialSchedule.start_date, initialSchedule.start_time, initialSchedule.end_date, initialSchedule.end_time].join("|");

  useEffect(() => { titleRef.current?.focus(); }, []);

  // 选中新的日期/时间后，草稿字段和占位块同步到最新选区。
  useEffect(() => { setSchedule(initialSchedule); }, [scheduleKey]);

  useLayoutEffect(() => {
    if (!anchor || !panelRef.current?.parentElement) {
      setPosition(null);
      return;
    }
    let secondFrame = 0;
    const frame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        const panelElement = panelRef.current;
        const parent = panelElement?.parentElement;
        if (!panelElement || !parent) return;
        const bounds = parent.getBoundingClientRect();
        const panel = panelElement.getBoundingClientRect();
        const eventRect = parent.querySelector<HTMLElement>(".calendar-draft-event")?.getBoundingClientRect();
        setPosition(anchorPosition(
          eventRect && eventRect.width > 0 && eventRect.height > 0
            ? { top: eventRect.top - bounds.top, left: eventRect.left - bounds.left, width: eventRect.width, height: eventRect.height }
            : { ...anchor, width: 0, height: 0 },
          { width: bounds.width, height: bounds.height },
          { width: panel.width || 400, height: panel.height || 320 },
        ));
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      if (secondFrame) cancelAnimationFrame(secondFrame);
    };
  }, [anchor?.top, anchor?.left, scheduleKey]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !showDatePicker) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, showDatePicker]);

  const create = async () => {
    const value = title.trim();
    if (!value || saving) return;
    setSaving(true);
    setError("");
    const ok = await onCreate({ title: value, projectId: lockedProjectId ?? projectId, notes: notes || null, priority, schedule });
    setSaving(false);
    if (!ok) setError("任务创建失败，请重试");
  };

  const submitTitle = () => {
    if (saving) return;
    void create();
  };

  return (
    <div
      ref={panelRef}
      className="inline-detail docked floating calendar-draft"
      role="dialog"
      aria-label="新建任务"
      style={position ? { top: position.top, left: position.left, transform: "none" } : undefined}
    >
      <div className="td-bar">
        <button className="detail-close-btn" title="取消" aria-label="取消新建任务" onClick={onClose}>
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
            <div className="td-date-picker-popover">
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
        <button
          type="button"
          className="td-bar-btn td-priority"
          title={`优先级：${TASK_PRIORITY_LABEL[priority]}`}
          aria-label={`新任务优先级：${TASK_PRIORITY_LABEL[priority]}`}
          onClick={() => setPriority(nextTaskPriority)}
        >
          <Icon name={TASK_PRIORITY_ICON[priority]} />
        </button>
      </div>

      <div className="td-caption">
        <input
          ref={titleRef}
          className="td-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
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
          <label className="td-chip td-chip-list">
            <Icon name="normal-list" />
            {lockedProjectId == null ? (
              <select aria-label="所属项目" value={projectId ?? ""} onChange={(event) => setProjectId(event.target.value ? Number(event.target.value) : null)}>
                <option value="">收集箱</option>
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

      {error && <div className="calendar-quick-error" role="alert">{error}</div>}
    </div>
  );
}
