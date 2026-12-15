import { useState } from "react";
import type { Task, TaskStatus } from "../types";

const COLUMNS: { key: TaskStatus; label: string }[] = [
  { key: "todo", label: "待办" },
  { key: "doing", label: "进行中" },
  { key: "done", label: "已完成" },
];

const PRIORITY_LABEL: Record<string, string> = {
  none: "",
  low: "低",
  medium: "中",
  high: "高",
};

const PRIORITY_CLASS: Record<string, string> = {
  none: "priority-0",
  low: "priority-1",
  medium: "priority-2",
  high: "priority-3",
};

// 看板：拖拽卡片切换状态（PRD R2）。简化实现：HTML5 drag/drop。
export function KanbanBoard({
  tasks,
  onMove,
  onOpen,
}: {
  tasks: Task[];
  onMove: (taskId: number, status: TaskStatus) => void;
  onOpen: (taskId: number) => void;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const [didDrag, setDidDrag] = useState(false);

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
                onDragStart={() => { setDragging(t.id); setDidDrag(true); }}
                onDragEnd={() => { setDragging(null); setTimeout(() => setDidDrag(false), 0); }}
                onClick={() => { if (!didDrag) onOpen(t.id); }}
              >
                {t.title}
                {t.priority !== "none" && (
                  <span className={`kanban-priority ${PRIORITY_CLASS[t.priority]}`}>
                    {PRIORITY_LABEL[t.priority]}
                  </span>
                )}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
