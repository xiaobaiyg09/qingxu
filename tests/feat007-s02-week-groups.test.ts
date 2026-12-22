import { describe, expect, it } from "vitest";
import { buildWeekTimelineGroups } from "../web/src/views/weekTimelineGroups";
import type { Project, Task } from "../web/src/types";

const project = (id: number, kind: "project" | "list", name: string): Project => ({
  id, kind, name, color: null, icon: "folder", group_name: null, status: "active",
  goal: null, notes: null, due_date: null, initiatives: null, next_action_task_id: null,
  next_action_text: null, pinned: 0, created_at: "", updated_at: "",
});

const task = (id: number, project_id: number | null, start_date: string | null): Task => ({
  id, title: `任务${id}`, project_id, status: "todo", priority: "none", due_date: start_date,
  schedule_type: "all_day", start_date, end_date: start_date, start_time: null, end_time: null,
  notes: null, parent_id: null, sort_order: null, completed_at: null, created_at: "", updated_at: "",
});

describe("feat-007 S-02 清单与项目分组", () => {
  it("AC-1：同屏保留清单、项目和未归属组，每个有日期任务仅出现一次", () => {
    const groups = buildWeekTimelineGroups([
      task(1, 11, "2026-12-21"), task(2, 12, "2026-12-22"), task(3, null, "2026-12-23"),
      task(4, 11, null),
    ], [project(11, "list", "工作"), project(12, "project", "支付接入")]);
    expect(groups.map((group) => [group.kind, group.label])).toEqual([
      ["list", "工作"], ["project", "支付接入"], ["unassigned", "未归属"],
    ]);
    expect(groups.flatMap((group) => group.tasks.map((entry) => entry.id)).sort()).toEqual([1, 2, 3]);
  });

  it("接口暂时缺少容器信息时，有归属任务仍进入可见兜底组", () => {
    const groups = buildWeekTimelineGroups([task(5, 99, "2026-12-24")], []);
    expect(groups[0]).toMatchObject({ label: "容器 #99", containerId: 99 });
    expect(groups[0].tasks.map((entry) => entry.id)).toEqual([5]);
  });

  it("当前时间轴范围无任务的清单和项目不占用空行", () => {
    const groups = buildWeekTimelineGroups([task(6, 11, "2026-12-21")], [
      project(11, "list", "工作"), project(12, "project", "暂无排期"),
    ]);
    expect(groups.map((group) => group.label)).toEqual(["工作"]);
  });
});
