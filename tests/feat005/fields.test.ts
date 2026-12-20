import { describe, expect, it, afterEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../../server/db";
import { buildApp } from "../../server/app";
import { localToday } from "../../server/dates";

// feat-005 S-01/S-02：initiatives 字段与进展记录自动留痕字段透出
describe("feat-005 S-02 initiatives 与进展记录字段", () => {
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
  async function createProject(app: ReturnType<typeof buildApp>, name = "项目") {
    const res = await app.inject({ method: "POST", url: "/api/projects", payload: { name } });
    return res.json() as { id: number };
  }

  it("PATCH/GET initiatives：保存、读取、清空", async () => {
    const app = setup();
    const { id } = await createProject(app);
    const url = `/api/projects/${id}`;
    await app.inject({ method: "PATCH", url, payload: { initiatives: "## 主线\n- 打通链路" } });
    expect((await app.inject({ method: "GET", url })).json()).toMatchObject({ initiatives: "## 主线\n- 打通链路" });
    // 列表接口一并返回
    expect((await app.inject({ method: "GET", url: "/api/projects" })).json()[0]).toMatchObject({ initiatives: "## 主线\n- 打通链路" });
    // 清空 → null
    await app.inject({ method: "PATCH", url, payload: { initiatives: null } });
    expect((await app.inject({ method: "GET", url })).json()).toMatchObject({ initiatives: null });
  });

  it("超长 initiatives 返回 400 且不写入", async () => {
    const app = setup();
    const { id } = await createProject(app);
    const long = "x".repeat(20001);
    expect((await app.inject({ method: "PATCH", url: `/api/projects/${id}`, payload: { initiatives: long } })).statusCode).toBe(400);
    expect((await app.inject({ method: "GET", url: `/api/projects/${id}` })).json()).toMatchObject({ initiatives: null });
  });

  it("非字符串 initiatives 返回 400", async () => {
    const app = setup();
    const { id } = await createProject(app);
    for (const v of [42, [], {}, true]) {
      expect((await app.inject({ method: "PATCH", url: `/api/projects/${id}`, payload: { initiatives: v } })).statusCode).toBe(400);
    }
  });

  it("goal/notes 同样接受 Markdown 并有长度上限", async () => {
    const app = setup();
    const { id } = await createProject(app);
    const url = `/api/projects/${id}`;
    await app.inject({ method: "PATCH", url, payload: { goal: "**目标**", notes: "> 背景" } });
    expect((await app.inject({ method: "GET", url })).json()).toMatchObject({ goal: "**目标**", notes: "> 背景" });
    expect((await app.inject({ method: "PATCH", url, payload: { goal: "y".repeat(20001) } })).statusCode).toBe(400);
    expect((await app.inject({ method: "PATCH", url, payload: { notes: "y".repeat(20001) } })).statusCode).toBe(400);
  });

  it("进展记录返回 auto_generated 与 source_task_id，手工记录默认 0/null", async () => {
    const app = setup();
    const { id } = await createProject(app);
    await app.inject({ method: "POST", url: `/api/projects/${id}/progress-logs`, payload: { content: "手工记录" } });
    const logs = (await app.inject({ method: "GET", url: `/api/projects/${id}/progress-logs` })).json() as Array<Record<string, unknown>>;
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ content: "手工记录", auto_generated: 0, source_task_id: null });
  });

  it("进展记录业务日期默认今天", async () => {
    const app = setup();
    const { id } = await createProject(app);
    await app.inject({ method: "POST", url: `/api/projects/${id}/progress-logs`, payload: { content: "默认日期" } });
    const logs = (await app.inject({ method: "GET", url: `/api/projects/${id}/progress-logs` })).json() as Array<{ date: string }>;
    expect(logs[0].date).toBe(localToday());
  });
});
