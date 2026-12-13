#!/usr/bin/env node
// feat-002 S-11 全天区与小时轴双向拖动验证。Node 22+，Chrome 需开 --remote-debugging-port。
// 用法：node scripts/verify-calendar-s11.mjs [cdpPort] [origin]
// 每个场景使用独立浏览器上下文 + 模拟 /api，不读写真实任务数据。

const port = Number(process.argv[2] ?? 9222);
const origin = process.argv[3] ?? "http://localhost:5173";
const base = "http://127.0.0.1:" + port;

const version = await (await fetch(base + "/json/version")).json();
const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});
let nextId = 0;
const pending = new Map();
const exceptions = [];
ws.addEventListener("message", ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.method === "Runtime.exceptionThrown") exceptions.push(msg.params.exceptionDetails.text);
  const entry = pending.get(msg.id);
  if (!entry) return;
  pending.delete(msg.id);
  if (msg.error) entry.reject(new Error(JSON.stringify(msg.error)));
  else entry.resolve(msg.result);
});
function send(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

function fixture(schedule) {
  const iso = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  const today = iso(new Date());
  const project = { id: 11, name: "S11 项目", color: "#4772fa", group_name: null, status: "active", goal: null, notes: null, due_date: null, next_action_task_id: null, next_action_text: null, pinned: 0, created_at: "", updated_at: "" };
  const state = {
    task: { id: 51, title: "S11 转换任务", project_id: 11, status: "todo", priority: "none", due_date: today, notes: null, parent_id: null, sort_order: null, completed_at: null, created_at: today, updated_at: today, overdue: false, tags: [], ...schedule(today) },
    failPatch: false,
    patches: [],
  };
  window.__s11 = state;
  const native = window.fetch.bind(window);
  window.fetch = (input, options = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    const method = (options.method || "GET").toUpperCase();
    if (!url.pathname.startsWith("/api/")) return native(input, options);
    const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
    if (method === "GET" && url.pathname === "/api/projects") return json([project]);
    if (method === "GET" && url.pathname === "/api/tags") return json([]);
    if (method === "GET" && url.pathname === "/api/tasks/51/tags") return json([]);
    if (method === "GET" && url.pathname === "/api/tasks") {
      if (url.searchParams.has("parent_id")) return json([]);
      return json([{ ...state.task }]);
    }
    if (method === "PATCH" && url.pathname === "/api/tasks/51") {
      const patch = JSON.parse(options.body);
      state.patches.push(patch);
      if (state.failPatch) return json({ error: "injected" }, 500);
      Object.assign(state.task, patch);
      return json({ ...state.task });
    }
    return json({ error: "unexpected " + method + " " + url.pathname }, 500);
  };
}

let checks = 0;
const check = (label, ok, detail) => {
  if (!ok) throw new Error("FAIL " + label + (detail ? " | " + detail : ""));
  checks++;
  console.log("PASS " + label + (detail ? " | " + detail : ""));
};

async function openCalendar(schedule) {
  const context = (await send("Target.createBrowserContext")).browserContextId;
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId: context });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const cdp = (method, params) => send(method, params, sessionId);
  const evaluate = async (expression) => {
    const r = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
    return r.result.value;
  };
  const waitFor = async (expression, label) => {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      if (await evaluate(expression)) return;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error("timeout: " + label);
  };
  const rect = (selector) => evaluate("(() => { const el = document.querySelector(" + JSON.stringify(selector) + "); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()");
  const drag = async (from, to) => {
    await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: from.x, y: from.y });
    await cdp("Input.dispatchMouseEvent", { type: "mousePressed", x: from.x, y: from.y, button: "left", clickCount: 1 });
    await new Promise((r) => setTimeout(r, 80));
    const steps = 12;
    for (let i = 1; i <= steps; i++) {
      await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: from.x + (to.x - from.x) * i / steps, y: from.y + (to.y - from.y) * i / steps, button: "left", buttons: 1 });
      await new Promise((r) => setTimeout(r, 16));
    }
    await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x: to.x, y: to.y, button: "left", clickCount: 1 });
  };
  await cdp("Runtime.enable");
  await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1600, height: 1400, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: "(" + fixture.toString() + ")(" + schedule.toString() + ")" });
  await cdp("Page.navigate", { url: origin + "/calendar" });
  await waitFor("!!document.querySelector('.fc-event') && !document.querySelector('.calendar-loading')", "calendar ready");
  return { cdp, evaluate, waitFor, rect, drag, context };
}

