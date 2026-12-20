import { afterEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../../server/db";
import { buildApp } from "../../server/app";

// feat-005 S-04：下一步绑定校验（PRD R64/R65/R66）
describe("feat-005 S-04 下一步 API", () => {
  const apps: ReturnType<typeof buildApp>[] = [];
  const dbs: Database.Database[] = [];
  afterEach(() => {
    apps.splice(0).forEach((a) => a.close());
    dbs.splice(0).forEach((d) => d.close());
  });
  function setup() {
    const db = new Database(":memory:"); dbs.push(db); initDb(db);
    const app = buildApp(db); apps.push(app); return app;
  }
  async function fixture() {
    const app = setup();
    const p1 = (await app.inject({ method: "POST", url: "/api/projects", payload: { name: "甲" } })).json();
    const p2 = (await app.inject({ method: "POST", url: "/api/projects", payload: { name: "乙" } })).json();
    const t1 = (await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "任务一", project_id: p1.id } })).json();
    const t2 = (await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "任务二", project_id: p1.id } })).json();
    return { app, p1, p2, t1, t2 };
  }

  it("AC-1：标记有效任务为下一步，项目返回 next_action 摘要", async () => {
    const { app, p1, t1 } = await fixture();
    const res = await app.inject({ method: "PATCH", url: `/api/projects/${p1.id}`, payload: { next_action_task_id: t1.id } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ next_action_task_id: t1.id });
  });

  it("AC-7：跨项目任务被拒绝", async () => {
    const { app, p2, t1 } = await fixture();
    const res = await app.inject({ method: "PATCH", url: `/api/projects/${p2.id}`, payload: { next_action_task_id: t1.id } });
    expect(res.statusCode).toBe(400);
    expect((await app.inject({ method: "GET", url: `/api/projects/${p2.id}` })).json().next_action_task_id).toBeNull();
  });

  it("AC-3：已完成任务不可作为下一步", async () => {
    const { app, p1, t1 } = await fixture();
    await app.inject({ method: "PATCH", url: `/api/tasks/${t1.id}`, payload: { status: "done" } });
    const res = await app.inject({ method: "PATCH", url: `/api/projects/${p1.id}`, payload: { next_action_task_id: t1.id } });
    expect(res.statusCode).toBe(400);
  });

  it("AC-8：下一步任务被删除后横幅空态（next_action_task_id 置空）", async () => {
    const { app, p1, t1 } = await fixture();
    await app.inject({ method: "PATCH", url: `/api/projects/${p1.id}`, payload: { next_action_task_id: t1.id } });
    await app.inject({ method: "DELETE", url: `/api/tasks/${t1.id}` });
    expect((await app.inject({ method: "GET", url: `/api/projects/${p1.id}` })).json().next_action_task_id).toBeNull();
  });

  it("AC-1：详情响应派生 next_action 对象与失效原因", async () => {
    const { app, p1, t1 } = await fixture();
    await app.inject({ method: "PATCH", url: `/api/projects/${p1.id}`, payload: { next_action_task_id: t1.id } });
    const detail = (await app.inject({ method: "GET", url: `/api/projects/${p1.id}` })).json();
    expect(detail.next_action).toMatchObject({ id: t1.id, title: "任务一" });
    expect(detail.next_action_invalid_reason).toBeNull();

    // 任务完成后失效
    await app.inject({ method: "PATCH", url: `/api/tasks/${t1.id}`, payload: { status: "done" } });
    const after = (await app.inject({ method: "GET", url: `/api/projects/${p1.id}` })).json();
    expect(after.next_action_invalid_reason).toBe("completed");
  });

  it("AC-1：无 next_action_task_id 时不判卡住，仅文本不解除卡住", async () => {
    const { app, p1 } = await fixture();
    // 旧文本不作为有效下一步（PRD R67）
    await app.inject({ method: "PATCH", url: `/api/projects/${p1.id}`, payload: { next_action_text: "旧文本下一步" } });
    const stuck = (await app.inject({ method: "GET", url: `/api/projects/${p1.id}/stuck` })).json();
    // 项目现在无 next_action_task_id → 侧栏卡住判定按旧规则仍 true，但 detail.has_legacy_next_action_text = true
    expect(stuck.stuck).toBe(true);
    const detail = (await app.inject({ method: "GET", url: `/api/projects/${p1.id}` })).json();
    expect(detail.has_legacy_next_action_text).toBe(true);
    expect(detail.next_action).toBeNull();
  });
});
