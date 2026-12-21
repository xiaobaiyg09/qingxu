import { describe, expect, it } from "vitest";
import { projectDetailTheme, THEME_PAGES } from "../web/src/projectTheme";
import { buildCalendarEvents } from "../web/src/calendar/calendarConfig";
import type { Project, Task } from "../web/src/types";

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function luminance(hex: string): number {
  return hexToRgb(hex)
    .map((channel) => channel / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
}

function contrast(a: string, b: string): number {
  const high = Math.max(luminance(a), luminance(b));
  const low = Math.min(luminance(a), luminance(b));
  return (high + 0.05) / (low + 0.05);
}

function hue(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => channel / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return 0;
  let result: number;
  if (max === r) result = ((g - b) / delta) % 6;
  else if (max === g) result = (b - r) / delta + 2;
  else result = (r - g) / delta + 4;
  return (result * 60 + 360) % 360;
}

const PALETTE = [null, ...THEME_PAGES.flatMap((page) => page.colors)];

describe("chg-20261219-001 项目详情页整套主题配色", () => {
  it("全部内置主题色都生成浅色面板、可读文字与对比安全强调色", () => {
    for (const color of PALETTE) {
      const tokens = projectDetailTheme(color);
      expect(tokens["--pd-bg"]).toMatch(/^#[0-9a-f]{6}$/i);
      expect(luminance(tokens["--pd-bg"])).toBeGreaterThan(0.7);
      expect(contrast(tokens["--pd-accent"], tokens["--pd-bg"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokens["--pd-on-accent"], tokens["--pd-accent"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokens["--pd-text"], tokens["--pd-bg"])).toBeGreaterThanOrEqual(7);
      expect(contrast(tokens["--pd-text-2"], tokens["--pd-bg"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokens["--pd-text-3"], tokens["--pd-bg"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokens["--pd-text-faint"], tokens["--pd-bg"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokens["--pd-text-2"], tokens["--pd-surface-hover"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokens["--pd-text-3"], tokens["--pd-surface-hover"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokens["--pd-text-faint"], tokens["--pd-surface-strong"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokens["--pd-accent-strong"], tokens["--pd-accent-soft"])).toBeGreaterThanOrEqual(4.5);
      expect(tokens["--pd-shadow"]).toMatch(/^0 \d+px \d+px rgba\(/);
      expect(tokens["--pd-shadow-strong"]).toMatch(/^0 \d+px \d+px rgba\(/);
    }
  });

  it("面板、边框、悬停和选中色随主题色派生，而不会残留固定青色", () => {
    const red = projectDetailTheme("#E5484D");
    expect(red["--pd-bg"]).not.toBe("#fafbfb");
    expect(red["--pd-surface"]).not.toBe(red["--pd-bg"]);
    expect(red["--pd-surface-strong"]).not.toBe(red["--pd-surface"]);
    expect(red["--pd-border"]).not.toBe(red["--pd-bg"]);
    expect(red["--pd-accent-soft"]).not.toBe(red["--pd-bg"]);
  });

  it("白色派生中性深色强调色，黑色保持近黑但面板仍为浅色", () => {
    const white = projectDetailTheme("#FFFFFF");
    const whiteAccent = hexToRgb(white["--pd-accent"]);
    expect(whiteAccent[0]).toBe(whiteAccent[1]);
    expect(whiteAccent[1]).toBe(whiteAccent[2]);
    expect(white["--pd-accent"]).not.toBe("#ffffff");
    expect(white["--pd-surface"]).not.toBe(white["--pd-bg"]);

    const black = projectDetailTheme("#000000");
    expect(black["--pd-accent"]).toBe("#000000");
    expect(black["--pd-on-accent"]).toBe("#FFFFFF");
    expect(luminance(black["--pd-bg"])).toBeGreaterThan(0.7);
  });

  it("彩色主题的强调色保持原色相；无颜色回退薄荷主题", () => {
    for (const color of ["#E5484D", "#0090FF", "#46A758", "#F4C2C2", "#BBD8F2"]) {
      const tokens = projectDetailTheme(color);
      const diff = Math.abs(hue(tokens["--pd-accent"]) - hue(color));
      expect(Math.min(diff, 360 - diff)).toBeLessThanOrEqual(8);
    }
    expect(projectDetailTheme(null)).toEqual(projectDetailTheme("#90C9C2"));
  });

  it("旧版允许的任意合法 HEX 也生成浅色面板与可读文字", () => {
    for (const color of ["#123456", "#ABCDEF", "#777777", "#F0E68C", "#8A2BE2"]) {
      const tokens = projectDetailTheme(color);
      expect(luminance(tokens["--pd-bg"])).toBeGreaterThan(0.7);
      expect(contrast(tokens["--pd-accent"], tokens["--pd-bg"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokens["--pd-text"], tokens["--pd-bg"])).toBeGreaterThanOrEqual(7);
      expect(contrast(tokens["--pd-text-3"], tokens["--pd-surface-hover"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokens["--pd-text-faint"], tokens["--pd-surface-strong"])).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("chg-20261219-001 项目日历事件文字对比度", () => {
  const task: Task = {
    id: 1, title: "任务", project_id: 1, status: "todo", priority: "none",
    due_date: "2026-12-19", schedule_type: "all_day", start_date: "2026-12-19",
    end_date: "2026-12-19", start_time: null, end_time: null, notes: null,
    parent_id: null, sort_order: null, completed_at: null, created_at: "", updated_at: "",
  };

  it("浅色项目事件使用深色文字，深色项目事件使用浅色文字", () => {
    const project = (color: string | null): Project => ({
      id: 1, kind: "project", name: "项目", color, icon: "folder", group_name: null, status: "active",
      goal: null, notes: null, due_date: null, initiatives: null,
  next_action_task_id: null,
      next_action_text: null, pinned: 0, created_at: "", updated_at: "",
    });

    const lightEvent = buildCalendarEvents([task], [project("#F6E7A8")])[0];
    expect(lightEvent.textColor).toBe("#111111");
    expect(contrast(lightEvent.textColor, lightEvent.backgroundColor)).toBeGreaterThanOrEqual(4.5);

    const darkEvent = buildCalendarEvents([task], [project("#2C2C2C")])[0];
    expect(darkEvent.textColor).toBe("#FFFFFF");
    expect(contrast(darkEvent.textColor, darkEvent.backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  it("全部内置主题色的事件文字与底色保持可读对比，无颜色回退薄荷色", () => {
    for (const color of PALETTE) {
      const project: Project = {
        id: 1, kind: "project", name: "项目", color, icon: "folder", group_name: null, status: "active",
        goal: null, notes: null, due_date: null, initiatives: null,
  next_action_task_id: null,
        next_action_text: null, pinned: 0, created_at: "", updated_at: "",
      };
      const event = buildCalendarEvents([task], [project])[0];
      expect(event.backgroundColor).toBe(color ?? "#90C9C2");
      expect(contrast(event.textColor, event.backgroundColor)).toBeGreaterThanOrEqual(4.5);
    }

    const inboxEvent = buildCalendarEvents([{ ...task, project_id: null }], [])[0];
    expect(inboxEvent.backgroundColor).toBe("#666666");
    expect(contrast(inboxEvent.textColor, inboxEvent.backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });
});
