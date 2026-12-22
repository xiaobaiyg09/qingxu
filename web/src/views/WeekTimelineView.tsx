import { getWeekRange, shiftWeekRange } from "../../../shared/weekRange";
import { useEffect, useState } from "react";
import { api } from "../api";
import type { Task } from "../types";

export function WeekTimelineView({ weekOffset, onWeekOffsetChange }: {
  weekOffset: number;
  onWeekOffsetChange: (offset: number) => void;
}) {
  const now = new Date();
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  const selectedWeek = shiftWeekRange(getWeekRange(getWeekRange(today).start), weekOffset);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = () => {
    setLoading(true);
    setError(false);
    api.get<Task[]>(`/api/tasks?range_start=${selectedWeek.start}&range_end=${selectedWeek.end}`)
      .then(setTasks)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(load, [selectedWeek.start, selectedWeek.end]);

  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${selectedWeek.start}T12:00:00`);
    date.setDate(date.getDate() + index);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });

  return (
    <section className="week-timeline-placeholder">
      <div className="week-timeline-nav">
        <button className="btn" aria-label="前一周" onClick={() => onWeekOffsetChange(weekOffset - 1)}>‹</button>
        <span>{selectedWeek.start} — {selectedWeek.end}</span>
        <button className="btn" aria-label="后一周" onClick={() => onWeekOffsetChange(weekOffset + 1)}>›</button>
        <button className="btn" onClick={() => onWeekOffsetChange(0)}>今天</button>
      </div>
      {error ? (
        <div className="week-timeline-empty"><span>加载失败 <button className="btn" onClick={load}>重试</button></span></div>
      ) : loading ? (
        <div className="week-timeline-empty">加载中…</div>
      ) : tasks.length === 0 ? (
        <div className="week-timeline-empty">本周暂无已排期任务</div>
      ) : (
        <div className="week-timeline-days">
          {weekDays.map((day) => <div className="week-timeline-day" key={day}>
            <strong>{day}</strong>
            {tasks.filter((task) => task.start_date === day).map((task) => <div className="week-timeline-task" key={task.id}>{task.title}</div>)}
          </div>)}
        </div>
      )}
    </section>
  );
}
