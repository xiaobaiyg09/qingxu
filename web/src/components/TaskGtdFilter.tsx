import type { GtdState } from "../types";

export type TaskGtdFilterValue = GtdState | "all";

export function TaskGtdFilter({ value, onChange, label = "任务去向筛选", showLabel = true }: {
  value: TaskGtdFilterValue;
  onChange: (value: TaskGtdFilterValue) => void;
  label?: string;
  showLabel?: boolean;
}) {
  return (
    <label className="all-task-control">
      {showLabel && <span>筛选</span>}
      <select aria-label={label} value={value} onChange={event => onChange(event.target.value as TaskGtdFilterValue)}>
        <option value="all">全部去向</option>
        <option value="action">行动</option>
        <option value="waiting">等待</option>
        <option value="reference">参考</option>
        <option value="someday">将来也许</option>
      </select>
    </label>
  );
}
