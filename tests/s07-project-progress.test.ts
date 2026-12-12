import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

describe("S-07 项目进度（完成率）", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  it("AC-1：进度 = 已完成任务数/总任务数", async () => {
    const p = await app.inject({ method: "POST", url: "/api/projects", payload: { name: "项目" } });
    const pid = p.json().id;
    const now = new Date().toISOString();
    // 4 个任务，1 个完成
    for (let i = 0; i < 4; i++) {
      const status = i === 0 ? "done" : "todo";
      db.prepare("INSERT INTO tasks(title, project_id, status, created_at, updated_at) VALUES(?,?,?,?,?)").run(`任务${i}`, pid, status, now, now);
    }
    const res = await app.inject({ method: "GET", url: `/api/projects/${pid}/progress` });
    expect(res.json()).toEqual({ done: 1, total: 4, percent: 25 });
  });

  it("AC-2：项目无任务时进度为 0 不报错", async () => {
    const p = await app.inject({ method: "POST", url: "/api/projects", payload: { name: "空项目" } });
    const pid = p.json().id;
    const res = await app.inject({ method: "GET", url: `/api/projects/${pid}/progress` });
    expect(res.json()).toEqual({ done: 0, total: 0, percent: 0 });
  });
});
