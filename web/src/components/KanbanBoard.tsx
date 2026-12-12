import { useState } from "react";
import type { Task, TaskStatus } from "../types";

const COLUMNS: { key: TaskStatus; label: string }[] = [
  { key: "todo", label: "待办" },
  { key: "doing", label: "进行中" },
  { key: "done", label: "已完成" },
];

// 看板：拖拽卡片切换状态（PRD R2）。简化实现：点击卡片上的按钮切换，拖拽用 HTML5 drag/drop。
export function KanbanBoard({
  tasks,
  onMove,
}: {
  tasks: Task[];
  onMove: (taskId: number, status: TaskStatus) => void;
}) {
  const [dragging, setDragging] = useState<number | null>(null);

  const handleDrop = (status: TaskStatus) => {
    if (dragging != null) {
      onMove(dragging, status);
      setDragging(null);
    }
  };

  return (
    <div className="kanban">
      {COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => t.status === col.key);
        return (
          <div
            key={col.key}
            className="kanban-col"
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => handleDrop(col.key)}
          >
            <h3>{col.label} ({colTasks.length})</h3>
            {colTasks.map((t) => (
              <div
                key={t.id}
                className="kanban-card"
                draggable
                onDragStart={() => setDragging(t.id)}
                onDragEnd={() => setDragging(null)}
              >
                {t.title}
                {t.priority !== "none" && <span className={`priority-badge ${t.priority}`} style={{ marginLeft: 8 }}>{t.priority}</span>}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
