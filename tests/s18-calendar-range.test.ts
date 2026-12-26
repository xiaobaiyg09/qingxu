import { beforeEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { buildApp } from "../server/app";
import { initDb } from "../server/db";
import { isScheduleOverdue } from "../server/schedule";

describe("feat-002 S-04 日历范围查询", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  async function task(title: string, schedule: Record<string, unknown>) {
    const res = await app.inject({ method: "POST", url: "/api/tasks", payload: { title, ...schedule, gtd_state: "action" } });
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

  it.each([
    ["空选择", "project_ids="],
    ["尾部非法 token", "project_ids=1,abc"],
    ["头部非法 token", "project_ids=abc,1"],
    ["零 ID", "project_ids=0"],
    ["负数 ID", "project_ids=-1"],
    ["none 混用", "project_ids=none,inbox"],
  ])("AC-3：project_ids %s 返回字段错误", async (_name, query) => {
    const res = await app.inject({
      method: "GET", url: `/api/tasks?range_start=2026-12-17&range_end=2026-12-17&${query}`,
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ field: "project_ids" });
  });

  it.each(["banana", "1", "TRUE", ""])(
    "AC-3：hide_completed 非 true/false 值 %j 返回字段错误",
    async (value) => {
      const res = await app.inject({
        method: "GET",
        url: `/api/tasks?range_start=2026-12-17&range_end=2026-12-17&hide_completed=${encodeURIComponent(value)}`,
      });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({ field: "hide_completed" });
    }
  );

  it("AC-6：没有范围参数时保留旧查询", async () => {
    const today = new Date();
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    await task("旧今天查询", { schedule_type: "all_day", start_date: date, end_date: date });
    const res = await app.inject({ method: "GET", url: "/api/tasks?filter=today" });
    expect(res.statusCode).toBe(200);
    expect(res.json().map((t: { title: string }) => t.title)).toContain("旧今天查询");
  });

  it("AC-1/7：今天按时间相交且午夜结束不占今天", async () => {
    const today = new Date();
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const date = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    await task("跨到今天一点", {
      schedule_type: "timed", start_date: date(yesterday), start_time: "20:00", end_date: date(today), end_time: "01:00",
    });
    await task("今天午夜结束", {
      schedule_type: "timed", start_date: date(yesterday), start_time: "20:00", end_date: date(today), end_time: "00:00",
    });

    const res = await app.inject({ method: "GET", url: "/api/tasks?filter=today" });
    const result = res.json().map((t: { title: string }) => t.title);
    expect(result).toContain("跨到今天一点");
    expect(result).not.toContain("今天午夜结束");
  });

  it("AC-2：本周按排期范围相交", async () => {
    const now = new Date();
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const previousSunday = new Date(monday);
    previousSunday.setDate(monday.getDate() - 1);
    const date = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    await task("跨周全天", { schedule_type: "all_day", start_date: date(previousSunday), end_date: date(monday) });

    const res = await app.inject({ method: "GET", url: "/api/tasks?filter=week" });
    expect(res.json().map((t: { title: string }) => t.title)).toContain("跨周全天");
  });

  it("AC-4/5：逾期以排期结束时刻和全天末日判断", () => {
    const timed = { schedule_type: "timed", end_date: "2026-12-17", end_time: "10:00", status: "todo" };
    expect(isScheduleOverdue(timed, new Date(2026, 11, 17, 9, 30))).toBe(false);
    expect(isScheduleOverdue(timed, new Date(2026, 11, 17, 10, 1))).toBe(true);
    const allDay = { schedule_type: "all_day", end_date: "2026-12-18", end_time: null, status: "todo" };
    expect(isScheduleOverdue(allDay, new Date(2026, 11, 18, 23, 59))).toBe(false);
    expect(isScheduleOverdue(allDay, new Date(2026, 11, 19, 0, 0))).toBe(true);
    expect(isScheduleOverdue({ ...timed, status: "done" }, new Date(2026, 11, 18, 0, 0))).toBe(false);
  });
});
