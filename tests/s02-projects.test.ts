import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

describe("S-02 项目 CRUD", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  it("AC-1：创建项目默认 status=active", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/projects",
      payload: { name: "测试项目" },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.status).toBe("active");
    expect(body.name).toBe("测试项目");
  });

  it("AC-2：编辑项目字段更新且 updated_at 变化", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/projects",
      payload: { name: "旧名" },
    });
    const { id, updated_at } = created.json();
    await new Promise((r) => setTimeout(r, 5));
    const res = await app.inject({
      method: "PATCH",
      url: `/api/projects/${id}`,
      payload: { name: "新名", color: "#FF0000" },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.name).toBe("新名");
    expect(body.color).toBe("#FF0000");
    expect(body.updated_at).not.toBe(updated_at);
  });

  it("AC-4：无 name 创建返回 400", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/projects",
      payload: {},
    });
    expect(res.statusCode).toBe(400);
  });

  it("AC-3：删除项目级联删除其下任务/干系人/进展/沟通记录", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/projects",
      payload: { name: "待删项目" },
    });
    const { id } = created.json();
    const now = new Date().toISOString();
    // 预置关联数据
    db.prepare(
      "INSERT INTO tasks(title, project_id, created_at, updated_at) VALUES(?,?,?,?)"
    ).run("任务A", id, now, now);
    db.prepare(
      "INSERT INTO stakeholders(project_id, name, created_at) VALUES(?,?,?)"
    ).run(id, "干系人A", now);
    db.prepare(
      "INSERT INTO progress_logs(project_id, content, date, created_at) VALUES(?,?,?,?)"
    ).run(id, "进展", "2026-12-12", now);
    db.prepare(
      "INSERT INTO communication_logs(stakeholder_id, content, date, created_at) VALUES(?,?,?,?)"
    ).run(1, "沟通", "2026-12-12", now);

    const res = await app.inject({ method: "DELETE", url: `/api/projects/${id}` });
    expect(res.statusCode).toBe(204);

    const taskCount = (db.prepare("SELECT COUNT(*) c FROM tasks WHERE project_id=?").get(id) as { c: number }).c;
    const shCount = (db.prepare("SELECT COUNT(*) c FROM stakeholders WHERE project_id=?").get(id) as { c: number }).c;
    const plCount = (db.prepare("SELECT COUNT(*) c FROM progress_logs WHERE project_id=?").get(id) as { c: number }).c;
    const clCount = (db.prepare("SELECT COUNT(*) c FROM communication_logs").get() as { c: number }).c;
    expect(taskCount).toBe(0);
    expect(shCount).toBe(0);
    expect(plCount).toBe(0);
    expect(clCount).toBe(0);
  });
});
