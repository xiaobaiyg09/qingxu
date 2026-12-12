import { useState } from "react";
import type { Task } from "../types";

// 日历视图：月视图，有日期的任务按日期排布（PRD 6.日历）。
export function CalendarView({ tasks }: { tasks: Task[] }) {
  const [offset, setOffset] = useState(0); // 0=本月
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + offset;

  const firstDay = new Date(year, month, 1);
  const startWeekday = firstDay.getDay(); // 0=周日
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const dateStr = (day: number) =>
    `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center" }}>
        <button className="btn" onClick={() => setOffset(offset - 1)}>上月</button>
        <strong>{year}年{month + 1}月</strong>
        <button className="btn" onClick={() => setOffset(offset + 1)}>下月</button>
      </div>
      <div className="calendar">
        {["日", "一", "二", "三", "四", "五", "六"].map((w) => (
          <div key={w} style={{ textAlign: "center", fontSize: 12, color: "#64748b", padding: 4 }}>{w}</div>
        ))}
        {cells.map((day, i) => {
          if (day == null) return <div key={`empty-${i}`} />;
          const dayTasks = tasks.filter((t) => t.due_date === dateStr(day));
          return (
            <div key={day} className="calendar-cell">
              <div className="date-num">{day}</div>
              {dayTasks.map((t) => (
                <div key={t.id} className="calendar-task">{t.title}</div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
