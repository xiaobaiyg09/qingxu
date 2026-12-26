import { afterEach, describe, expect, it, vi } from "vitest";
import { WeeklyPlanStore } from "../web/src/components/weeklyPlanStore";
import type { WeeklyPlan } from "../web/src/types";

const plan = (content: string, revision: number): WeeklyPlan => ({ week_start: "2026-12-21", content, revision, created_at: null, updated_at: null });
describe("feat-009 S-05 冲突恢复", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("AC-01/03：保留双方正文，明确覆盖用最新版本，再次冲突继续提示", async () => {
    const writes: unknown[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, options?: RequestInit) => {
      if (!options?.method) return Response.json(plan("原始", 1));
      writes.push(JSON.parse(String(options.body)));
      return Response.json({ error: "revision_conflict", current: plan("远端" + writes.length, writes.length + 1) }, { status: 409 });
    }));
    const store = new WeeklyPlanStore("2026-12-21"); await store.load("2026-12-21");
    store.edit("我的草稿"); expect(await store.save()).toBe(false);
    expect(store.getSnapshot()).toMatchObject({ status: "conflict", draft: "我的草稿", current: { content: "远端1", revision: 2 } });
    expect(await store.overwrite()).toBe(false);
    expect(writes).toEqual([{ content: "我的草稿", expected_revision: 1 }, { content: "我的草稿", expected_revision: 2 }]);
    expect(store.getSnapshot()).toMatchObject({ status: "conflict", draft: "我的草稿", current: { content: "远端2", revision: 3 } }); store.dispose();
  });

  it("AC-03：冲突后草稿与远端相同，覆盖成功清除旧错误", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url: string, options?: RequestInit) => options?.method
      ? Response.json({ error: "revision_conflict", current: plan("远端", 2) }, { status: 409 })
      : Response.json(plan("原始", 1))));
    const store = new WeeklyPlanStore("2026-12-21"); await store.load("2026-12-21");
    store.edit("我的草稿"); await store.save(); store.edit("远端");
    expect(await store.overwrite()).toBe(true);
    expect(store.getSnapshot()).toMatchObject({ status: "pristine", draft: "远端", error: undefined });
    expect(store.hasUnsaved()).toBe(false); store.dispose();
  });
});
