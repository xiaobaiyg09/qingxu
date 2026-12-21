import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

// feat-006 S-02：服务端 kind 条件化——stuck、自动留痕、语义字段拒绝（PRD R2）
describe("feat-006 S-02 清单语义减法", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  async function createList(name = "生活事务") {
    const res = await app.inject({ method: "POST", url: "/api/projects", payload: { name, kind: "list" } });
    return res.json();
  }
  async function createProject(name = "项目") {
    const res = await app.inject({ method: "POST", url: "/api/projects", payload: { name, kind: "project" } });
    return res.json();
  }

  it("AC-1：清单不产生卡住——列表与详情端点 stuck 恒 false", async () => {
    const list = await createList();
    const listRes = await app.inject({ method: "GET", url: "/api/projects" });
    const row = (listRes.json() as Array<{ id: number; stuck: boolean }>).find((r) => r.id === list.id);
    expect(row?.stuck).toBe(false);

    const stuckRes = await app.inject({ method: "GET", url: `/api/projects/${list.id}/stuck` });
    expect(stuckRes.json()).toEqual({ stuck: false });
  });

  it("AC-2：完成清单任务不写进展记录；项目容器行为不变", async () => {
    const list = await createList("工作事务");
    const listTask = await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "回周报", project_id: list.id } });
    await app.inject({ method: "PATCH", url: `/api/tasks/${listTask.json().id}`, payload: { status: "done" } });
    const listLogs = db.prepare("SELECT COUNT(*) c FROM progress_logs WHERE project_id=?").get(list.id) as { c: number };
    expect(listLogs.c).toBe(0);

    const project = await createProject();
    const pTask = await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "写方案", project_id: project.id } });
    await app.inject({ method: "PATCH", url: `/api/tasks/${pTask.json().id}`, payload: { status: "done" } });
    const pLogs = db.prepare("SELECT COUNT(*) c FROM progress_logs WHERE project_id=? AND auto_generated=1").get(project.id) as { c: number };
    expect(pLogs.c).toBe(1);
  });

  it("AC-3：清单 PATCH 拒绝语义字段", async () => {
    const list = await createList();
    for (const payload of [
      { goal: "x" },
      { initiatives: "x" },
      { notes: "x" },
      { pinned: 1 },
      { status: "paused" },
      { next_action_text: "x" },
      { group_name: "工作项目" },
    ]) {
      const res = await app.inject({ method: "PATCH", url: `/api/projects/${list.id}`, payload });
      expect(res.statusCode).toBe(400);
    }
    const row = db.prepare("SELECT * FROM projects WHERE id=?").get(list.id) as Record<string, unknown>;
    expect(row.goal).toBeNull();
    expect(row.pinned).toBe(0);
    expect(row.status).toBe("active");
  });

  it("AC-3b：清单 PATCH 允许基础字段（name/color/icon）", async () => {
    const list = await createList();
    const res = await app.inject({
      method: "PATCH",
      url: `/api/projects/${list.id}`,
      payload: { name: "工作杂事", color: "#12A594", icon: "timeline" },
    });
    expect(res.statusCode).toBe(200);
    const row = db.prepare("SELECT name, color, icon, kind FROM projects WHERE id=?").get(list.id) as Record<string, unknown>;
    expect(row).toMatchObject({ name: "工作杂事", color: "#12A594", icon: "timeline", kind: "list" });
  });

  it("AC-4：清单进度端点返回零语义", async () => {
    const list = await createList();
    const t = await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "a", project_id: list.id } });
    await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "b", project_id: list.id, parent_id: t.json().id } });
    const res = await app.inject({ method: "GET", url: `/api/projects/${list.id}/progress` });
    expect(res.json()).toEqual({ done: 0, total: 0, percent: 0 });
  });

  it("AC-5：项目容器 stuck/留痕判定回归——无下一步时项目仍卡住", async () => {
    const project = await createProject();
    const stuckRes = await app.inject({ method: "GET", url: `/api/projects/${project.id}/stuck` });
    expect(stuckRes.json()).toEqual({ stuck: true });
  });
});
