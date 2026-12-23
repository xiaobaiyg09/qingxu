import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskDetailPanel } from "../web/src/components/TaskDetailPanel";
import { formatScheduleSummary } from "../web/src/calendar/formatSchedule";
import {
  closeSchedulePicker, createScheduleSync, detailStateFromTask, observeScheduleProps,
  saveScheduleLocally, scheduleFingerprint,
} from "../web/src/components/taskDetailState";
import type { Task } from "../web/src/types";

function task(overrides: Partial<Task>): Task {
  return {
    id: 1, title: "任务", project_id: null, status: "todo", priority: "none",
    due_date: null, schedule_type: "none", start_date: null, end_date: null, start_time: null, end_time: null,
    notes: null, parent_id: null, sort_order: null, completed_at: null, created_at: "2026-12-01", updated_at: "2026-12-01",
    ...overrides,
  };
}

describe("feat-002 S-07 任务详情排期接入", () => {
  it("S-14：详情面板声明了 Esc 关闭入口", () => {
    const html = renderToStaticMarkup(React.createElement(TaskDetailPanel as React.ComponentType<Record<string, unknown>>, {
      task: task({}), projects: [], onChanged: () => {}, onClose: () => {},
      ...({ tags: [], onTagsChanged: () => {} } as Record<string, unknown>),
    }));
    expect(html).toContain('aria-label="关闭任务详情"');
    expect(html).not.toContain('class="td-task-delete"');
  });

  it("AC-1：摘要覆盖无排期、全天与跨日时间段", () => {
    expect(formatScheduleSummary(task({}), "2026-12-13")).toBe("设置日期");
    expect(formatScheduleSummary(task({ schedule_type: "all_day", start_date: "2026-12-13", end_date: "2026-12-13" }), "2026-12-13")).toBe("今天");
    expect(formatScheduleSummary(task({ schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-18" }), "2026-12-13")).toBe("2026年12月17日–2026年12月18日");
    expect(formatScheduleSummary(task({
      schedule_type: "timed", start_date: "2026-12-17", start_time: "20:00", end_date: "2026-12-18", end_time: "01:00",
    }), "2026-12-13")).toBe("2026年12月17日 20:00–2026年12月18日 01:00");
  });

  it("AC-1：详情使用排期按钮且不再渲染原生临时日期输入", () => {
    const html = renderToStaticMarkup(React.createElement(TaskDetailPanel as React.ComponentType<Record<string, unknown>>, {
      task: task({ schedule_type: "all_day", due_date: "2026-12-17", start_date: "2026-12-17", end_date: "2026-12-17" }),
      projects: [], onChanged: () => {},
      ...({ tags: [], onTagsChanged: () => {} } as Record<string, unknown>),
    }));
    expect(html).toContain('aria-label="编辑任务日期和时间"');
    expect(html).not.toContain('type="date"');
    expect(html).not.toContain('class="td-date-input"');
  });

  it("AC-标签：标签输入使用自绘候选入口，不依赖浏览器 datalist", () => {
    const html = renderToStaticMarkup(React.createElement(TaskDetailPanel as React.ComponentType<Record<string, unknown>>, {
      task: task({}), projects: [], tags: [], onChanged: () => {},
    }));
    expect(html).toContain('class="td-chip-autocomplete"');
    expect(html).toContain('aria-label="添加标签"');
    expect(html).toContain('aria-autocomplete="list"');
    expect(html).not.toContain("<datalist");
  });

  it("AC-2：任务切换会从新任务重建全部详情字段", () => {
    const next = task({
      id: 2, title: "第二条", project_id: 9, priority: "high", notes: "第二条备注",
      schedule_type: "timed", due_date: "2026-12-20", start_date: "2026-12-20", start_time: "09:00",
      end_date: "2026-12-20", end_time: "10:00",
    });
    expect(detailStateFromTask(next)).toEqual({
      title: "第二条", projectId: 9, priority: "high", notes: "第二条备注", savedSchedule: next,
    });
  });

  it("AC-2：同 ID 排期变化可被稳定识别", () => {
    const before = task({ id: 1, schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-17" });
    const after = task({
      id: 1, schedule_type: "timed", start_date: "2026-12-17", start_time: "09:00",
      end_date: "2026-12-17", end_time: "10:00",
    });
    expect(scheduleFingerprint(before)).not.toBe(scheduleFingerprint(after));
    expect(scheduleFingerprint(after)).toBe(scheduleFingerprint({ ...after }));
  });

  it("AC-1/2：本地保存成功后关闭，不被延迟的旧 props 回滚", () => {
    const oldTask = task({ schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-17" });
    const saved = task({
      schedule_type: "timed", start_date: "2026-12-20", start_time: "09:00",
      end_date: "2026-12-20", end_time: "10:00",
    });
    let sync = createScheduleSync(oldTask);
    sync = observeScheduleProps(sync, oldTask, true);
    sync = saveScheduleLocally(sync, saved);
    sync = closeSchedulePicker(sync);
    expect(sync.displayed).toBe(saved);
    expect(sync.pending).toBeNull();
  });

  it("AC-2：选择器打开期间的新 props 在取消关闭后应用", () => {
    const before = task({ schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-17" });
    const incoming = task({
      schedule_type: "timed", start_date: "2026-12-21", start_time: "11:00",
      end_date: "2026-12-21", end_time: "12:00",
    });
    let sync = createScheduleSync(before);
    sync = observeScheduleProps(sync, incoming, true);
    expect(sync.displayed).toBe(before);
    expect(sync.pending).toBe(incoming);
    sync = closeSchedulePicker(sync);
    expect(sync.displayed).toBe(incoming);
    expect(sync.pending).toBeNull();
  });
});
