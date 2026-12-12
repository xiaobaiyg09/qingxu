import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

describe("S-03 任务 CRUD + 收件箱规则", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  it("AC-1：不填 project_id 保存则 project_id 为空（进收件箱）", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/tasks",
      payload: { title: "买牛奶" },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.project_id).toBeNull();
  });

  it("AC-2：任务创建默认 status=todo", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/tasks",
      payload: { title: "写周报" },
    });
    expect(res.json().status).toBe("todo");
  });

  it("AC-3：收件箱任务指定 project_id 后移入项目", async () => {
    const p = await app.inject({
      method: "POST",
      url: "/api/projects",
      payload: { name: "项目X" },
    });
    const pid = p.json().id;
    const t = await app.inject({
      method: "POST",
      url: "/api/tasks",
      payload: { title: "任务" },
    });
    const tid = t.json().id;
    const res = await app.inject({
      method: "PATCH",
      url: `/api/tasks/${tid}`,
      payload: { project_id: pid },
    });
    expect(res.json().project_id).toBe(pid);
  });

  it("AC-4：删除父任务级联删除子任务", async () => {
    const parent = await app.inject({
      method: "POST",
      url: "/api/tasks",
      payload: { title: "父任务" },
    });
    const parentId = parent.json().id;
    await app.inject({
      method: "POST",
      url: "/api/tasks",
      payload: { title: "子任务", parent_id: parentId },
    });
    const res = await app.inject({ method: "DELETE", url: `/api/tasks/${parentId}` });
    expect(res.statusCode).toBe(204);
    const childCount = (db.prepare("SELECT COUNT(*) c FROM tasks WHERE parent_id=?").get(parentId) as { c: number }).c;
    expect(childCount).toBe(0);
  });
});