try {
  // AC-1：单日全天拖到小时轴 14:30
  const a = await openCalendar(function (today) {
    return { schedule_type: "all_day", start_date: today, end_date: today };
  });
  const allDayBox = await a.rect(".fc-daygrid-event, .fc-event");
  check("AC-1 全天事件存在", !!allDayBox, JSON.stringify(allDayBox));
  const slot = await a.rect(".fc-timegrid-slot-lane");
  check("小时轴存在", !!slot, JSON.stringify(slot));
  await a.drag(
    { x: allDayBox.x + allDayBox.w / 2, y: allDayBox.y + allDayBox.h / 2 },
    { x: slot.x + slot.w / 2, y: slot.y + slot.h / 2 }
  );
  await a.waitFor("window.__s11.patches.length > 0", "all-day to timed patch");
  const toTimed = await a.evaluate("window.__s11.patches[0]");
  check("AC-1 全天转为一小时时间段", toTimed.schedule_type === "timed" && toTimed.start_time && toTimed.end_time
    , JSON.stringify(toTimed));
  check("AC-1 转换后恰好一小时", await a.evaluate("(() => { const p = window.__s11.patches[0]; const m = (d, t) => Date.UTC(+d.slice(0,4), +d.slice(5,7)-1, +d.slice(8,10)) / 60000 + (+t.slice(0,2) * 60 + +t.slice(3,5)); return m(p.end_date, p.end_time) - m(p.start_date, p.start_time) === 60; })()"), JSON.stringify(toTimed));
  await send("Target.disposeBrowserContext", { browserContextId: a.context });

  // AC-1 午夜边界：全天拖到 23:30，应得 23:30→次日00:30。
  const late = await openCalendar(function (today) {
    return { schedule_type: "all_day", start_date: today, end_date: today };
  });
  const lateAllDay = await late.rect(".fc-daygrid-event, .fc-event");
  // 默认时段 08:00-23:00 不含 23:30，先展开完整时段。
  await late.evaluate("Array.from(document.querySelectorAll('.calendar-toolbar-actions button')).find(b => b.getAttribute('aria-label') === '展开完整时段')?.click()");
  await new Promise((r) => setTimeout(r, 400));
  const lateSlotY = await late.evaluate("(() => { const el = Array.from(document.querySelectorAll('.fc-timegrid-slot')).find(n => n.getAttribute('data-time') === '23:30:00'); if (!el) return null; const r = el.getBoundingClientRect(); return r.y + r.height / 2; })()");
  check("23:30 时间格可定位", lateSlotY !== null, "y=" + lateSlotY);
  await late.drag(
    { x: lateAllDay.x + lateAllDay.w / 2, y: lateAllDay.y + lateAllDay.h / 2 },
    { x: lateAllDay.x + lateAllDay.w / 2, y: lateSlotY }
  );
  await late.waitFor("window.__s11.patches.length > 0", "late-night patch");
  const latePatch = await late.evaluate("window.__s11.patches[0]");
  check("AC-1 23:30 落点跨到次日 00:30", latePatch.start_time === "23:30" && latePatch.end_time === "00:30" && latePatch.end_date !== latePatch.start_date, JSON.stringify(latePatch));
  check("AC-1 23:30 落点仍为一小时", await late.evaluate("(() => { const p = window.__s11.patches[0]; const m = (d, t) => Date.UTC(+d.slice(0,4), +d.slice(5,7)-1, +d.slice(8,10)) / 60000 + (+t.slice(0,2) * 60 + +t.slice(3,5)); return m(p.end_date, p.end_time) - m(p.start_date, p.start_time) === 60; })()"), JSON.stringify(latePatch));
  await send("Target.disposeBrowserContext", { browserContextId: late.context });

  // AC-2：跨日时间段拖到全天区
  const b = await openCalendar(function (today) {
    // 用较早时段保证事件在可视区内：09:00 跨到次日 01:00，覆盖两天。
    const next = new Date(today + "T00:00:00");
    next.setDate(next.getDate() + 1);
    const nextDay = [next.getFullYear(), String(next.getMonth() + 1).padStart(2, "0"), String(next.getDate()).padStart(2, "0")].join("-");
    return { schedule_type: "timed", start_date: today, start_time: "09:00", end_date: nextDay, end_time: "01:00" };
  });
  const timedBox = await b.rect(".fc-timegrid-event, .fc-event");
  check("AC-2 时间段事件存在", !!timedBox, JSON.stringify(timedBox));
  const allDayRow = await b.rect(".fc-daygrid-body");
  check("全天区存在", !!allDayRow, JSON.stringify(allDayRow));
  await b.drag(
    { x: timedBox.x + timedBox.w / 2, y: timedBox.y + timedBox.h / 2 },
    { x: allDayRow.x + allDayRow.w / 2, y: allDayRow.y + allDayRow.h / 2 }
  );
  await b.waitFor("window.__s11.patches.length > 0", "timed to all-day patch");
  const toAllDay = await b.evaluate("window.__s11.patches[0]");
  check("AC-2 时间段转为全天并清空时间", toAllDay.schedule_type === "all_day" && toAllDay.start_time === null && toAllDay.end_time === null, JSON.stringify(toAllDay));
  check("AC-2 保留两日覆盖跨度", await b.evaluate("(() => { const p = window.__s11.patches[0]; const d = (s) => Date.UTC(+s.slice(0,4), +s.slice(5,7)-1, +s.slice(8,10)) / 86400000; return d(p.end_date) - d(p.start_date) === 1; })()"), JSON.stringify(toAllDay));
  await send("Target.disposeBrowserContext", { browserContextId: b.context });

  // AC-3：转换保存失败回退
  const c = await openCalendar(function (today) {
    return { schedule_type: "all_day", start_date: today, end_date: today };
  });
  await c.evaluate("window.__s11.failPatch = true");
  const before = await c.rect(".fc-daygrid-event, .fc-event");
  const slot2 = await c.rect(".fc-timegrid-slot-lane");
  await c.drag(
    { x: before.x + before.w / 2, y: before.y + before.h / 2 },
    { x: slot2.x + slot2.w / 2, y: slot2.y + slot2.h / 2 }
  );
  await c.waitFor("window.__s11.patches.length > 0", "failing conversion");
  await new Promise((r) => setTimeout(r, 700));
  const after = await c.rect(".fc-daygrid-event, .fc-event");
  check("AC-3 失败恢复原区域", !!after && Math.abs(after.y - before.y) < 3, "before=" + before.y + " after=" + (after && after.y));
  check("AC-3 失败有错误播报", await c.evaluate("document.querySelector('.calendar-status-announcer')?.getAttribute('role') === 'alert'"));
  check("AC-3 不遗留第二份事件", await c.evaluate("document.querySelectorAll('.fc-event').length === 1"));
  check("AC-3 数据库仍为全天", await c.evaluate("window.__s11.task.schedule_type === 'all_day'"));
  await send("Target.disposeBrowserContext", { browserContextId: c.context });

  check("无未捕获浏览器异常", exceptions.length === 0, exceptions.join("; "));
  console.log("\n" + checks + "/" + checks + " 项通过");
} finally {
  ws.close();
}
