import { useEffect, useRef, useState } from "react";
import type { Project } from "../../types";

export function CalendarFilters({
  projects, projectIds, hideCompleted, onProjectIdsChange, onHideCompletedChange,
}: {
  projects: Project[];
  projectIds: Array<number | "inbox"> | null;
  hideCompleted: boolean;
  onProjectIdsChange: (ids: Array<number | "inbox"> | null) => void;
  onHideCompletedChange: (hidden: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = projectIds ?? ["inbox" as const, ...projects.map((project) => project.id)];
  const isSelected = (id: number | "inbox") => selected.includes(id);

  const toggle = (id: number | "inbox") => {
    const next = isSelected(id) ? selected.filter((value) => value !== id) : [...selected, id];
    onProjectIdsChange(next.length === projects.length + 1 ? null : next);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="calendar-filters" ref={rootRef}>
      <button type="button" className="calendar-filters-summary" aria-expanded={open} onClick={() => setOpen((value) => !value)}>项目筛选</button>
      {open && (
      <div className="calendar-filter-menu" role="group" aria-label="项目筛选">
        <div className="calendar-filter-actions">
          <button type="button" onClick={() => onProjectIdsChange(null)}>全选</button>
          <button type="button" onClick={() => onProjectIdsChange([])}>清空</button>
        </div>
        <label><input type="checkbox" checked={isSelected("inbox")} onChange={() => toggle("inbox")} />收集箱</label>
        {/* feat-006 S-05：按 kind 分节显示（页面文件 calendar-filters.md） */}
        {projects.some((p) => p.kind === "list") && <div className="calendar-filter-caption">清单</div>}
        {projects.filter((p) => p.kind === "list").map((project) => (
          <label key={project.id}>
            <input type="checkbox" checked={isSelected(project.id)} onChange={() => toggle(project.id)} />
            <span className="calendar-project-swatch" style={{ background: project.color || "#90C9C2" }} />
            {project.name}
          </label>
        ))}
        {projects.some((p) => p.kind === "project") && <div className="calendar-filter-caption">项目</div>}
        {projects.filter((p) => p.kind === "project").map((project) => (
          <label key={project.id}>
            <input type="checkbox" checked={isSelected(project.id)} onChange={() => toggle(project.id)} />
            <span className="calendar-project-swatch" style={{ background: project.color || "#90C9C2" }} />
            {project.name}
          </label>
        ))}
        <label className="calendar-hide-completed">
          <input type="checkbox" checked={hideCompleted} onChange={(event) => onHideCompletedChange(event.target.checked)} />
          隐藏已完成
        </label>
      </div>
      )}
    </div>
  );
}
