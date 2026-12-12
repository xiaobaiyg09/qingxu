import type { Task } from "../types";

// 旗帜优先级（滴答清单风格：红/橙/蓝/灰）
const FLAG: Record<string, { color: string; label: string }> = {
  high: { color: "#ef4444", label: "高" },
  medium: { color: "#f59e0b", label: "中" },
  low: { color: "#3b82f6", label: "低" },
  none: { color: "#cbd5e1", label: "无" },
};

const TAG_COLORS = ["#eff6ff", "#f0fdf4", "#fef3c7", "#fce7f3", "#f1f5f9"];

export function TaskRow({
  task,
  onToggle,
  onEdit,
  onCyclePriority,
  subtaskInfo,
}: {
  task: Task;
  onToggle: () => void;
  onEdit: () => void;
  onCyclePriority: () => void;
  subtaskInfo?: { done: number; total: number };
}) {
  const cls = [
    "task-row",
    task.status === "done" ? "done" : "",
    task.overdue ? "overdue" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const flag = FLAG[task.priority] ?? FLAG.none;
  const hasSubtasks = subtaskInfo && subtaskInfo.total > 0;

  return (
    <div className={cls} onClick={onEdit}>
      <input
        type="checkbox"
        className="round-checkbox"
        checked={task.status === "done"}
        onChange={(e) => {
          e.stopPropagation();
          onToggle();
        }}
      />
      <span className="task-title">{task.title}</span>
      {(task.tags ?? []).map((t, i) => (
        <span
          key={t}
          className="tag-chip"
          style={{ background: TAG_COLORS[i % TAG_COLORS.length], color: "#475569" }}
        >
          {t}
        </span>
      ))}
      {hasSubtasks && (
        <span
          className="subtask-count"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
        >
          {subtaskInfo!.done}/{subtaskInfo!.total}
        </span>
      )}
      {task.due_date && <span className="task-due">{task.due_date.slice(5)}</span>}
      <span
        className={`priority-flag ${task.priority}`}
        title={`优先级：${flag.label}`}
        onClick={(e) => {
          e.stopPropagation();
          onCyclePriority();
        }}
      >
        ⚑
      </span>
    </div>
  );
}
