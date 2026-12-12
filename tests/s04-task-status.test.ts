import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

describe("S-04 任务状态流转", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  async function createTask(title: string) {
    const res = await app.inject({
      method: "POST",
      url: "/api/tasks",
      payload: { title },
    });
    return res.json();
  }

  it("AC-1：status 可切换到 doing", async () => {
    const t = await createTask("任务");
    const res = await app.inject({
      method: "PATCH",
      url: `/api/tasks/${t.id}`,
      payload: { status: "doing" },
    });
    expect(res.json().status).toBe("doing");
  });

  it("AC-2：done 撤销后 status 回 todo 且 completed_at 清空", async () => {
    const t = await createTask("任务");
    await app.inject({
      method: "PATCH",
      url: `/api/tasks/${t.id}`,
      payload: { status: "done" },
    });
    const done = await app.inject({
      method: "PATCH",
      url: `/api/tasks/${t.id}`,
      payload: { status: "todo" },
    });
    const body = done.json();
    expect(body.status).toBe("todo");
    expect(body.completed_at).toBeNull();
  });

  it("AC-3：标记 done 时写入 completed_at", async () => {
    const t = await createTask("任务");
    const res = await app.inject({
      method: "PATCH",
      url: `/api/tasks/${t.id}`,
      payload: { status: "done" },
    });
    expect(res.json().completed_at).toBeTruthy();
  });
});
