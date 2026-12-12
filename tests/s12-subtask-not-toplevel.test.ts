import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

// 回归：任务列表查询默认只返回顶层任务，子任务不平铺（PRD 假设4：子任务跟随父任务）
describe("S-12 子任务不进入顶层任务列表", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  it("AC-1：按项目查任务只返回顶层任务，不含子任务", async () => {
    const now = new Date().toISOString();
    db.prepare("INSERT INTO projects(id, name, created_at, updated_at) VALUES(1, 'P', ?, ?)").run(now, now);
    db.prepare("INSERT INTO tasks(id, title, project_id, created_at, updated_at) VALUES(1, '父任务', 1, ?, ?)").run(now, now);
    db.prepare("INSERT INTO tasks(id, title, project_id, parent_id, created_at, updated_at) VALUES(2, '子任务', 1, 1, ?, ?)").run(now, now);

    const res = await app.inject({ method: "GET", url: "/api/tasks?project_id=1" });
    const body = res.json();
    expect(body).toHaveLength(1);
    expect(body[0].title).toBe("父任务");
  });

  it("AC-2：智能清单也不含子任务", async () => {
    const now = new Date().toISOString();
    const today = new Date();
    const ds = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    db.prepare("INSERT INTO tasks(id, title, due_date, created_at, updated_at) VALUES(1, '父', ?, ?, ?)").run(ds, now, now);
    db.prepare("INSERT INTO tasks(id, title, parent_id, due_date, created_at, updated_at) VALUES(2, '子', 1, ?, ?, ?)").run(ds, now, now);

    const res = await app.inject({ method: "GET", url: "/api/tasks?filter=today" });
    const body = res.json();
    expect(body).toHaveLength(1);
    expect(body[0].title).toBe("父");
  });

  it("AC-3：显式 parent_id 查询仍返回子任务", async () => {
    const now = new Date().toISOString();
    db.prepare("INSERT INTO tasks(id, title, created_at, updated_at) VALUES(1, '父', ?, ?)").run(now, now);
    db.prepare("INSERT INTO tasks(id, title, parent_id, created_at, updated_at) VALUES(2, '子', 1, ?, ?)").run(now, now);

    const res = await app.inject({ method: "GET", url: "/api/tasks?parent_id=1" });
    const body = res.json();
    expect(body).toHaveLength(1);
    expect(body[0].title).toBe("子");
  });
});
