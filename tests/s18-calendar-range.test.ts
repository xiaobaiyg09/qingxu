import { beforeEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { buildApp } from "../server/app";
import { initDb } from "../server/db";

describe("feat-002 S-04 日历范围查询", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  async function task(title: string, schedule: Record<string, unknown>) {
    const res = await app.inject({ method: "POST", url: "/api/tasks", payload: { title, ...schedule } });
    expect(res.statusCode).toBe(201);
    return res.json();
  }

  async function titles(rangeStart: string, rangeEnd = rangeStart) {
    const res = await app.inject({
      method: "GET", url: `/api/tasks?range_start=${rangeStart}&range_end=${rangeEnd}`,
    });
    expect(res.statusCode).toBe(200);
    return res.json().map((item: { title: string }) => item.title);
  }

  it("AC-1/2/7：范围相交遵循全天包含式与时间段半开区间", async () => {
    await task("两日全天", { schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-18" });
    await task("跨天到一点", {
      schedule_type: "timed", start_date: "2026-12-17", start_time: "20:00",
      end_date: "2026-12-18", end_time: "01:00",
    });
    await task("午夜结束", {
      schedule_type: "timed", start_date: "2026-12-17", start_time: "20:00",
      end_date: "2026-12-18", end_time: "00:00",
    });
    await task("午夜过一分钟", {
      schedule_type: "timed", start_date: "2026-12-17", start_time: "20:00",
      end_date: "2026-12-18", end_time: "00:01",
    });
    await task("无排期", { schedule_type: "none" });
    const parent = await task("有排期父任务", { schedule_type: "all_day", start_date: "2026-12-18", end_date: "2026-12-18" });
    await task("有排期子任务", {
      parent_id: parent.id, schedule_type: "all_day", start_date: "2026-12-18", end_date: "2026-12-18",
    });

    expect(await titles("2026-12-17")).toEqual(expect.arrayContaining([
      "两日全天", "跨天到一点", "午夜结束", "午夜过一分钟",
    ]));
    const day18 = await titles("2026-12-18");
    expect(day18).toEqual(expect.arrayContaining(["两日全天", "跨天到一点", "午夜过一分钟", "有排期父任务"]));
    expect(day18).not.toContain("午夜结束");
    expect(day18).not.toContain("无排期");
    expect(day18).not.toContain("有排期子任务");
    expect(new Set(day18).size).toBe(day18.length);
  });
});
