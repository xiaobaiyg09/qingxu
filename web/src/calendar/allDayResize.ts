export const ALL_DAY_HEIGHT_DEFAULT = 56;
export const ALL_DAY_HEIGHT_MIN = 32;
export const ALL_DAY_HEIGHT_MAX = 260;
export const ALL_DAY_HEIGHT_STORAGE_KEY = "calendar.allDayHeight";

export function loadAllDayHeight(storage: Pick<Storage, "getItem">): number {
  const value = Number(storage.getItem(ALL_DAY_HEIGHT_STORAGE_KEY));
  return Number.isFinite(value) && value >= ALL_DAY_HEIGHT_MIN && value <= ALL_DAY_HEIGHT_MAX
    ? clampAllDayHeight(value)
    : ALL_DAY_HEIGHT_DEFAULT;
}

export function saveAllDayHeight(storage: Pick<Storage, "setItem">, value: number): void {
  storage.setItem(ALL_DAY_HEIGHT_STORAGE_KEY, String(clampAllDayHeight(value)));
}

export function clampAllDayHeight(value: number): number {
  return Math.round(Math.max(ALL_DAY_HEIGHT_MIN, Math.min(ALL_DAY_HEIGHT_MAX, value)));
}

export function allDayHeightAfterDrag(startHeight: number, startY: number, currentY: number): number {
  return clampAllDayHeight(startHeight + currentY - startY);
}
