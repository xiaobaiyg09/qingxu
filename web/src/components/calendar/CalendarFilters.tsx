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
  const selected = projectIds ?? ["inbox" as const, ...projects.map((project) => project.id)];
  const isSelected = (id: number | "inbox") => selected.includes(id);

  const toggle = (id: number | "inbox") => {
    const next = isSelected(id) ? selected.filter((value) => value !== id) : [...selected, id];
    onProjectIdsChange(next.length === projects.length + 1 ? null : next);
  };

  return (
    <details className="calendar-filters">
      <summary>项目筛选</summary>
      <div className="calendar-filter-menu" role="group" aria-label="项目筛选">
        <div className="calendar-filter-actions">
          <button type="button" onClick={() => onProjectIdsChange(null)}>全选</button>
          <button type="button" onClick={() => onProjectIdsChange([])}>清空</button>
        </div>
        <label><input type="checkbox" checked={isSelected("inbox")} onChange={() => toggle("inbox")} />收集箱</label>
        {projects.map((project) => (
          <label key={project.id}>
            <input type="checkbox" checked={isSelected(project.id)} onChange={() => toggle(project.id)} />
            <span className="calendar-project-swatch" style={{ background: project.color || "#666" }} />
            {project.name}
          </label>
        ))}
        <label className="calendar-hide-completed">
          <input type="checkbox" checked={hideCompleted} onChange={(event) => onHideCompletedChange(event.target.checked)} />
          隐藏已完成
        </label>
      </div>
    </details>
  );
}
