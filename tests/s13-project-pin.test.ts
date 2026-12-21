import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

// 维护变更 20261213-002：项目关注标记（pinned）+ 列表接口附带 stuck 标记
describe("项目关注标记 pinned", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  async function createProject(payload: Record<string, unknown> = {}) {
    const res = await app.inject({
      method: "POST",
      url: "/api/projects",
      payload: { name: "项目", ...payload },
    });
    return res.json();
  }

  it("新建项目默认 pinned=0", async () => {
    const p = await createProject();
    expect(p.pinned).toBe(0);
  });

  it("PATCH 可设置与取消 pinned", async () => {
    const p = await createProject();
    const on = await app.inject({
      method: "PATCH",
      url: `/api/projects/${p.id}`,
      payload: { pinned: 1 },
    });
    expect(on.statusCode).toBe(200);
    expect(on.json().pinned).toBe(1);

    const off = await app.inject({
      method: "PATCH",
      url: `/api/projects/${p.id}`,
      payload: { pinned: 0 },
    });
    expect(off.json().pinned).toBe(0);
  });

  it("列表接口附带 stuck 标记：活跃且无下一步为 true", async () => {
    const p = await createProject();
    const res = await app.inject({ method: "GET", url: "/api/projects" });
    const row = res.json().find((r: { id: number }) => r.id === p.id);
    expect(row.stuck).toBe(true);
  });

  it("列表接口：设置了任务式下一步行动后 stuck=false（feat-005 起：文本式不计入判据）", async () => {
    const p = await createProject();
    const t = await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "写 PRD", project_id: p.id } });
    await app.inject({
      method: "PATCH",
      url: `/api/projects/${p.id}`,
      payload: { next_action_task_id: t.json().id },
    });
    const res = await app.inject({ method: "GET", url: "/api/projects" });
    const row = res.json().find((r: { id: number }) => r.id === p.id);
    expect(row.stuck).toBe(false);
  });

  it("列表接口：非活跃项目 stuck=false", async () => {
    const p = await createProject({ status: "paused" });
    const res = await app.inject({ method: "GET", url: "/api/projects" });
    const row = res.json().find((r: { id: number }) => r.id === p.id);
    expect(row.stuck).toBe(false);
  });
});
