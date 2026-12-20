import { afterEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../../server/db";
import { buildApp } from "../../server/app";

describe("feat-005 S-05 任务完成自动写入进展", () => {
  const apps: ReturnType<typeof buildApp>[] = [];
  const dbs: Database.Database[] = [];
  afterEach(() => {
    apps.splice(0).forEach((app) => app.close());
    dbs.splice(0).forEach((db) => db.close());
  });

  it("完成项目任务时新增唯一自动记录，撤销完成时只删除自动记录", async () => {
    const db = new Database(":memory:"); dbs.push(db); initDb(db);
    const app = buildApp(db); apps.push(app);
    const project = (await app.inject({ method: "POST", url: "/api/projects", payload: { name: "项目" } })).json();
    const task = (await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "交付页面", project_id: project.id } })).json();
    const manual = (await app.inject({ method: "POST", url: `/api/projects/${project.id}/progress-logs`, payload: { content: "完成待办：交付页面" } })).json();

    await app.inject({ method: "PATCH", url: `/api/tasks/${task.id}`, payload: { status: "done" } });
    await app.inject({ method: "PATCH", url: `/api/tasks/${task.id}`, payload: { status: "done" } });
    let logs = (await app.inject({ method: "GET", url: `/api/projects/${project.id}/progress-logs` })).json();
    expect(logs.filter((log: { auto_generated: number }) => log.auto_generated === 1)).toHaveLength(1);
    expect(logs.find((log: { auto_generated: number }) => log.auto_generated === 1)).toMatchObject({
      content: "完成待办：交付页面", source_task_id: task.id,
    });

    await app.inject({ method: "PATCH", url: `/api/tasks/${task.id}`, payload: { status: "todo" } });
    logs = (await app.inject({ method: "GET", url: `/api/projects/${project.id}/progress-logs` })).json();
    expect(logs).toHaveLength(1);
    expect(logs[0].id).toBe(manual.id);
  });
});
