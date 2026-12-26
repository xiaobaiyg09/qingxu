import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

describe("feat-006 S-07 跨模块回归", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;
  beforeEach(() => { db = new Database(":memory:"); initDb(db); app = buildApp(db); });
  afterEach(async () => { await app.close(); db.close(); });
  it("移入清单后从收集箱消失，所有任务仍包含它", async () => {
    const list = (await app.inject({ method: "POST", url: "/api/projects", payload: { name: "生活", kind: "list" } })).json();
    const task = (await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "交电费" } })).json();
    expect((await app.inject("/api/tasks?filter=inbox")).json().map((t: { id: number }) => t.id)).toEqual([task.id]);
    await app.inject({ method: "PATCH", url: `/api/tasks/${task.id}`, payload: { project_id: list.id, gtd_state: "action" } });
    expect((await app.inject("/api/tasks?filter=inbox")).json()).toEqual([]);
    expect((await app.inject(`/api/tasks?project_id=${list.id}`)).json().map((t: { id: number }) => t.id)).toEqual([task.id]);
    expect((await app.inject("/api/tasks?filter=all")).json().map((t: { id: number }) => t.id)).toEqual([task.id]);
  });
  it("编辑分组校验类型与长度，空白归 null，名称去除两端空格", async () => {
    const project = (await app.inject({ method: "POST", url: "/api/projects", payload: { name: "项目" } })).json();
    for (const group_name of ["x".repeat(31), 123, {}]) {
      expect((await app.inject({ method: "PATCH", url: `/api/projects/${project.id}`, payload: { group_name } })).statusCode).toBe(400);
    }
    for (const [group_name, expected] of [["  工作  ", "工作"], ["  ", null]]) {
      const res = await app.inject({ method: "PATCH", url: `/api/projects/${project.id}`, payload: { group_name } });
      expect(res.statusCode).toBe(200);
      expect(res.json().group_name).toBe(expected);
    }
  });
});
