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

  it("AC-3：范围查询支持项目、收件箱、none 与完成过滤", async () => {
    const p1 = await app.inject({ method: "POST", url: "/api/projects", payload: { name: "项目一" } });
    const p2 = await app.inject({ method: "POST", url: "/api/projects", payload: { name: "项目二" } });
    const schedule = { schedule_type: "all_day", start_date: "2026-12-17", end_date: "2026-12-17" };
    await task("项目一未完成", { ...schedule, project_id: p1.json().id });
    await task("项目二未完成", { ...schedule, project_id: p2.json().id });
    await task("收件箱未完成", schedule);
    await task("项目一已完成", { ...schedule, project_id: p1.json().id, status: "done" });

    const base = "/api/tasks?range_start=2026-12-17&range_end=2026-12-17";
    expect((await app.inject({ method: "GET", url: base })).json().map((t: { title: string }) => t.title)).toHaveLength(4);
    expect((await app.inject({ method: "GET", url: `${base}&project_ids=${p1.json().id}` })).json().map((t: { title: string }) => t.title)).toEqual(expect.arrayContaining(["项目一未完成", "项目一已完成"]));
    expect((await app.inject({ method: "GET", url: `${base}&project_ids=inbox` })).json().map((t: { title: string }) => t.title)).toEqual(["收件箱未完成"]);
    expect((await app.inject({ method: "GET", url: `${base}&project_ids=${p2.json().id},inbox` })).json().map((t: { title: string }) => t.title)).toEqual(expect.arrayContaining(["项目二未完成", "收件箱未完成"]));
    expect((await app.inject({ method: "GET", url: `${base}&project_ids=none` })).json()).toEqual([]);
    expect((await app.inject({ method: "GET", url: `${base}&hide_completed=true` })).json().map((t: { title: string }) => t.title)).not.toContain("项目一已完成");
  });

  it.each([
    ["仅开始", "/api/tasks?range_start=2026-12-17", "range_start and range_end"],
    ["无效日期", "/api/tasks?range_start=2026-02-30&range_end=2026-03-01", "range_start"],
    ["反向范围", "/api/tasks?range_start=2026-12-18&range_end=2026-12-17", "range_end"],
  ])("AC-3：%s 返回 400", async (_name, url, expected) => {
    const res = await app.inject({ method: "GET", url });
    expect(res.statusCode).toBe(400);
    expect(JSON.stringify(res.json())).toContain(expected);
  });

  it("AC-6：没有范围参数时保留旧查询", async () => {
    const today = new Date();
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    await task("旧今天查询", { schedule_type: "all_day", start_date: date, end_date: date });
    const res = await app.inject({ method: "GET", url: "/api/tasks?filter=today" });
    expect(res.statusCode).toBe(200);
    expect(res.json().map((t: { title: string }) => t.title)).toContain("旧今天查询");
  });
});
