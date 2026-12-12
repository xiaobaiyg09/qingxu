import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

describe("S-06 子任务 + 父任务进度", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  it("AC-1：父任务子进度 = 已完成子任务数/总数", async () => {
    // 预置父任务 + 3 子任务
    const now = new Date().toISOString();
    const parent = db.prepare("INSERT INTO tasks(title, created_at, updated_at) VALUES(?,?,?)").run("父", now, now);
    const childIds = [1, 2, 3].map(() =>
      (db.prepare("INSERT INTO tasks(title, parent_id, created_at, updated_at) VALUES(?,?,?,?)").run("子", parent.lastInsertRowid, now, now)).lastInsertRowid
    );
    // 完成 1 个子任务
    db.prepare("UPDATE tasks SET status='done' WHERE id=?").run(childIds[0]);

    const res = await app.inject({ method: "GET", url: `/api/tasks/${parent.lastInsertRowid}/progress` });
    const body = res.json();
    expect(body).toEqual({ done: 1, total: 3 });
  });

  it("AC-2：子任务全完成不自动完成父任务", async () => {
    const now = new Date().toISOString();
    const parent = db.prepare("INSERT INTO tasks(title, created_at, updated_at) VALUES(?,?,?)").run("父", now, now);
    for (let i = 0; i < 2; i++) {
      db.prepare("INSERT INTO tasks(title, parent_id, status, created_at, updated_at) VALUES(?,?,?,?,?)").run("子", parent.lastInsertRowid, "done", now, now);
    }
    const parentRow = db.prepare("SELECT status FROM tasks WHERE id=?").get(parent.lastInsertRowid) as { status: string };
    expect(parentRow.status).toBe("todo");
  });
});
