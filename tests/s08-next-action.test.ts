import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

describe("S-08 下一步行动 + 卡住检测", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  async function createProject(status = "active") {
    const res = await app.inject({ method: "POST", url: "/api/projects", payload: { name: "项目", status } });
    return res.json();
  }

  it("AC-1：活跃项目无下一步行动时 stuck=true", async () => {
    const p = await createProject("active");
    const res = await app.inject({ method: "GET", url: `/api/projects/${p.id}/stuck` });
    expect(res.json()).toEqual({ stuck: true });
  });

  it("AC-2：设置下一步行动后 stuck=false", async () => {
    const p = await createProject("active");
    await app.inject({
      method: "PATCH",
      url: `/api/projects/${p.id}`,
      payload: { next_action_text: "写 PRD" },
    });
    const res = await app.inject({ method: "GET", url: `/api/projects/${p.id}/stuck` });
    expect(res.json()).toEqual({ stuck: false });
  });

  it("AC-3：暂停/Someday/已完成/归档项目不参与卡住检测", async () => {
    for (const status of ["paused", "someday", "completed", "archived"]) {
      const p = await createProject(status);
      const res = await app.inject({ method: "GET", url: `/api/projects/${p.id}/stuck` });
      expect(res.json()).toEqual({ stuck: false });
    }
  });
});
