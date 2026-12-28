import { CalendarGtdFilter } from "./calendar/CalendarGtdFilter";
import type { TaskGtdFilterValue } from "./calendar/CalendarGtdFilter";

export type { TaskGtdFilterValue } from "./calendar/CalendarGtdFilter";

export function TaskGtdFilter({ value, onChange }: {
  value: TaskGtdFilterValue;
  onChange: (value: TaskGtdFilterValue) => void;
  label?: string;
  showLabel?: boolean;
}) {
  return <CalendarGtdFilter value={value} onChange={onChange} />;
}
