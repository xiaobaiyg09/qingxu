import Database from "better-sqlite3";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { initDb, initializeDatabase } from "../server/db";
import { buildApp } from "../server/app";

describe("feat-009 S-01 v7 迁移与数据保护", () => {
  const dirs: string[] = [];
  const dbs: Database.Database[] = [];
  afterEach(async () => {
    dbs.splice(0).forEach(db => { if (db.open) db.close(); });
    await Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })));
  });
  async function oldDb() {
    const dir = await mkdtemp(join(tmpdir(), "feat009-"));
    dirs.push(dir);
    const path = join(dir, "app.sqlite");
    const db = new Database(path); dbs.push(db);
    initDb(db);
    db.exec("DROP TABLE IF EXISTS weekly_plans; PRAGMA user_version=5");
    db.prepare("INSERT INTO tasks(title,status,schedule_type,start_date,end_date,due_date,gtd_state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)")
      .run("历史行动", "doing", "all_day", "2026-12-25", "2026-12-25", "2026-12-25", "action", "c", "u");
    db.prepare("INSERT INTO tags(name) VALUES(?)").run("原标签");
    db.prepare("INSERT INTO task_tags(task_id,tag_id) VALUES(1,1)").run();
    return { dir, path, db };
  }

  it("AC-01/03：v5 先备份再迁移，旧行动/排期/标签不变，重启保留目标且不再次备份", async () => {
    const { dir, path, db } = await oldDb();
    const before = db.prepare("SELECT * FROM tasks").all();
    await initializeDatabase(db, path, true);
    expect(db.pragma("user_version", { simple: true })).toBe(7);
    expect(db.prepare("SELECT * FROM tasks").all()).toEqual(before);
    expect(db.prepare("SELECT name FROM tags").pluck().get()).toBe("原标签");
    expect(db.prepare("SELECT COUNT(*) FROM task_tags").pluck().get()).toBe(1);
    const app = buildApp(db);
    await app.inject({ method: "PUT", url: "/api/weekly-plans/2026-12-21", payload: { content: "交付评审", expected_revision: 0 } });
    await app.inject({ method: "DELETE", url: "/api/tasks/1" });
    await app.close(); db.close();
    const reopened = new Database(path); dbs.push(reopened);
    await initializeDatabase(reopened, path, true);
    const again = buildApp(reopened);
    expect((await again.inject({ method: "GET", url: "/api/weekly-plans/2026-12-21" })).json()).toMatchObject({ content: "交付评审", revision: 1 });
    await again.close();
    const backups = (await readdir(join(dir, "backups"))).filter(name => name.endsWith(".bak"));
    expect(backups).toHaveLength(1);
    const backup = new Database(join(dir, "backups", backups[0]), { readonly: true }); dbs.push(backup);
    expect(backup.pragma("user_version", { simple: true })).toBe(5);
    expect(backup.prepare("SELECT * FROM tasks").all()).toEqual(before);
  });

  it("AC-02：备份失败停止启动，保留 v5", async () => {
    const { dir, path, db } = await oldDb();
    await writeFile(join(dir, "backups"), "阻止创建备份目录");
    await expect(initializeDatabase(db, path, true)).rejects.toThrow();
    expect(db.pragma("user_version", { simple: true })).toBe(5);
    expect(db.prepare("SELECT title FROM tasks").pluck().get()).toBe("历史行动");
  });

  it("AC-08：建表失败回滚版本和数据，保留可恢复备份", async () => {
    const { dir, path, db } = await oldDb();
    db.exec("CREATE VIEW weekly_plans AS SELECT title FROM tasks");
    await expect(initializeDatabase(db, path, true)).rejects.toThrow();
    expect(db.pragma("user_version", { simple: true })).toBe(5);
    expect(db.prepare("SELECT title FROM tasks").pluck().get()).toBe("历史行动");
    expect((await readdir(join(dir, "backups"))).filter(name => name.endsWith(".bak"))).toHaveLength(1);
  });

  it("AC-03：同步和异步入口都拒绝高于 v7 的数据库", async () => {
    const db = new Database(":memory:"); dbs.push(db);
    db.pragma("user_version=8");
    expect(() => initDb(db)).toThrow(/版本/);
    await expect(initializeDatabase(db, ":memory:", false)).rejects.toThrow(/版本/);
    expect(db.pragma("user_version", { simple: true })).toBe(8);
  });
});
