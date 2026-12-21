import { access, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { initDb, initializeDatabase } from "../server/db";

describe("feat-002 S-02 排期字段迁移与版本化启动", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  async function tempPath() {
    const dir = await mkdtemp(join(tmpdir(), "task-manager-migration-"));
    tempDirs.push(dir);
    return { dir, dbPath: join(dir, "app.sqlite") };
  }

  function createLegacyTasks(db: Database.Database) {
    db.exec(`
      CREATE TABLE tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        project_id INTEGER,
        status TEXT NOT NULL DEFAULT 'todo',
        priority TEXT NOT NULL DEFAULT 'none',
        due_date TEXT,
        notes TEXT,
        parent_id INTEGER,
        sort_order INTEGER,
        completed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    const insert = db.prepare(
      "INSERT INTO tasks(title, due_date, created_at, updated_at) VALUES(?,?,?,?)"
    );
    insert.run("有旧日期", "2026-12-17", "2026-12-01", "2026-12-01");
    insert.run("无旧日期", null, "2026-12-01", "2026-12-01");
  }

  function scheduleColumns(db: Database.Database) {
    return (db.prepare("PRAGMA table_info(tasks)").all() as { name: string }[]).map((row) => row.name);
  }

  it("AC-1/2：旧日期迁移为全天，无日期迁移为 none", async () => {
    const { dbPath } = await tempPath();
    const db = new Database(dbPath);
    createLegacyTasks(db);

    await initializeDatabase(db, dbPath, true, new Date(2026, 11, 13, 15, 0, 0));

    expect(db.pragma("user_version", { simple: true })).toBeGreaterThanOrEqual(3);
    expect(scheduleColumns(db)).toEqual(expect.arrayContaining([
      "schedule_type", "start_date", "end_date", "start_time", "end_time",
    ]));
    expect(db.prepare("SELECT schedule_type,start_date,end_date,start_time,end_time,due_date FROM tasks ORDER BY id").all()).toEqual([
      { schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-17", start_time: null, end_time: null, due_date: "2026-12-17" },
      { schedule_type: "none", start_date: null, end_date: null, start_time: null, end_time: null, due_date: null },
    ]);
    db.close();
  });

  it("AC-3：迁移失败会回滚字段、数据和版本", async () => {
    const { dbPath } = await tempPath();
    const db = new Database(dbPath);
    createLegacyTasks(db);
    db.exec(`
      CREATE TRIGGER reject_task_update BEFORE UPDATE ON tasks
      BEGIN SELECT RAISE(ABORT, 'migration rejected'); END;
    `);

    await expect(initializeDatabase(db, dbPath, true)).rejects.toThrow(/migration rejected/);

    expect(db.pragma("user_version", { simple: true })).toBe(0);
    expect(scheduleColumns(db)).not.toContain("schedule_type");
    expect(db.prepare("SELECT title,due_date FROM tasks ORDER BY id").all()).toEqual([
      { title: "有旧日期", due_date: "2026-12-17" },
      { title: "无旧日期", due_date: null },
    ]);
    const backups = await readdir(join(new URL(".", `file://${dbPath}`).pathname, "backups")).catch(() => []);
    expect(backups.some((name) => name.endsWith(".bak"))).toBe(true);
    db.close();
  });

  it("AC-4：版本1重复启动不改数据也不重复备份", async () => {
    const { dir, dbPath } = await tempPath();
    const db = new Database(dbPath);
    createLegacyTasks(db);
    await initializeDatabase(db, dbPath, true, new Date(2026, 11, 13, 15, 0, 0));
    const before = await readdir(join(dir, "backups"));

    await initializeDatabase(db, dbPath, true, new Date(2026, 11, 13, 15, 0, 1));

    expect(await readdir(join(dir, "backups"))).toEqual(before);
    expect(db.prepare("SELECT schedule_type,start_date,end_date FROM tasks WHERE id=1").get()).toEqual({
      schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-17",
    });
    db.close();
  });

  it("AC-5：首次磁盘新库直接版本1且不生成备份", async () => {
    const { dir, dbPath } = await tempPath();
    const db = new Database(dbPath);

    await initializeDatabase(db, dbPath, false);

    expect(db.pragma("user_version", { simple: true })).toBeGreaterThanOrEqual(3);
    expect(scheduleColumns(db)).toContain("schedule_type");
    await expect(access(join(dir, "backups"))).rejects.toThrow();
    db.close();
  });

  it("AC-5：内存库直接版本1且保持同步 initDb 兼容", () => {
    const db = new Database(":memory:");
    initDb(db);

    expect(db.pragma("user_version", { simple: true })).toBeGreaterThanOrEqual(3);
    expect(scheduleColumns(db)).toContain("schedule_type");
    db.close();
  });

  it("AC-4：同步 initDb 重复调用不会覆盖版本1的时间段", () => {
    const db = new Database(":memory:");
    initDb(db);
    const now = "2026-12-13T08:00:00.000Z";
    db.prepare(`
      INSERT INTO tasks(
        title, status, priority, due_date, schedule_type, start_date, end_date,
        start_time, end_time, created_at, updated_at
      ) VALUES(?,?,?,?,?,?,?,?,?,?,?)
    `).run(
      "保留时间段", "todo", "none", "2026-12-17", "timed",
      "2026-12-17", "2026-12-17", "09:00", "10:00", now, now
    );

    initDb(db);

    expect(db.prepare(
      "SELECT schedule_type,start_date,end_date,start_time,end_time FROM tasks WHERE title=?"
    ).get("保留时间段")).toEqual({
      schedule_type: "timed",
      start_date: "2026-12-17",
      end_date: "2026-12-17",
      start_time: "09:00",
      end_time: "10:00",
    });
    db.close();
  });
});
