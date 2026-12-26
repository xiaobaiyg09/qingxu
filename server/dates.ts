// 日期工具：统一本地时区处理（宪章第二条：不混用 UTC 与本地时间）。

export function toLocalDate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function localToday(): string {
  return toLocalDate(new Date());
}

// 本周起止（周一至周日）
export function weekRange(anchor = localToday()): { start: string; end: string } {
  const now = new Date(`${anchor}T12:00:00`);
  const dayOfWeek = now.getDay(); // 0=周日
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { start: toLocalDate(monday), end: toLocalDate(sunday) };
}

export function isOverdue(dueDate: string | null, status: string): boolean {
  if (!dueDate || status === "done") return false;
  return dueDate < localToday();
}
