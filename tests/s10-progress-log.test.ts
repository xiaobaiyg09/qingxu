import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

describe("S-10 项目进展记录", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  async function createProject() {
    const res = await app.inject({ method: "POST", url: "/api/projects", payload: { name: "项目" } });
    return res.json();
  }

  it("AC-1：录入进展默认当前日期", async () => {
    const p = await createProject();
    const res = await app.inject({
      method: "POST",
      url: `/api/projects/${p.id}/progress-logs`,
      payload: { content: "完成了首页" },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().content).toBe("完成了首页");
    expect(res.json().date).toBeTruthy();
  });

  it("AC-2：改日期后记录落入对应日期", async () => {
    const p = await createProject();
    const res = await app.inject({
      method: "POST",
      url: `/api/projects/${p.id}/progress-logs`,
      payload: { content: "昨天做的", date: "2026-12-11" },
    });
    expect(res.json().date).toBe("2026-12-11");
  });

  it("AC-3：按 date 倒序展示", async () => {
    const p = await createProject();
    await app.inject({ method: "POST", url: `/api/projects/${p.id}/progress-logs`, payload: { content: "旧", date: "2026-12-10" } });
    await app.inject({ method: "POST", url: `/api/projects/${p.id}/progress-logs`, payload: { content: "新", date: "2026-12-12" } });
    const list = await app.inject({ method: "GET", url: `/api/projects/${p.id}/progress-logs` });
    const body = list.json();
    expect(body[0].content).toBe("新");
    expect(body[1].content).toBe("旧");
  });
});
