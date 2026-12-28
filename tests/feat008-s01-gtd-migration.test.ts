import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { initDb, initializeDatabase } from "../server/db";

describe("feat-008 S-01 GTD 状态迁移", () => {
  const dirs: string[] = [];
  afterEach(async () => Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))));

  it("AC-1：v4 任务迁移到 inbox 并保留业务字段，重复启动不改写", async () => {
    const dir = await mkdtemp(join(tmpdir(), "feat008-s01-"));
    dirs.push(dir);
    const dbPath = join(dir, "app.sqlite");
    const old = new Database(dbPath);
    initDb(old);
    old.exec("DROP TABLE weekly_plans; PRAGMA user_version=4");
    old.prepare(`INSERT INTO tasks(title, project_id, status, due_date, schedule_type, start_date, end_date, notes, created_at, updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?)`).run("旧任务", null, "todo", "2026-12-28", "all_day", "2026-12-28", "2026-12-28", "原备注", "c", "u");
    old.close();

    const db = new Database(dbPath);
    await initializeDatabase(db, dbPath, true);
    expect(db.pragma("user_version", { simple: true })).toBe(8);
    expect(db.prepare("SELECT title, status, due_date, notes, gtd_state FROM tasks").get()).toEqual({
      title: "旧任务", status: "todo", due_date: "2026-12-28", notes: "原备注", gtd_state: "inbox",
    });
    await initializeDatabase(db, dbPath, true);
    expect(db.pragma("user_version", { simple: true })).toBe(8);
    db.close();
  });
});
