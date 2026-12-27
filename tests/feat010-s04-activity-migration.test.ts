import Database from "better-sqlite3";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { initDb, initializeDatabase } from "../server/db";

describe("feat-010 S-04 v6→v7 活动记录迁移", () => {
  const dirs: string[] = [];
  const dbs: Database.Database[] = [];
  afterEach(async () => {
    dbs.splice(0).forEach(db => { if (db.open) db.close(); });
    await Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })));
  });

  it("先备份 v6，再创建活动表和索引；重复启动不重复迁移", async () => {
    const dir = await mkdtemp(join(tmpdir(), "feat010-")); dirs.push(dir);
    const path = join(dir, "app.sqlite"); const db = new Database(path); dbs.push(db);
    initDb(db); db.pragma("user_version=6");
    db.prepare("INSERT INTO projects(name,created_at,updated_at) VALUES(?,?,?)").run("项目 A", "c", "u");
    await initializeDatabase(db, path, true);
    expect(db.pragma("user_version", { simple: true })).toBe(7);
    expect(db.prepare("PRAGMA table_info(activity_entries)").all()).toHaveLength(7);
    expect(db.prepare("SELECT name FROM projects").pluck().get()).toBe("项目 A");
    const backups = (await readdir(join(dir, "backups"))).filter(name => name.endsWith(".bak"));
    expect(backups).toHaveLength(1);
    const backup = new Database(join(dir, "backups", backups[0]), { readonly: true }); dbs.push(backup);
    expect(backup.pragma("user_version", { simple: true })).toBe(6);
    await initializeDatabase(db, path, true);
    expect((await readdir(join(dir, "backups"))).filter(name => name.endsWith(".bak"))).toHaveLength(1);
  });

  it("同步内存数据库初始化创建 v7 活动表", () => {
    const db = new Database(":memory:"); dbs.push(db); initDb(db);
    expect(db.pragma("user_version", { simple: true })).toBe(7);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='activity_entries'").pluck().get()).toBe("activity_entries");
  });
});
