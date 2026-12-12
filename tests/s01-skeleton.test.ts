import { describe, it, expect, beforeAll } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

// S-01 seam：数据库初始化 + 健康检查路由
const TABLES = [
  "projects",
  "tasks",
  "tags",
  "task_tags",
  "stakeholders",
  "communication_logs",
  "progress_logs",
];

describe("S-01 项目骨架与数据层初始化", () => {
  let db: Database.Database;

  beforeAll(() => {
    db = new Database(":memory:");
    initDb(db);
  });

  it("AC-2：数据库初始化创建全部 7 张表", () => {
    const rows = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as { name: string }[];
    const names = rows.map((r) => r.name);
    for (const t of TABLES) {
      expect(names).toContain(t);
    }
  });

  it("AC-1：请求 /api/health 返回 200 与状态 ok", async () => {
    const app = buildApp(db);
    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
  });
});
