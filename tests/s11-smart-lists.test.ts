import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

describe("S-11 智能清单（今天/本周/全部）", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  function localDate(offsetDays: number): string {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  }

  function insertTask(title: string, due_date: string, status = "todo") {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO tasks(
        gtd_state, title, due_date, schedule_type, start_date, end_date, status, created_at, updated_at
      ) VALUES('action',?,?,?,?,?,?,?,?)
    `).run(title, due_date, "all_day", due_date, due_date, status, now, now);
  }

  it("AC-1：今天清单只含今天任务", async () => {
    insertTask("今天任务", localDate(0));
    insertTask("明天任务", localDate(1));
    const res = await app.inject({ method: "GET", url: "/api/tasks?filter=today" });
    const body = res.json();
    expect(body.map((t: { title: string }) => t.title)).toEqual(["今天任务"]);
  });

  it("AC-2：本周清单只含本周任务", async () => {
    insertTask("本周任务", localDate(0));
    insertTask("下周任务", localDate(7));
    const res = await app.inject({ method: "GET", url: "/api/tasks?filter=week" });
    const body = res.json();
    expect(body.map((t: { title: string }) => t.title)).toContain("本周任务");
    expect(body.map((t: { title: string }) => t.title)).not.toContain("下周任务");
  });

  it("AC-3：逾期任务标记 overdue", async () => {
    insertTask("逾期任务", localDate(-1), "todo");
    const res = await app.inject({ method: "GET", url: "/api/tasks?filter=all" });
    const body = res.json();
    expect(body[0].overdue).toBe(true);
  });

  it("AC-4：今天清单包含已完成任务", async () => {
    insertTask("已完成", localDate(0), "done");
    const res = await app.inject({ method: "GET", url: "/api/tasks?filter=today" });
    const body = res.json();
    expect(body.map((t: { title: string }) => t.title)).toContain("已完成");
  });
});
