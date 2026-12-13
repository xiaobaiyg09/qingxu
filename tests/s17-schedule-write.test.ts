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
});
