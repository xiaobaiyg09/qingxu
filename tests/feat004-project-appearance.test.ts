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
});
