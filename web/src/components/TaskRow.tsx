import type { Task } from "../types";
import { Icon } from "../icons/Icon";

// 滴答 checkbox 图标随优先级着色（p0 灰/p1 蓝/p2 橙/p3 红）
const PRIORITY_CLASS: Record<string, string> = {
  none: "priority-0",
  low: "priority-1",
  medium: "priority-2",
  high: "priority-3",
};

function formatDue(dueDate: string): string {
  // 滴答格式：12月2日 / 明天 / 今天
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
}: {
  task: Task;
  projectName?: string;
  subtaskInfo?: { done: number; total: number };
  onToggle: () => void;
  onOpen: () => void;
}) {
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

      {/* 圆角方形 checkbox（滴答官方图标，随优先级着色） */}
      <span className="task-check" onClick={(e) => { e.stopPropagation(); onToggle(); }}>
        {done ? (
          <span className={`checked-fill priority-bg-${PRIORITY_CLASS[task.priority]}`} style={{ background: "var(--dida-primary)" }}>
            <Icon name="completed" />
          </span>
        ) : (
          <Icon name="checkbox" className={PRIORITY_CLASS[task.priority]} />
        )}
      </span>

      <div className="task-inner">
        <div className="task-title">{task.title}</div>
        <div className="task-tips">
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
          {projectName && (
            <span className="task-tip">{projectName}</span>
          )}
          {task.due_date && (
            <span className={`task-tip due${overdue ? " overdue" : ""}`}>{formatDue(task.due_date)}</span>
          )}
        </div>
      </div>

      <span className="task-more">
        <Icon name="more-for-task" />
      </span>
    </div>
  );
}
