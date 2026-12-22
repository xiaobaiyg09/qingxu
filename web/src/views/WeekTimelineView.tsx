import { getWeekRange, shiftWeekRange } from "../../../shared/weekRange";

export function WeekTimelineView({ weekOffset, onWeekOffsetChange }: {
  weekOffset: number;
  onWeekOffsetChange: (offset: number) => void;
}) {
  const now = new Date();
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  const selectedWeek = shiftWeekRange(getWeekRange(getWeekRange(today).start), weekOffset);

  return (
    <section className="week-timeline-placeholder">
      <div className="week-timeline-nav">
        <button className="btn" aria-label="前一周" onClick={() => onWeekOffsetChange(weekOffset - 1)}>‹</button>
        <span>{selectedWeek.start} — {selectedWeek.end}</span>
        <button className="btn" aria-label="后一周" onClick={() => onWeekOffsetChange(weekOffset + 1)}>›</button>
        <button className="btn" onClick={() => onWeekOffsetChange(0)}>今天</button>
      </div>
      <div className="week-timeline-empty">时间线网格</div>
    </section>
  );
}
