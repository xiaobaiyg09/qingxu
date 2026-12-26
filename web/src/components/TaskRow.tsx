import { useEffect, useRef, useState } from "react";
import { GTD_LABELS } from "../gtdLabels";
import type { GtdState, Task } from "../types";
import { Icon } from "../icons/Icon";

// 滴答 checkbox 图标随优先级着色（p0 灰/p1 蓝/p2 橙/p3 红）
const PRIORITY_CLASS: Record<string, string> = {
  none: "priority-0",
  low: "priority-1",
  medium: "priority-2",
  high: "priority-3",
};

function formatDue(dueDate: string): string {
  // 滴答格式：12月2日 / 今天 / 明天
  const today = new Date();
  const [y, m, d] = dueDate.split("-").map(Number);
  const due = new Date(y, m - 1, d);
  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  if (isSameDay(due, today)) return "今天";
  if (isSameDay(due, tomorrow)) return "明天";
  const nowYear = today.getFullYear();
  if (y === nowYear) return `${m}月${d}日`;
  return `${y}年${m}月${d}日`;
}

export function TaskRow({
  task,
  projectName,
  subtaskInfo,
  onToggle,
  onOpen,
  onSetNextAction,
  onReprocess,
  onGtdStateChange,
  onDelete,
  isNextAction = false,
  nextActionSaving = false,
}: {
  task: Task;
  projectName?: string;
  subtaskInfo?: { done: number; total: number };
  onToggle: () => void;
  onOpen: () => void;
  onSetNextAction?: () => void;
  onReprocess?: () => void;
  onGtdStateChange?: (state: GtdState) => Promise<void>;
  onDelete?: () => void;
  isNextAction?: boolean;
  nextActionSaving?: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [savingGtd, setSavingGtd] = useState(false);
  const [gtdError, setGtdError] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent) => { if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setMenuOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", escape); };
  }, [menuOpen]);
  const done = task.status === "done";
  const overdue = task.overdue && !done;
  const hasSubtasks = subtaskInfo && subtaskInfo.total > 0;

  return (
    <div
      className={`task-row${done ? " done" : ""}`}
      onClick={onOpen}
      data-testid="task-row"
    >
      <span className="task-drag">
        <Icon name="drag" />
      </span>

      {/* 圆角方形 checkbox（滴答官方图标，随优先级着色；已完成换 completed 实心勾） */}
      <span className="task-check" onClick={(e) => { e.stopPropagation(); onToggle(); }}>
        {done ? (
          <Icon name="completed" className={PRIORITY_CLASS[task.priority]} />
        ) : (
          <Icon name="checkbox" className={PRIORITY_CLASS[task.priority]} />
        )}
      </span>

      <div className="task-inner">
        <div className="title-wrap">
          <div className="task-title">{task.title}</div>
        </div>
        <div className="task-tips">
          {task.gtd_state === "waiting" && <span className="task-tip">{task.waiting_for ? `等待：${task.waiting_for}` : "等待外部条件"}{task.review_date ? ` · 跟进 ${task.review_date}` : ""}</span>}
          {projectName && (
            <span className="task-tip project-hint">{projectName}</span>
          )}
          {hasSubtasks && (
            <span className="task-tip">
              <Icon name="subtask" className="mini-icon" />
              {subtaskInfo!.done}/{subtaskInfo!.total}
            </span>
          )}
          {task.notes && (
            <span className="task-tip">
              <Icon name="item-note" className="mini-icon" />
            </span>
          )}
          {task.due_date && (
            <span className={`task-tip due${overdue ? " overdue" : ""}`}>{formatDue(task.due_date)}</span>
          )}
        </div>
      </div>

      {task.gtd_state && <div className="task-gtd-control" onClick={event => event.stopPropagation()}>
        {onGtdStateChange ? <select
          className={"task-gtd-badge is-" + task.gtd_state}
          aria-label={"更改任务去向：" + task.title}
          value={task.gtd_state}
          disabled={savingGtd}
          onChange={async event => {
            const next = event.target.value as GtdState;
            if (next === task.gtd_state) return;
            setSavingGtd(true); setGtdError("");
            try { await onGtdStateChange(next); }
            catch { setGtdError("去向保存失败，请重试"); }
            finally { setSavingGtd(false); }
          }}
        >{Object.entries(GTD_LABELS).map(([state, label]) => <option key={state} value={state}>{label}</option>)}</select>
          : <span className={"task-gtd-badge is-" + task.gtd_state}>{GTD_LABELS[task.gtd_state]}</span>}
        {savingGtd && <span className="task-gtd-feedback" role="status">保存中…</span>}
        {gtdError && <span className="task-gtd-feedback is-error" role="alert">{gtdError}</span>}
      </div>}
      {onSetNextAction && <button
        type="button"
        className="task-next-action"
        aria-pressed={isNextAction}
        disabled={done || overdue || isNextAction || nextActionSaving}
        title={done ? "已完成任务不能设为项目下一步" : overdue ? "已逾期任务不能设为项目下一步" : isNextAction ? "当前选定的项目下一步" : "设为项目下一步；若项目已有选择，将替换当前项"}
        onClick={(event) => { event.stopPropagation(); onSetNextAction(); }}
      >{isNextAction ? "项目下一步" : "设为项目下一步"}</button>}
      {(onReprocess || onDelete) ? <div className="task-row-menu" ref={menuRef} onClick={event => event.stopPropagation()}>
        <button type="button" className="task-more" aria-label={`任务操作：${task.title}`} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Icon name="more-for-task" /></button>
        {menuOpen && <div className="task-row-menu-popover" role="menu">
          {onReprocess && <button role="menuitem" onClick={() => { setMenuOpen(false); onReprocess(); }}>更改去向</button>}
          {onDelete && <button role="menuitem" onClick={() => { setMenuOpen(false); onDelete(); }}>删除任务</button>}
        </div>}
      </div> : <span className="task-more"><Icon name="more-for-task" /></span>}
    </div>
  );
}
