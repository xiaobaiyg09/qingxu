import { afterEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { initDb, initializeDatabase } from "../server/db";
import { buildApp } from "../server/app";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

describe("feat-004 S-01 项目外观持久化", () => {
  const databases: Database.Database[] = [];
  const apps: ReturnType<typeof buildApp>[] = [];
  const directories: string[] = [];
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
    databases.splice(0).forEach((db) => db.close());
    await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });
  function setup() {
    const db = new Database(":memory:"); databases.push(db); initDb(db);
    const app = buildApp(db); apps.push(app); return app;
  }
  it("AC-3：创建图标和单色，编辑后读取恢复；NULL 清除、缺失保留", async () => {
    const app = setup();
    const created = await app.inject({ method: "POST", url: "/api/projects", payload: { name: "主题", icon: "timeline", color: "#8E4EC6" } });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ icon: "timeline", color: "#8E4EC6" });
    const url = `/api/projects/${created.json().id}`;
    await app.inject({ method: "PATCH", url, payload: { name: "重命名" } });
    expect((await app.inject({ method: "GET", url })).json()).toMatchObject({ icon: "timeline", color: "#8E4EC6" });
    await app.inject({ method: "PATCH", url, payload: { icon: "tag", color: null } });
    expect((await app.inject({ method: "GET", url })).json()).toMatchObject({ icon: "tag", color: null });
    const defaulted = await app.inject({ method: "POST", url: "/api/projects", payload: { name: "默认" } });
    expect(defaulted.json()).toMatchObject({ icon: "folder", color: "#0090FF" });
  });
  it("AC-4：非法外观字段拒绝且不部分更新，空白名称不创建", async () => {
    const app = setup();
    const created = (await app.inject({ method: "POST", url: "/api/projects", payload: { name: "原项目" } })).json();
    for (const payload of [{ icon: "unknown" }, { icon: null }, { color: "red" }, { color: 42 }, { name: "  " }]) {
      expect((await app.inject({ method: "POST", url: "/api/projects", payload: { name: "新项目", ...payload } })).statusCode).toBe(400);
      expect((await app.inject({ method: "PATCH", url: `/api/projects/${created.id}`, payload: { name: "不该保存", ...payload } })).statusCode).toBe(400);
    }
    expect((await app.inject({ method: "GET", url: `/api/projects/${created.id}` })).json().name).toBe("原项目");
    expect((await app.inject({ method: "GET", url: "/api/projects" })).json()).toHaveLength(1);
  });
  it("AC-4：标量和数组请求体返回400", async () => {
    const app = setup();
    for (const payload of ['"abc"', '42', '[]', 'null']) {
      const res = await app.inject({ method: "POST", url: "/api/projects", headers: { "content-type": "application/json" }, payload });
      expect(res.statusCode).toBe(400);
    }
  });
  it("AC-1/2：版本1磁盘库升级先备份，保留颜色和任务，重复启动不重复备份", async () => {
    const dir = await mkdtemp(join(tmpdir(), "feat004-")); directories.push(dir);
    const dbPath = join(dir, "app.sqlite");
    const db = new Database(dbPath); databases.push(db);
    initDb(db);
    db.exec("ALTER TABLE projects DROP COLUMN icon; DROP TABLE weekly_plans; PRAGMA user_version=1");
    db.prepare("INSERT INTO projects(name,color,created_at,updated_at) VALUES(?,?,?,?)").run("保留", "#123456", "t", "t");
    db.prepare("INSERT INTO projects(name,color,created_at,updated_at) VALUES(?,?,?,?)").run("无色", null, "t", "t");
    db.prepare("INSERT INTO tasks(title,created_at,updated_at) VALUES(?,?,?)").run("任务", "t", "t");
    await initializeDatabase(db, dbPath, true);
    expect(db.pragma("user_version", { simple: true })).toBeGreaterThanOrEqual(3);
    const app = buildApp(db); apps.push(app);
    expect((await app.inject({ method: "GET", url: "/api/projects/1" })).json()).toMatchObject({ name: "保留", color: "#123456", icon: "folder" });
    expect((await app.inject({ method: "GET", url: "/api/projects/2" })).json()).toMatchObject({ color: null, icon: "folder" });
    const backups = await readdir(join(dir, "backups"));
    expect(backups.some((name) => name.endsWith(".bak"))).toBe(true);
    await initializeDatabase(db, dbPath, true);
    expect(await readdir(join(dir, "backups"))).toEqual(backups);
    expect((await app.inject({ method: "GET", url: "/api/tasks?filter=all" })).json()).toHaveLength(1);
  });

});
