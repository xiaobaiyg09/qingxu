import type { Task } from "../types";

const PRIORITY_LABEL: Record<string, string> = {
  high: "高",
  medium: "中",
  low: "低",
  none: "",
};

export function TaskRow({
  task,
  onToggle,
  onEdit,
}: {
  task: Task;
  onToggle: () => void;
  onEdit: () => void;
}) {
  const cls = [
    "task-row",
    task.status === "done" ? "done" : "",
    task.overdue ? "overdue" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={cls} onClick={onEdit}>
      <input
        type="checkbox"
        className="task-checkbox"
        checked={task.status === "done"}
        onChange={(e) => {
          e.stopPropagation();
          onToggle();
        }}
      />
      <span className="task-title">{task.title}</span>
      {task.priority !== "none" && (
        <span className={`priority-badge ${task.priority}`}>{PRIORITY_LABEL[task.priority]}</span>
      )}
      {task.due_date && <span style={{ fontSize: 12, color: "#64748b" }}>{task.due_date}</span>}
      {task.overdue && task.status !== "done" && (
        <span className="stuck-badge">逾期</span>
      )}
    </div>
  );
}
