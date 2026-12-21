import { afterEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { initDb, initializeDatabase } from "../../server/db";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

// feat-005 S-01 AC-1/AC-2：版本 2 → 3 迁移，旧数据保留，失败可恢复
describe("feat-005 S-01 数据库迁移", () => {
  const dirs: string[] = [];
  async function cleanup() {
    await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
  }
  it("AC-1：版本 2 旧库迁移到版本 3，新增三列，旧数据保留", async () => {
    const dir = await mkdtemp(join(tmpdir(), "feat005-migrate-"));
    dirs.push(dir);
    const dbPath = join(dir, "app.sqlite");

    // 先用当前 schema 建一个版本 2 的库（无 initiatives / source_task_id / auto_generated）
    const old = new Database(dbPath);
    old.exec(`
      CREATE TABLE projects (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, color TEXT, group_name TEXT,
        status TEXT NOT NULL DEFAULT 'active', goal TEXT, notes TEXT, due_date TEXT,
        next_action_task_id INTEGER, next_action_text TEXT, pinned INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, project_id INTEGER,
        status TEXT NOT NULL DEFAULT 'todo', priority TEXT NOT NULL DEFAULT 'none', due_date TEXT,
        schedule_type TEXT NOT NULL DEFAULT 'none', start_date TEXT, end_date TEXT, start_time TEXT, end_time TEXT,
        notes TEXT, parent_id INTEGER, sort_order INTEGER, completed_at TEXT,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE tags (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE);
      CREATE TABLE task_tags (task_id INTEGER NOT NULL, tag_id INTEGER NOT NULL, PRIMARY KEY (task_id, tag_id));
      CREATE TABLE stakeholders (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL, name TEXT NOT NULL,
        role TEXT, influence TEXT NOT NULL DEFAULT 'medium', expectation TEXT, created_at TEXT NOT NULL);
      CREATE TABLE communication_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, stakeholder_id INTEGER NOT NULL,
        content TEXT NOT NULL, date TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE TABLE progress_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL,
        content TEXT NOT NULL, date TEXT NOT NULL, created_at TEXT NOT NULL);
      INSERT INTO projects(name, created_at, updated_at, goal, notes) VALUES ('旧项目', '2026-12-01T00:00:00', '2026-12-01T00:00:00', '旧目标', '旧背景');
      INSERT INTO tasks(title, project_id, created_at, updated_at) VALUES ('旧任务', 1, '2026-12-01T00:00:00', '2026-12-01T00:00:00');
      INSERT INTO progress_logs(project_id, content, date, created_at) VALUES (1, '旧进展', '2026-12-01', '2026-12-01T00:00:00');
    `);
    old.pragma("user_version = 2");
    // 补 feat-004 的 icon 列（版本 2 状态）
    old.exec("ALTER TABLE projects ADD COLUMN icon TEXT NOT NULL DEFAULT 'folder'");
    old.close();

    // 迁移（existedBeforeOpen = true 触发备份路径）
    const db = new Database(dbPath);
    await initializeDatabase(db, dbPath, true);
    expect(db.pragma("user_version", { simple: true })).toBeGreaterThanOrEqual(3);

    // 新列可用
    const cols = (db.prepare("PRAGMA table_info(projects)").all() as { name: string }[]).map((c) => c.name);
    expect(cols).toContain("initiatives");
    const logCols = (db.prepare("PRAGMA table_info(progress_logs)").all() as { name: string }[]).map((c) => c.name);
    expect(logCols).toEqual(expect.arrayContaining(["source_task_id", "auto_generated"]));

    // 旧数据保留
    const p = db.prepare("SELECT * FROM projects WHERE id=1").get() as Record<string, unknown>;
    expect(p.name).toBe("旧项目");
    expect(p.goal).toBe("旧目标");
    expect(p.notes).toBe("旧背景");
    expect(p.icon).toBe("folder");
    expect(db.prepare("SELECT COUNT(*) c FROM tasks").get()).toMatchObject({ c: 1 });
    expect(db.prepare("SELECT content FROM progress_logs WHERE id=1").get()).toMatchObject({ content: "旧进展" });

    // 重复启动不重复迁移
    const db2 = new Database(dbPath);
    await initializeDatabase(db2, dbPath, true);
    expect(db2.pragma("user_version", { simple: true })).toBeGreaterThanOrEqual(3);
    db.close();
    db2.close();

    // 备份文件存在（写入 db 同级的 backups/ 子目录）
    const backupFiles = (await readdir(join(dir, "backups"))).filter((f) => f.endsWith(".bak"));
    expect(backupFiles.length).toBeGreaterThan(0);
    await cleanup();
  });

  it("AC-1：内存库直接初始化到版本 3，initDb 幂等", () => {
    const db = new Database(":memory:");
    initDb(db);
    expect(db.pragma("user_version", { simple: true })).toBeGreaterThanOrEqual(3);
    initDb(db); // 幂等
    expect(db.pragma("user_version", { simple: true })).toBeGreaterThanOrEqual(3);
    db.close();
  });
});
