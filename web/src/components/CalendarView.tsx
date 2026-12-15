import { useState } from "react";
import type { Task } from "../types";

function toDateStr(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

const WEEKDAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

// ISO 周数（滴答侧栏显示「第 N 周」）
function getWeekNumber(d: Date): number {
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dayNum = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - dayNum + 3);
  const firstThursday = new Date(date.getFullYear(), 0, 4);
  const firstDayNum = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDayNum + 3);
  return 1 + Math.round((date.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000));
}

// 日历视图（滴答 tk-calendar：月视图 + 周视图，任务块 18px 高，左侧 4px 色条）
export function CalendarView({ tasks, onOpen }: { tasks: Task[]; onOpen: (taskId: number) => void }) {
  const [mode, setMode] = useState<"month" | "week">("month");
  const [offset, setOffset] = useState(0);
  const now = new Date();
  const todayStr = toDateStr(now);

  const byDate = (ds: string) => tasks.filter((t) => t.due_date === ds);

  // ===== 月视图 =====
  if (mode === "month") {
    const year = now.getFullYear();
    const month = now.getMonth() + offset;
    const firstDay = new Date(year, month, 1);
    const startWeekday = (firstDay.getDay() + 6) % 7; // 周一=0
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: (number | null)[] = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);

    return (
      <div className="tk-calendar">
        <div className="cal-toolbar">
          <div className="cal-range-wrap">
            <strong className="cal-range">{year}年{month + 1}月</strong>
          </div>
          <div className="cal-actions">
            <button className="cal-icon-btn" title="新建任务"><span className="cal-add-box">+</span></button>
            <button className="cal-mode-btn" onClick={() => setMode("week")}>
              月 <span className="cal-mode-arrow">▾</span>
            </button>
            <div className="cal-switch-range">
              <button className="cal-nav-btn" onClick={() => setOffset(offset - 1)} title="上月">‹</button>
              <button className="cal-today-btn" onClick={() => setOffset(0)}>今天</button>
              <button className="cal-nav-btn" onClick={() => setOffset(offset + 1)} title="下月">›</button>
            </div>
          </div>
        </div>

        <div className="cal-day-labels">
          {WEEKDAYS.map((w, i) => (
            <div key={w} className={`cal-day-label${i >= 5 ? " weekend" : ""}`}>{w}</div>
          ))}
        </div>

        <div className="cal-month-grid">
          {cells.map((day, i) => {
            if (day == null) return <div key={`e${i}`} className="cal-month-cell empty" />;
            const date = new Date(year, month, day);
            const ds = toDateStr(date);
            const isToday = ds === todayStr;
            const isMonday = (date.getDay() + 6) % 7 === 0;
            const dayTasks = byDate(ds);
            return (
              <div key={day} className={`cal-month-cell${isToday ? " today" : ""}`}>
                <div className="cal-cell-head">
                  <span className={`cal-solar${isToday ? " today" : ""}`}>{day}</span>
                  {isMonday && <span className="cal-week-num">第 {getWeekNumber(date)} 周</span>}
                </div>
                <div className="cal-cell-tasks">
                  {dayTasks.slice(0, 4).map((t) => (
                    <div
                      key={t.id}
                      className={`cal-task${t.status === "done" ? " done" : ""} priority-${t.priority === "none" ? 0 : ["low", "medium", "high"].indexOf(t.priority) + 1}`}
                      title={t.title}
                      onClick={() => onOpen(t.id)}
                    >
                      <span className="cal-task-title">{t.title}</span>
                    </div>
                  ))}
                  {dayTasks.length > 4 && <div className="cal-task-more">+{dayTasks.length - 4}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ===== 周视图（滴答 tk-calendar week：左侧时间轴 68px + 顶部全天行 + 小时网格）=====
  const weekStart = new Date(now);
  const dayOfWeek = (now.getDay() + 6) % 7;
  weekStart.setDate(now.getDate() - dayOfWeek + offset * 7);
  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    days.push(d);
  }

  const rangeLabel = `${toDateStr(days[0])} ~ ${toDateStr(days[6])}`;
  const weekNum = getWeekNumber(days[0]);

  // 时间轴：00:00-07:00 折叠为一块，其后每小时一行（60px）
  const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];

  return (
    <div className="tk-calendar">
      <div className="cal-toolbar">
        <div className="cal-range-wrap">
          <strong className="cal-range">{rangeLabel}</strong>
        </div>
        <div className="cal-actions">
          <button className="cal-mode-btn" onClick={() => setMode("month")}>
            周 <span className="cal-mode-arrow">▾</span>
          </button>
          <div className="cal-switch-range">
            <button className="cal-nav-btn" onClick={() => setOffset(offset - 1)} title="上周">‹</button>
            <button className="cal-today-btn" onClick={() => setOffset(0)}>今天</button>
            <button className="cal-nav-btn" onClick={() => setOffset(offset + 1)} title="下周">›</button>
          </div>
        </div>
      </div>

      <div className="cal-week-view">
        {/* 左侧时间轴 */}
        <div className="cal-timeline">
          <div className="cal-timeline-week">第 {weekNum} 周</div>
          <div className="cal-timeline-tz">GMT+8</div>
          <div className="cal-timeline-hours">
            <div className="cal-timeline-block">
              <span>00:00</span>
              <br />
              <span>- 07:00</span>
            </div>
            {HOURS.map((h) => (
              <div key={h} className="cal-timeline-hour">
                {h === 12 ? "正午" : `${String(h).padStart(2, "0")}:00`}
              </div>
            ))}
          </div>
        </div>

        {/* 右侧 7 天 */}
        <div className="cal-week-main">
          {/* 全天行 */}
          <div className="cal-allday-row">
            <div className="cal-week-days">
              {days.map((d) => {
                const ds = toDateStr(d);
                const isToday = ds === todayStr;
                const allDay = byDate(ds);
                return (
                  <div key={ds} className={`cal-week-day${isToday ? " today" : ""}`}>
                    <span className={`cal-solar${isToday ? " today" : ""}`}>{d.getDate()}</span>
                    <span className="cal-week-day-name">{WEEKDAYS[(d.getDay() + 6) % 7]}</span>
                    <div className="cal-allday-tasks">
                      {allDay.map((t) => (
                        <div
                          key={t.id}
                          className={`cal-task${t.status === "done" ? " done" : ""} priority-${t.priority === "none" ? 0 : ["low", "medium", "high"].indexOf(t.priority) + 1}`}
                          title={t.title}
                          onClick={() => onOpen(t.id)}
                        >
                          <span className="cal-task-title">{t.title}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 小时网格 */}
          <div className="cal-hours-grid">
            {HOURS.map((h) => (
              <div key={h} className="cal-hour-row">
                {days.map((d) => (
                  <div key={toDateStr(d)} className="cal-hour-cell" />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
