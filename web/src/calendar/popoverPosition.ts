export interface CalendarAnchor {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function anchorPosition(
  anchor: CalendarAnchor,
  bounds: { width: number; height: number },
  size: { width: number; height: number },
  gap = 12,
  padding = 12,
): { top: number; left: number } {
  const right = anchor.left + anchor.width + gap;
  const leftOfAnchor = anchor.left - size.width - gap;
  let left = right + size.width <= bounds.width - padding
    ? right
    : leftOfAnchor >= padding
      ? leftOfAnchor
      : anchor.left + anchor.width / 2 - size.width / 2;
  let top = anchor.top;
  if (top + size.height > bounds.height - padding) {
    top = anchor.height > 0 ? anchor.top - size.height : anchor.top - size.height - gap;
  }
  left = Math.max(padding, Math.min(left, bounds.width - size.width - padding));
  top = Math.max(padding, Math.min(top, bounds.height - size.height - padding));
  return { top, left };
}

export function placeCalendarPopover(
  anchor: CalendarAnchor,
  bounds: { width: number; height: number },
  size: { width: number; height: number },
  gap = 12,
  padding = 12,
): { top: number; left: number } {
  const right = anchor.left + anchor.width + gap;
  const leftOfAnchor = anchor.left - size.width - gap;
  let left = right + size.width <= bounds.width - padding
    ? right
    : leftOfAnchor >= padding
      ? leftOfAnchor
      : anchor.left + anchor.width / 2 - size.width / 2;
  let top = anchor.top;
  if (top + size.height > bounds.height - padding) top = anchor.top + anchor.height - size.height;
  left = Math.max(padding, Math.min(left, bounds.width - size.width - padding));
  top = Math.max(padding, Math.min(top, bounds.height - size.height - padding));
  return { top, left };
}

export function placeTaskDatePicker(
  anchor: CalendarAnchor,
  bounds: { width: number; height: number },
  size: { width: number; height: number },
): { top: number; left: number } {
  const below = anchor.top + anchor.height + 8;
  const top = below + size.height <= bounds.height - 12 ? below : anchor.top - size.height - 8;
  return {
    left: Math.max(12, Math.min(anchor.left, bounds.width - size.width - 12)),
    top: Math.max(12, Math.min(top, bounds.height - size.height - 12)),
  };
}
