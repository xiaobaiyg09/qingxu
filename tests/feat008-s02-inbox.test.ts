import { describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

describe("feat-008 S-02 inbox collection", () => {
  it("AC-1: new tasks default to inbox and inbox filter excludes actions", async () => {
    const db = new Database(":memory:"); initDb(db); const app = buildApp(db);
    const inbox = await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "捕捉事项" } });
    const action = await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "已承诺", gtd_state: "action" } });
    expect(inbox.json().gtd_state).toBe("inbox");
    expect(action.json().gtd_state).toBe("action");
    const rows = (await app.inject({ method: "GET", url: "/api/tasks?filter=inbox" })).json();
    expect(rows.map((x: { title: string }) => x.title)).toEqual(["捕捉事项"]);
    await app.close(); db.close();
  });

  it("AC-2: rejects invalid gtd state", async () => {
    const db = new Database(":memory:"); initDb(db); const app = buildApp(db);
    const res = await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "不合法", gtd_state: "maybe" } });
    expect(res.statusCode).toBe(400);
    await app.close(); db.close();
  });
});
