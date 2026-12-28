import { FilterDropdown } from "../FilterDropdown";
import type { TaskGtdFilterValue } from "../TaskGtdFilter";

const options: Array<{ value: TaskGtdFilterValue; label: string }> = [
  { value: "all", label: "全部去向" },
  { value: "action", label: "行动" },
  { value: "waiting", label: "等待" },
  { value: "reference", label: "参考" },
  { value: "someday", label: "将来也许" },
];

export function CalendarGtdFilter({ value, onChange }: {
  value: TaskGtdFilterValue;
  onChange: (value: TaskGtdFilterValue) => void;
}) {
  return <FilterDropdown value={value} onChange={onChange} options={options} ariaLabel="按任务去向筛选" className="calendar-gtd-filter" />;
}
