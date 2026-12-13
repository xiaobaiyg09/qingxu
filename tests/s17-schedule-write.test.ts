import { beforeEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { buildApp } from "../server/app";
import { initDb } from "../server/db";

describe("feat-002 S-03 排期写入校验与旧调用兼容", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  it("AC-1：POST 一次原子创建有效时间段任务", async () => {
    const project = await app.inject({
      method: "POST",
      url: "/api/projects",
      payload: { name: "排期项目" },
    });
    const projectId = project.json().id;

    const res = await app.inject({
      method: "POST",
      url: "/api/tasks",
      payload: {
        title: "写 PRD",
        project_id: projectId,
        schedule_type: "timed",
        start_date: "2026-12-17",
        start_time: "20:00",
        end_date: "2026-12-18",
        end_time: "01:00",
      },
    });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      title: "写 PRD",
      project_id: projectId,
      status: "todo",
      schedule_type: "timed",
      start_date: "2026-12-17",
      start_time: "20:00",
      end_date: "2026-12-18",
      end_time: "01:00",
      due_date: "2026-12-17",
    });
    expect((db.prepare("SELECT COUNT(*) FROM tasks").pluck().get() as number)).toBe(1);
  });

  it("AC-2：旧 due_date 创建与更新兼容单日全天和清除", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/tasks",
      payload: { title: "旧日期任务", due_date: "2026-12-20" },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({
      schedule_type: "all_day",
      start_date: "2026-12-20",
      end_date: "2026-12-20",
      start_time: null,
      end_time: null,
      due_date: "2026-12-20",
    });

    const updated = await app.inject({
      method: "PATCH",
      url: `/api/tasks/${created.json().id}`,
      payload: { due_date: "2026-12-21" },
    });
    expect(updated.json()).toMatchObject({
      schedule_type: "all_day",
      start_date: "2026-12-21",
      end_date: "2026-12-21",
      start_time: null,
      end_time: null,
      due_date: "2026-12-21",
    });

    const cleared = await app.inject({
      method: "PATCH",
      url: `/api/tasks/${created.json().id}`,
      payload: { due_date: null },
    });
    expect(cleared.json()).toMatchObject({
      schedule_type: "none",
      start_date: null,
      end_date: null,
      start_time: null,
      end_time: null,
      due_date: null,
    });
  });

  it.each([
    ["不存在项目", { project_id: 999, schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-17" }, "project_id"],
    ["无效日期", { schedule_type: "all_day", start_date: "2026-02-30", end_date: "2026-02-30" }, "start_date"],
    ["无效时间", { schedule_type: "timed", start_date: "2026-12-17", end_date: "2026-12-17", start_time: "25:00", end_time: "26:00" }, "start_time"],
    ["缺结束时间", { schedule_type: "timed", start_date: "2026-12-17", end_date: "2026-12-17", start_time: "09:00" }, "end_time"],
    ["结束不晚于开始", { schedule_type: "timed", start_date: "2026-12-17", end_date: "2026-12-17", start_time: "10:00", end_time: "09:00" }, "end_time"],
    ["新旧日期矛盾", { due_date: "2026-12-18", schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-17" }, "due_date"],
  ])("AC-3/5：%s 的 POST 返回字段错误且不新增任务", async (_name, schedule, field) => {
    const res = await app.inject({
      method: "POST",
      url: "/api/tasks",
      payload: { title: "非法任务", ...schedule },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ field });
    expect(JSON.stringify(res.json())).not.toMatch(/SELECT|sqlite|\/Users\//i);
    expect(db.prepare("SELECT COUNT(*) FROM tasks").pluck().get()).toBe(0);
  });

  it("AC-3：非法 PATCH 不改变原任务", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/tasks",
      payload: {
        title: "原任务", schedule_type: "timed",
        start_date: "2026-12-17", start_time: "09:00",
        end_date: "2026-12-17", end_time: "10:00",
      },
    });

    const res = await app.inject({
      method: "PATCH",
      url: `/api/tasks/${created.json().id}`,
      payload: {
        title: "不应保存", schedule_type: "timed",
        start_date: "2026-12-17", start_time: "11:00",
        end_date: "2026-12-17", end_time: "10:00",
      },
    });

    expect(res.statusCode).toBe(400);
    expect(db.prepare("SELECT title,start_time,end_time FROM tasks WHERE id=?").get(created.json().id)).toEqual({
      title: "原任务", start_time: "09:00", end_time: "10:00",
    });
  });

  it("AC-4：timed 转 all_day 或 none 清理时间且保留其他数据", async () => {
    const project = await app.inject({ method: "POST", url: "/api/projects", payload: { name: "保留项目" } });
    const created = await app.inject({
      method: "POST", url: "/api/tasks",
      payload: {
        title: "保留标题", project_id: project.json().id, status: "done",
        schedule_type: "timed", start_date: "2026-12-17", start_time: "09:00",
        end_date: "2026-12-17", end_time: "10:00",
      },
    });
    const tag = await app.inject({ method: "POST", url: "/api/tags", payload: { name: "保留标签" } });
    await app.inject({
      method: "PUT", url: `/api/tasks/${created.json().id}/tags`, payload: { tag_ids: [tag.json().id] },
    });
    const completedAt = created.json().completed_at;

    const allDay = await app.inject({
      method: "PATCH", url: `/api/tasks/${created.json().id}`,
      payload: { schedule_type: "all_day", start_date: "2026-12-20", end_date: "2026-12-21" },
    });
    expect(allDay.json()).toMatchObject({
      title: "保留标题", project_id: project.json().id, status: "done", completed_at: completedAt,
      schedule_type: "all_day", start_date: "2026-12-20", end_date: "2026-12-21",
      start_time: null, end_time: null, due_date: "2026-12-20",
    });

    const none = await app.inject({
      method: "PATCH", url: `/api/tasks/${created.json().id}`, payload: { schedule_type: "none" },
    });
    expect(none.json()).toMatchObject({
      title: "保留标题", project_id: project.json().id, status: "done", completed_at: completedAt,
      schedule_type: "none", start_date: null, end_date: null, start_time: null, end_time: null, due_date: null,
    });
    expect((await app.inject({ method: "GET", url: `/api/tasks/${created.json().id}/tags` })).json()).toHaveLength(1);
  });

  it("AC-5：不存在任务的排期更新返回 404", async () => {
    const res = await app.inject({
      method: "PATCH", url: "/api/tasks/999", payload: { schedule_type: "none" },
    });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: "not found" });
  });
});
