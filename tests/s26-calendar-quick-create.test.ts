import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { selectionToSchedule } from "../web/src/calendar/quickCreate";
import { CalendarDraftPanel } from "../web/src/components/calendar/CalendarDraftPanel";
import { CalendarToolbar } from "../web/src/components/calendar/CalendarToolbar";
import type { Project } from "../web/src/types";

const projects: Project[] = [
  { id: 3, kind: "project", name: "项目三", color: "#4772fa", icon: "folder", group_name: null, status: "active", goal: null, notes: null, due_date: null, initiatives: null,
  next_action_task_id: null, next_action_text: null, pinned: 0, created_at: "", updated_at: "" },
  { id: 4, kind: "list", name: "工作事务", color: "#5b7b61", icon: "folder", group_name: null, status: "active", goal: null, notes: null, due_date: null, initiatives: null,
  next_action_task_id: null, next_action_text: null, pinned: 0, created_at: "", updated_at: "" },
];

describe("feat-002 S-12 空白时间轴快速创建", () => {
  it("开始与结束时间支持非 15 分钟刻度，单击仍默认 15 分钟", () => {
    expect(selectionToSchedule({ start: "2026-12-20T14:07", end: "2026-12-20T14:07" })).toMatchObject({ start_time: "14:07", end_time: "14:22" });
    expect(selectionToSchedule({ start: "2026-12-20T14:07", end: "2026-12-20T14:39" })).toMatchObject({ start_time: "14:07", end_time: "14:39" });
  });
  it("AC-1：拖选 14:00-15:30 保留完整范围", () => {
    expect(selectionToSchedule({ start: "2026-12-20T14:00", end: "2026-12-20T15:30" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "14:00",
      end_date: "2026-12-20", end_time: "15:30", due_date: "2026-12-20",
    });
  });

  it("AC-2：只点单个 15 分钟格时按 15 分钟创建", () => {
    expect(selectionToSchedule({ start: "2026-12-20T14:00", end: "2026-12-20T14:30" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "14:00",
      end_date: "2026-12-20", end_time: "14:30", due_date: "2026-12-20",
    });
  });

  it("AC-2：拖选保留 15 分钟粒度，不补成整小时", () => {
    expect(selectionToSchedule({ start: "2026-12-20T14:00", end: "2026-12-20T14:45" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "14:00",
      end_date: "2026-12-20", end_time: "14:45", due_date: "2026-12-20",
    });
  });

  it("AC-5：锁定项目时只读显示项目名，不提供切换入口", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarDraftPanel, {
      initialSchedule: selectionToSchedule({ start: "2026-12-20T14:00", end: "2026-12-20T15:30" }), projects, lockedProjectId: 3,
      onCreate: async () => true, onClose: () => {},
    }));
    expect(html).toContain("项目三");
    expect(html).toContain('aria-label="任务去向"');
    expect(html).not.toContain('aria-label="所属项目"');
    expect(html).toContain('aria-label="新任务标题"');
  });

  it("AC-1：未锁定项目时去向默认行动并提供项目选择", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarDraftPanel, {
      initialSchedule: selectionToSchedule({ start: "2026-12-20T14:00", end: "2026-12-20T15:30" }), projects,
      onCreate: async () => true, onClose: () => {},
    }));
    expect(html).toContain("<select");
    expect(html).toContain('<option value="action" selected="">行动</option>');
    expect(html).toContain('<option value="inbox">收集箱</option>');
  });

  it("归属与任务详情一致：收集箱、清单、项目分组显示", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarDraftPanel, {
      initialSchedule: selectionToSchedule({ start: "2026-12-20T14:00", end: "2026-12-20T15:30" }), projects,
      onCreate: async () => true, onClose: () => {},
    }));
    expect(html).toContain('<optgroup label="清单">');
    expect(html).toContain('<optgroup label="项目">');
    expect(html.indexOf("工作事务")).toBeLessThan(html.indexOf("项目三"));
  });

  it("新建草稿不显示旧的取消与创建按钮，标题回车即可提交", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarDraftPanel, {
      initialSchedule: selectionToSchedule({ start: "2026-12-20T14:00", end: "2026-12-20T15:30" }), projects,
      onCreate: async () => true, onClose: () => {},
    }));
    expect(html).not.toContain("calendar-draft-actions");
    expect(html).not.toContain(">取消</button>");
    expect(html).not.toContain(">创建</button>");
    expect(html).toContain('aria-label="新任务标题"');
  });

  it("项目筛选放在工具栏主操作区，工具栏不再显示新建任务按钮", () => {
    const html = renderToStaticMarkup(React.createElement(CalendarToolbar, {
      filters: React.createElement("span", null, "筛选位置"),
      rangeLabel: "2026年12月21日–27日", view: "timeGridWeek",
      onPrevious: () => {}, onToday: () => {}, onNext: () => {}, onViewChange: () => {},
    }));
    expect(html.indexOf("筛选位置")).toBeGreaterThan(html.indexOf("calendar-view-switch"));
    expect(html).not.toContain("calendar-create-button");
    expect(html).not.toContain(">新建任务<");
  });

  it("AC-1：摘要显示所选范围", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 18, 12, 0, 0));
    try {
      const html = renderToStaticMarkup(React.createElement(CalendarDraftPanel, {
        initialSchedule: selectionToSchedule({ start: "2026-12-20T14:00", end: "2026-12-20T15:30" }), projects, lockedProjectId: 3,
        onCreate: async () => true, onClose: () => {},
      }));
      expect(html).toContain("2026年12月20日 14:00–15:30");
    } finally {
      vi.useRealTimers();
    }
  });

  it("AC-2：23:30 起始单击生成 15 分钟", () => {
    expect(selectionToSchedule({ start: "2026-12-20T23:30", end: "2026-12-20T23:30" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "23:30",
      end_date: "2026-12-20", end_time: "23:45", due_date: "2026-12-20",
    });
  });

  it("AC-1：跨午夜选区保留真实时长", () => {
    expect(selectionToSchedule({ start: "2026-12-20T23:00", end: "2026-12-21T01:00" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "23:00",
      end_date: "2026-12-21", end_time: "01:00", due_date: "2026-12-20",
    });
    expect(selectionToSchedule({ start: "2026-12-20T22:00", end: "2026-12-21T02:00" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "22:00",
      end_date: "2026-12-21", end_time: "02:00", due_date: "2026-12-20",
    });
  });

  it("AC-2：23:00 单击生成 15 分钟且不产生非法的 24:00", () => {
    const draft = selectionToSchedule({ start: "2026-12-20T23:00", end: "2026-12-20T23:00" });
    expect(draft).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "23:00",
      end_date: "2026-12-20", end_time: "23:15", due_date: "2026-12-20",
    });
    expect(draft.end_time).not.toBe("24:00");
  });

  it("AC-1：超过 24 小时的选区不被压成一小时", () => {
    expect(selectionToSchedule({ start: "2026-12-20T14:00", end: "2026-12-22T16:00" })).toEqual({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "14:00",
      end_date: "2026-12-22", end_time: "16:00", due_date: "2026-12-20",
    });
  });
});
