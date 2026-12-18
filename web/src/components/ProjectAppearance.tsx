import { useState } from "react";
import type { Project } from "../types";
import { PROJECT_ICONS, THEME_PAGES } from "../projectTheme";
import { Icon } from "../icons/Icon";

export function ProjectIconPicker({ value, onChange }: { value: Project["icon"]; onChange: (icon: Project["icon"]) => void }) {
  return <div className="project-icon-options" role="group" aria-label="项目图标">
    {PROJECT_ICONS.map(([icon, label]) => <button type="button" key={icon} className={`project-icon-choice${value === icon ? " selected" : ""}`} aria-label={label} aria-pressed={value === icon} onClick={() => onChange(icon)}><Icon name={icon} /><span>{label}</span></button>)}
  </div>;
}

export function ProjectThemePicker({ value, onChange }: { value: string | null; onChange: (color: string | null) => void }) {
  const [page, setPage] = useState(() => Math.max(0, THEME_PAGES.findIndex((item) => item.colors.includes(value))));
  const palette = THEME_PAGES[page];
  return <section className="project-theme-picker" aria-label="项目主题选择">
    <div className="project-palette-heading"><button type="button" aria-label="上一组颜色" disabled={page === 0} onClick={() => setPage(page - 1)}>‹</button><span aria-live="polite">{palette.name} · {page + 1} / 3</span><button type="button" aria-label="下一组颜色" disabled={page === 2} onClick={() => setPage(page + 1)}>›</button></div>
    <div className="project-palette" role="group" aria-label="主题颜色，单选">
      {palette.colors.map((color) => <button type="button" key={color ?? "none"} className={`project-swatch${value === color ? " selected" : ""}${color === null ? " no-color" : ""}`} style={color ? { backgroundColor: color } : undefined} aria-label={color ?? "无颜色"} aria-pressed={value === color} onClick={() => onChange(color)}>{value === color && <span aria-hidden="true">✓</span>}</button>)}
    </div>
  </section>;
}
