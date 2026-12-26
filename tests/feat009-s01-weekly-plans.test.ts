import Database from "better-sqlite3";
import { afterAll, describe, expect, it } from "vitest";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

describe("feat-009 S-01 周目标公共 API", () => {
  const db = new Database(":memory:");
  initDb(db);
  const app = buildApp(db);
  afterAll(async () => { await app.close(); db.close(); });

  it("AC-04/05：空周不创建记录，正文按原样持久化且清空后保留版本", async () => {
    const url = "/api/weekly-plans/2026-12-28";
    const empty = { week_start: "2026-12-28", content: "", revision: 0, created_at: null, updated_at: null };
    expect((await app.inject({ method: "GET", url })).json()).toEqual(empty);
    const put = (content: string, expected_revision: number) => app.inject({ method: "PUT", url, payload: { content, expected_revision } });
    expect((await put("", 0)).json()).toEqual(empty);
    expect(db.prepare("SELECT COUNT(*) FROM weekly_plans").pluck().get()).toBe(0);
    const content = "  完成方案评审\n确认开发范围  ";
    expect((await put(content, 0)).json()).toMatchObject({ content, revision: 1 });
    expect((await app.inject({ method: "GET", url })).json()).toMatchObject({ content, revision: 1 });
    expect((await put("", 1)).json()).toMatchObject({ content: "", revision: 2 });
    expect(db.prepare("SELECT COUNT(*) FROM weekly_plans").pluck().get()).toBe(1);
  });

  it("AC-06：响应丢失后原样重试幂等，不同内容旧版本才冲突", async () => {
    const url = "/api/weekly-plans/2027-01-04";
    const put = (content: string, expected_revision: number) => app.inject({ method: "PUT", url, payload: { content, expected_revision } });
    const first = (await put("推进项目", 0)).json();
    expect(first.revision).toBe(1);
    expect((await put("推进项目", 0)).json()).toEqual(first);
    const conflict = await put("另一个结果", 0);
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ error: "revision_conflict", current: first });
    expect((await put("另一个结果", 1)).json()).toMatchObject({ content: "另一个结果", revision: 2 });
    expect((await app.inject({ method: "GET", url: "/api/tasks" })).json()).toEqual([]);
  });

  it("AC-03/07：任务完成、删除项目和清单均不改变独立周目标", async () => {
    const url = "/api/weekly-plans/2027-01-18";
    const goal = (await app.inject({ method: "PUT", url, payload: { content: "交付评审结果", expected_revision: 0 } })).json();
    for (const kind of ["project", "list"]) {
      const project = (await app.inject({ method: "POST", url: "/api/projects", payload: { name: "目标关联验收", kind } })).json();
      const task = (await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "准备材料", project_id: project.id, gtd_state: "action" } })).json();
      await app.inject({ method: "PATCH", url: `/api/tasks/${task.id}`, payload: { status: "done" } });
      expect((await app.inject({ method: "GET", url })).json()).toEqual(goal);
      await app.inject({ method: "DELETE", url: `/api/projects/${project.id}` });
      expect((await app.inject({ method: "GET", url })).json()).toEqual(goal);
    }
  });

  it("AC-05：拒绝非法日期、非周一、非法正文和版本，码点上限支持 emoji", async () => {
    for (const date of ["2026-12-29", "2026-02-30", "not-a-date", "2026-13-01"]) {
      expect((await app.inject({ method: "GET", url: "/api/weekly-plans/" + date })).statusCode).toBe(400);
      expect((await app.inject({ method: "PUT", url: "/api/weekly-plans/" + date, payload: { content: "a", expected_revision: 0 } })).statusCode).toBe(400);
    }
    const url = "/api/weekly-plans/2027-01-11";
    for (const payload of [null, {}, { content: null, expected_revision: 0 }, { content: "x", expected_revision: -1 }, { content: "x", expected_revision: 1.5 }, { content: "x", expected_revision: "0" }, { content: "😀".repeat(3001), expected_revision: 0 }]) {
      expect((await app.inject({ method: "PUT", url, headers: { "content-type": "application/json" }, payload: JSON.stringify(payload) })).statusCode).toBe(400);
    }
    expect((await app.inject({ method: "PUT", url, payload: { content: "😀".repeat(3000), expected_revision: 0 } })).statusCode).toBe(200);
  });
});
