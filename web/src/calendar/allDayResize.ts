export const ALL_DAY_HEIGHT_DEFAULT = 56;
export const ALL_DAY_HEIGHT_MIN = 32;
export const ALL_DAY_HEIGHT_MAX = 260;

export function clampAllDayHeight(value: number): number {
  return Math.round(Math.max(ALL_DAY_HEIGHT_MIN, Math.min(ALL_DAY_HEIGHT_MAX, value)));
}

export function allDayHeightAfterDrag(startHeight: number, startY: number, currentY: number): number {
  return clampAllDayHeight(startHeight + currentY - startY);
}
