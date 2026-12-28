import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { buildApp } from "../server/app";
import { initDb, initializeDatabase } from "../server/db";

// feat-006 S-01：projects.kind 列与 user_version 7→8 迁移、POST kind/group_name 校验
describe("feat-006 S-01 kind 列迁移与容器创建", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  async function tempDb() {
    const dir = await mkdtemp(join(tmpdir(), "feat006-s01-"));
    tempDirs.push(dir);
    const db = new Database(":memory:");
    initDb(db);
    return { db, app: buildApp(db) };
  }

  function inject(app: ReturnType<typeof buildApp>, method: string, url: string, body?: Record<string, unknown>) {
    return app.inject(body === undefined ? { method, url } : { method, url, payload: body });
  }

  it("AC-1：旧版本库迁移到版本8，存量项目 kind='project' 且数据保留", async () => {
    const { dir, dbPath } = await mkdtemp(join(tmpdir(), "feat006-s01-mig-")).then(async (d) => {
      tempDirs.push(d);
      return { dir: d, dbPath: join(d, "app.sqlite") };
    });
    const db = new Database(dbPath);
    initDb(db);
    db.exec("ALTER TABLE projects DROP COLUMN kind; DROP TABLE weekly_plans; PRAGMA user_version = 3;");
    db.prepare(
      "INSERT INTO projects(name, color, group_name, status, goal, notes, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?)"
    ).run("旧项目", "#0090FF", "工作项目", "active", "goal 内容", "notes 内容", "2026-12-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z");
    db.close();

    const reopened = new Database(dbPath);
    await initializeDatabase(reopened, dbPath, true);

    expect(reopened.pragma("user_version", { simple: true })).toBe(8);
    const row = reopened.prepare("SELECT name, group_name, group_id, priority, goal, kind FROM projects").get() as { name: string; group_name: string; group_id: number; priority: number; goal: string; kind: string };
    expect(row).toMatchObject({ name: "旧项目", group_name: "工作项目", priority: 3, goal: "goal 内容", kind: "project" });
    expect(reopened.prepare("SELECT name FROM project_groups WHERE id=?").pluck().get(row.group_id)).toBe("工作项目");
    await initializeDatabase(reopened, dbPath, true);
    reopened.close();
    const backups = (await readdir(join(dir, "backups"))).filter((name) => name.endsWith(".bak"));
    expect(backups).toHaveLength(1);
    const backup = new Database(join(dir, "backups", backups[0]), { readonly: true });
    expect(backup.pragma("user_version", { simple: true })).toBe(3);
    expect((backup.prepare("PRAGMA table_info(projects)").all() as { name: string }[]).some((column) => column.name === "kind")).toBe(false);
    expect(backup.prepare("SELECT name FROM projects").pluck().get()).toBe("旧项目");
    backup.close();
  });

  it("AC-1b：版本8重复启动不重复迁移", async () => {
    const dir = await mkdtemp(join(tmpdir(), "feat006-s01-idem-"));
    tempDirs.push(dir);
    const dbPath = join(dir, "app.sqlite");
    const db = new Database(dbPath);
    initDb(db);
    await initializeDatabase(db, dbPath, true);
    const after = (db.prepare("PRAGMA table_info(projects)").all() as { name: string }[]).filter((c) => c.name === "kind").length;
    await initializeDatabase(db, dbPath, true);
    expect(db.pragma("user_version", { simple: true })).toBe(8);
    expect((db.prepare("PRAGMA table_info(projects)").all() as { name: string }[]).filter((c) => c.name === "kind").length).toBe(after);
    db.close();
  });

  it("AC-3：创建清单仅写入基础字段，语义字段全部为空", async () => {
    const { db, app } = await tempDb();
    const res = await inject(app, "POST", "/api/projects", { name: "工作事务", kind: "list", icon: "folder", color: "#8E4EC6" });
    expect(res.statusCode).toBe(201);
    const row = db.prepare("SELECT * FROM projects WHERE name='工作事务'").get() as Record<string, unknown>;
    expect(row.kind).toBe("list");
    expect(row.status).toBe("active");
    expect(row.goal).toBeNull();
    expect(row.initiatives).toBeNull();
    expect(row.notes).toBeNull();
    expect(row.due_date).toBeNull();
    expect(row.next_action_task_id).toBeNull();
    expect(row.next_action_text).toBeNull();
    expect(row.pinned).toBe(0);
    db.close();
  });

  it("AC-4：group_name 超长 400、纯空格归 null", async () => {
    const { db, app } = await tempDb();
    const tooLong = await inject(app, "POST", "/api/projects", { name: "P", group_name: "组".repeat(31) });
    expect(tooLong.statusCode).toBe(400);
    expect(tooLong.json().error).toMatch(/group_name/);

    const ok = await inject(app, "POST", "/api/projects", { name: "P2", group_name: "   " });
    expect(ok.statusCode).toBe(201);
    const row = db.prepare("SELECT group_name FROM projects WHERE name='P2'").get() as { group_name: string | null };
    expect(row.group_name).toBeNull();
    db.close();
  });

  it("AC-5：kind 非法值 400，缺省为 project", async () => {
    const { db, app } = await tempDb();
    const bad = await inject(app, "POST", "/api/projects", { name: "X", kind: "task" });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error).toBe("invalid kind");

    const dflt = await inject(app, "POST", "/api/projects", { name: "默认" });
    expect(dflt.statusCode).toBe(201);
    expect((db.prepare("SELECT kind FROM projects WHERE name='默认'").get() as { kind: string }).kind).toBe("project");
    db.close();
  });

  it("AC-6：GET /api/projects 响应包含 kind 字段", async () => {
    const { db, app } = await tempDb();
    await inject(app, "POST", "/api/projects", { name: "清单", kind: "list" });
    const res = await inject(app, "GET", "/api/projects");
    const rows = res.json() as Array<{ kind: string; name: string }>;
    expect(rows.find((r) => r.name === "清单")?.kind).toBe("list");
    db.close();
  });
});
