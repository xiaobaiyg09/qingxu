import { useState } from "react";
import type { Task } from "../types";

function toDateStr(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

// 日历视图：月视图 + 周视图（PRD 6.日历），有日期的任务按日期排布。
export function CalendarView({ tasks }: { tasks: Task[] }) {
  const [mode, setMode] = useState<"month" | "week">("month");
  const [offset, setOffset] = useState(0); // 月/周偏移
  const now = new Date();

  if (mode === "month") {
    const year = now.getFullYear();
    const month = now.getMonth() + offset;
    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: (number | null)[] = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    const dateStr = (day: number) =>
      `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

    return (
      <div>
        <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center" }}>
          <button className="btn" onClick={() => setMode("week")}>周视图</button>
          <button className="btn" onClick={() => setOffset(offset - 1)}>上月</button>
          <strong>{year}年{month + 1}月</strong>
          <button className="btn" onClick={() => setOffset(offset + 1)}>下月</button>
        </div>
        <div className="calendar">
          {WEEKDAYS.map((w) => (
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

  // 周视图：本周（周一起，偏移 offset 周）
  const weekStart = new Date(now);
  const dayOfWeek = now.getDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  weekStart.setDate(now.getDate() + diffToMonday + offset * 7);
  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    days.push(d);
  }

  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center" }}>
        <button className="btn" onClick={() => setMode("month")}>月视图</button>
        <button className="btn" onClick={() => setOffset(offset - 1)}>上周</button>
        <strong>{toDateStr(days[0])} ~ {toDateStr(days[6])}</strong>
        <button className="btn" onClick={() => setOffset(offset + 1)}>下周</button>
      </div>
      <div className="calendar" style={{ gridTemplateColumns: "repeat(7, 1fr)" }}>
        {days.map((d) => {
          const ds = toDateStr(d);
          const dayTasks = tasks.filter((t) => t.due_date === ds);
          const isToday = ds === toDateStr(new Date());
          return (
            <div key={ds} className="calendar-cell" style={isToday ? { borderColor: "var(--dida-primary)" } : undefined}>
              <div className="date-num">{WEEKDAYS[d.getDay()]} {d.getDate()}</div>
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
