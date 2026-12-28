import type { GtdState } from "../types";
import { CalendarGtdFilter } from "./calendar/CalendarGtdFilter";

export type TaskGtdFilterValue = GtdState | "all";

export function TaskGtdFilter({ value, onChange }: {
  value: TaskGtdFilterValue;
  onChange: (value: TaskGtdFilterValue) => void;
  label?: string;
  showLabel?: boolean;
}) {
  return <CalendarGtdFilter value={value} onChange={onChange} />;
}
