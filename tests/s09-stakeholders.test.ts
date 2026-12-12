import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

describe("S-09 干系人 + 沟通记录", () => {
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

  it("AC-1：新增干系人出现在项目干系人列表", async () => {
    const p = await createProject();
    const res = await app.inject({
      method: "POST",
      url: "/api/stakeholders",
      payload: { project_id: p.id, name: "李总", role: "客户", influence: "high", expectation: "按时交付" },
    });
    expect(res.statusCode).toBe(201);
    const list = await app.inject({ method: "GET", url: `/api/projects/${p.id}/stakeholders` });
    const body = list.json();
    expect(body).toHaveLength(1);
    expect(body[0].name).toBe("李总");
  });

  it("AC-2：追加沟通记录默认当前日期且可改日期", async () => {
    const p = await createProject();
    const sh = await app.inject({
      method: "POST",
      url: "/api/stakeholders",
      payload: { project_id: p.id, name: "李总" },
    });
    const sid = sh.json().id;
    const res = await app.inject({
      method: "POST",
      url: `/api/stakeholders/${sid}/communications`,
      payload: { content: "讨论了延期", date: "2026-12-10" },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().date).toBe("2026-12-10");
  });

  it("AC-3：删除干系人级联删除沟通记录", async () => {
    const p = await createProject();
    const sh = await app.inject({
      method: "POST",
      url: "/api/stakeholders",
      payload: { project_id: p.id, name: "李总" },
    });
    const sid = sh.json().id;
    await app.inject({
      method: "POST",
      url: `/api/stakeholders/${sid}/communications`,
      payload: { content: "沟通", date: "2026-12-10" },
    });
    const res = await app.inject({ method: "DELETE", url: `/api/stakeholders/${sid}` });
    expect(res.statusCode).toBe(204);
    const logCount = (db.prepare("SELECT COUNT(*) c FROM communication_logs WHERE stakeholder_id=?").get(sid) as { c: number }).c;
    expect(logCount).toBe(0);
  });
});
