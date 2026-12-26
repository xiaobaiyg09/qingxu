import Database from "better-sqlite3";
import { afterEach, describe, expect, it, vi } from "vitest";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";
import { weekRange } from "../server/dates";
import { shiftTimelineDate } from "../shared/continuousTimelineRange";

describe("feat-009 S-03 所选周任务范围", () => {
  afterEach(() => vi.useRealTimers());
  it("S-02 AC-01：周日归属前一周一，跨年周保持完整范围", () => {
    expect(weekRange("2027-01-03")).toEqual({ start: "2026-12-28", end: "2027-01-03" });
    expect(shiftTimelineDate("2026-12-28", 7)).toBe("2027-01-04");
    expect(shiftTimelineDate("2027-01-04", -7)).toBe("2026-12-28");
  });
  it("AC-03：按所选周查询相交行动，保留去向过滤并拒绝非周一", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-25T12:00:00"));
    const db = new Database(":memory:"); initDb(db); const app = buildApp(db);
    for (const [title, start_date, end_date, gtd_state] of [["跨周行动", "2026-12-27", "2026-12-29", "action"], ["旧周", "2026-12-21", "2026-12-21", "action"], ["参考", "2026-12-28", "2026-12-28", "reference"]]) {
      await app.inject({ method: "POST", url: "/api/tasks", payload: { title, start_date, end_date, schedule_type: "all_day", gtd_state } });
    }
    const response = await app.inject({ method: "GET", url: "/api/tasks?filter=week&week_start=2026-12-28" });
    expect(response.json().map((t: { title: string }) => t.title)).toEqual(["跨周行动"]);
    expect((await app.inject({ method: "GET", url: "/api/tasks?filter=week&week_start=2026-12-29" })).statusCode).toBe(400);
    expect((await app.inject({ method: "GET", url: "/api/tasks?filter=week" })).json().some((task: { title: string }) => task.title === "旧周")).toBe(true);
    expect((await app.inject({ method: "GET", url: "/api/tasks?filter=week&week_start=2026-12-21" })).json().some((task: { title: string }) => task.title === "旧周")).toBe(true);
    await app.close(); db.close();
  });
});
