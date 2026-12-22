export type HiddenTimeEdge = "top" | "bottom";

export const DEFAULT_HIDDEN_BEFORE_HOUR = 8;
export const DEFAULT_HIDDEN_AFTER_HOUR = 21;
export const HIDDEN_HOUR_HEIGHT = 82;

export function hiddenTimeGridRange(expanded: boolean, beforeHour: number, afterHour: number) {
  const hour = (value: number) => `${String(value).padStart(2, "0")}:00:00`;
  return expanded
    ? { slotMinTime: "00:00:00", slotMaxTime: "24:00:00" }
    : { slotMinTime: hour(beforeHour), slotMaxTime: hour(afterHour) };
}

export function hourAlignedScrollTime(scrollTime: string): string {
  return `${scrollTime.slice(0, 2)}:00:00`;
}

export function hiddenHourAfterDrag(
  edge: HiddenTimeEdge,
  startHour: number,
  startY: number,
  currentY: number,
  hourHeight: number,
  otherHour: number,
): number {
  const steps = Math.round((currentY - startY) / hourHeight);
  const value = startHour + steps;
  return edge === "top"
    ? Math.max(0, Math.min(otherHour - 1, value))
    : Math.max(otherHour + 1, Math.min(24, value));
}
