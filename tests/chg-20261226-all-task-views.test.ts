import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { Sidebar } from "../web/src/components/Sidebar";
import type { Task } from "../web/src/types";
import { describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";
import { localToday } from "../server/dates";

describe("所有任务日期视图", () => {
  it("汇总日期视图仅包含四种已整理去向，原行动视图只包含行动，无日期事项不进日期视图", async () => {
    const db = new Database(":memory:"); initDb(db); const app = buildApp(db);
    try {
      for (const state of ["action", "waiting", "reference", "someday", "inbox"]) {
        await app.inject({ method: "POST", url: "/api/tasks", payload: { title: state, gtd_state: state, due_date: localToday() } });
      }
      await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "无日期", gtd_state: "reference" } });
      for (const query of ["filter=today", "filter=week", "range_start=" + localToday() + "&range_end=" + localToday()]) {
        const actions = (await app.inject({ method: "GET", url: "/api/tasks?" + query })).json();
        expect(actions.map((t: { title: string }) => t.title)).toEqual(["action"]);
        const all = (await app.inject({ method: "GET", url: "/api/tasks?" + query + "&scope=all" })).json();
        expect(all.map((t: { title: string }) => t.title).sort()).toEqual(["action", "reference", "someday", "waiting"]);
      }
      expect((await app.inject({ method: "GET", url: "/api/tasks?filter=all" })).json()).toHaveLength(5);
    } finally { await app.close(); db.close(); }
  });
});

describe("收集箱与已整理事项分离", () => {
  it("分流进入所有任务，四类之间切换不增量，退回收集箱即移出且保留排期", async () => {
    const db = new Database(":memory:"); initDb(db); const app = buildApp(db);
    try {
      const task = (await app.inject({ method: "POST", url: "/api/tasks", payload: { title: "待整理", due_date: localToday() } })).json();
      const all = async () => (await app.inject({ method: "GET", url: "/api/tasks?filter=all" })).json();
      expect(await all()).toHaveLength(0);
      expect((await app.inject({ method: "GET", url: "/api/tasks?filter=inbox" })).json()).toHaveLength(1);
      expect((await app.inject({ method: "GET", url: "/api/tasks" })).json()).toHaveLength(1);
      for (const state of ["action", "waiting", "reference", "someday"]) {
        await app.inject({ method: "PATCH", url: "/api/tasks/" + task.id, payload: { gtd_state: state } });
        expect(await all()).toHaveLength(1);
        expect((await all())[0]).toMatchObject({ id: task.id, gtd_state: state, due_date: localToday() });
        expect((await app.inject({ method: "GET", url: "/api/tasks?filter=inbox" })).json()).toHaveLength(0);
      }
      await app.inject({ method: "PATCH", url: "/api/tasks/" + task.id, payload: { gtd_state: "inbox" } });
      expect(await all()).toHaveLength(0);
      expect((await app.inject({ method: "GET", url: "/api/tasks?filter=today&scope=all" })).json()).toHaveLength(0);
      expect((await app.inject({ method: "GET", url: "/api/tasks/" + task.id })).json().due_date).toBe(localToday());
    } finally { await app.close(); db.close(); }
  });
});


describe("侧栏收集箱和所有任务独立计数", () => {
  it("只统计各自未完成顶层事项，子任务与已完成事项不重复累计", () => {
    const tasks = [
      { gtd_state: "inbox", parent_id: null, status: "todo" },
      ...["action", "waiting", "reference", "someday"].map(gtd_state => ({ gtd_state, parent_id: null, status: "todo" })),
      { gtd_state: "action", parent_id: 1, status: "todo" },
      { gtd_state: "action", parent_id: null, status: "done" },
      { gtd_state: "inbox", parent_id: null, status: "done" },
    ] as Task[];
    const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(Sidebar, { projects: [], tasks, tags: [], onTagsChanged() {} })));
    expect(html).toMatch(/aria-label="收集箱"[^>]*>.*?class="item-count">1<\/span>/);
    expect(html).toMatch(/aria-label="所有任务"[^>]*>.*?class="item-count">4<\/span>/);
  });
});
