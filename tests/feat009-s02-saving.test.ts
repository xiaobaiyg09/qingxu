import { afterEach, describe, expect, it, vi } from "vitest";
import { WeeklyPlanStore } from "../web/src/components/weeklyPlanStore";
import type { WeeklyPlan } from "../web/src/types";

const plan = (content = "", revision = 0, week = "2026-12-21"): WeeklyPlan => ({ week_start: week, content, revision, created_at: null, updated_at: null });
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; }
describe("feat-009 S-02 保存控制器公共交互", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  it("AC-03/04：600ms 防抖；在途保存不覆盖新输入，同周串行续存", async () => {
    vi.useFakeTimers();
    const first = deferred<Response>();
    const writes: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, options?: RequestInit) => {
      if (!options?.method) return Response.json(plan());
      const body = JSON.parse(String(options.body)); writes.push(body.content);
      return writes.length === 1 ? first.promise : Response.json(plan(body.content, 2));
    }));
    const store = new WeeklyPlanStore("2026-12-21");
    await store.load("2026-12-21");
    store.edit("第一版");
    await vi.advanceTimersByTimeAsync(599); expect(writes).toEqual([]);
    await vi.advanceTimersByTimeAsync(1); expect(writes).toEqual(["第一版"]);
    store.edit("第二版");
    expect(store.getSnapshot().draft).toBe("第二版");
    first.resolve(Response.json(plan("第一版", 1)));
    await vi.advanceTimersByTimeAsync(0);
    expect(writes).toEqual(["第一版", "第二版"]);
    expect(store.getSnapshot()).toMatchObject({ draft: "第二版", status: "pristine", saved: { revision: 2 } });
    store.dispose();
  });

  it("AC-06：响应丢失停止重试，原快照确认后续存新草稿", async () => {
    vi.useFakeTimers();
    const writes: unknown[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, options?: RequestInit) => {
      if (!options?.method) return Response.json(plan());
      const body = JSON.parse(String(options.body)); writes.push(body);
      if (writes.length === 1) throw new Error("response lost");
      return Response.json(plan(body.content, writes.length === 2 ? 1 : 2));
    }));
    const store = new WeeklyPlanStore("2026-12-21"); await store.load("2026-12-21");
    store.edit("第一版"); expect(await store.save()).toBe(false);
    store.edit("第二版"); await vi.advanceTimersByTimeAsync(20000);
    expect(writes).toHaveLength(1);
    expect(await store.save(true)).toBe(true);
    expect(writes).toEqual([{ content: "第一版", expected_revision: 0 }, { content: "第一版", expected_revision: 0 }, { content: "第二版", expected_revision: 1 }]);
    expect(store.getSnapshot()).toMatchObject({ status: "pristine", draft: "第二版" }); store.dispose();
  });

  it("AC-07：读取失败不允许空白提交，旧周晚返回不覆盖新周", async () => {
    const old = deferred<Response>();
    vi.stubGlobal("fetch", vi.fn((url: string) => url.endsWith("2026-12-21") ? old.promise : Promise.resolve(Response.json(plan("新周", 1, "2026-12-28")))));
    const store = new WeeklyPlanStore("2026-12-21"); const pending = store.load("2026-12-21");
    await store.load("2026-12-28"); old.resolve(Response.json(plan("旧周", 1))); await pending;
    expect(store.getSnapshot()).toMatchObject({ week: "2026-12-28", draft: "新周" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await store.load("2027-01-04"); store.edit("不能编辑");
    expect(store.getSnapshot()).toMatchObject({ draft: "", status: "load_error", saved: null }); store.dispose();
  });

  it("AC-09：两个保存同时结束时，flush 等待最新草稿保存完成", async () => {
    const first = deferred<Response>();
    const writes: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, options?: RequestInit) => {
      if (!options?.method) return Response.json(plan());
      const content = JSON.parse(String(options.body)).content as string; writes.push(content);
      return writes.length === 1 ? first.promise : Response.json(plan(content, writes.length));
    }));
    const store = new WeeklyPlanStore("2026-12-21"); await store.load("2026-12-21");
    store.edit("初始快照"); const background = store.save();
    store.edit("最终草稿"); const navigationFlush = store.save();
    first.resolve(Response.json(plan("初始快照", 1)));
    expect(await background).toBe(true); expect(await navigationFlush).toBe(true);
    expect(writes).toEqual(["初始快照", "最终草稿"]);
    expect(store.getSnapshot()).toMatchObject({ draft: "最终草稿", status: "pristine", saved: { revision: 2 } }); store.dispose();
  });
});
