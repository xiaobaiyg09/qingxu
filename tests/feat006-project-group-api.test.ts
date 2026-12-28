import { afterEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { buildApp } from "../server/app";
import { initDb } from "../server/db";

describe("feat-006 项目分组与优先级 API", () => {
  const dbs: Database.Database[] = [];
  afterEach(() => { dbs.splice(0).forEach(db => db.close()); });
  function setup() { const db = new Database(":memory:"); initDb(db); dbs.push(db); return { db, app: buildApp(db) }; }
  it("新建项目默认 priority 3 并验证分组引用", async () => {
    const { app } = setup();
    const group = await app.inject({ method: "POST", url: "/api/project-groups", payload: { name: "产品" } });
    const created = await app.inject({ method: "POST", url: "/api/projects", payload: { name: "项目 A", group_id: group.json().id } });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ group_id: group.json().id, priority: 3 });
    expect((await app.inject({ method: "POST", url: "/api/projects", payload: { name: "错误", group_id: 999 } })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: "/api/projects", payload: { name: "错误优先级", priority: 6 } })).statusCode).toBe(400);
    await app.close();
  });
  it("删除分组保留项目并归未分组", async () => {
    const { db, app } = setup();
    const group = await app.inject({ method: "POST", url: "/api/project-groups", payload: { name: "研发" } });
    const project = await app.inject({ method: "POST", url: "/api/projects", payload: { name: "项目 B", group_id: group.json().id } });
    await app.inject({ method: "DELETE", url: `/api/project-groups/${group.json().id}` });
    expect(db.prepare("SELECT group_id FROM projects WHERE id=?").get(project.json().id)).toEqual({ group_id: null });
    await app.close();
  });
  it("项目排序要求完整且原子保存", async () => {
    const { db, app } = setup();
    const a = (await app.inject({ method: "POST", url: "/api/projects", payload: { name: "A" } })).json();
    const b = (await app.inject({ method: "POST", url: "/api/projects", payload: { name: "B" } })).json();
    expect((await app.inject({ method: "PUT", url: "/api/projects/order", payload: { project_ids: [b.id, a.id] } })).statusCode).toBe(200);
    expect(db.prepare("SELECT id FROM projects WHERE kind='project' ORDER BY sort_order").pluck().all()).toEqual([b.id, a.id]);
    expect((await app.inject({ method: "PUT", url: "/api/projects/order", payload: { project_ids: [a.id] } })).statusCode).toBe(400);
    await app.close();
  });
});
