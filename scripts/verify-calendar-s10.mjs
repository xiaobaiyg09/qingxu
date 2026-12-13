#!/usr/bin/env node
// feat-002 S-10 真实鼠标拖拽/拉伸验证。Node 22+，Chrome 需开 --remote-debugging-port。
// 用法：node scripts/verify-calendar-s10.mjs [cdpPort] [origin]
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

// 注入到页面：固定任务的模拟 API，记录每次 PATCH。
function fixture(startTime, endTime) {
  const iso = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  const today = iso(new Date());
  const project = { id: 11, name: "S10 项目", color: "#4772fa", group_name: null, status: "active", goal: null, notes: null, due_date: null, next_action_task_id: null, next_action_text: null, pinned: 0, created_at: "", updated_at: "" };
  const state = {
    task: { id: 41, title: "S10 拖动任务", project_id: 11, status: "todo", priority: "none", due_date: today, schedule_type: "timed", start_date: today, start_time: startTime, end_date: today, end_time: endTime, notes: null, parent_id: null, sort_order: null, completed_at: null, created_at: today, updated_at: today, overdue: false, tags: [] },
    failPatch: false,
    patches: [],
  };
  window.__s10 = state;
  const native = window.fetch.bind(window);
  window.fetch = (input, options = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    const method = (options.method || "GET").toUpperCase();
    if (!url.pathname.startsWith("/api/")) return native(input, options);
    const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
    if (method === "GET" && url.pathname === "/api/projects") return json([project]);
    if (method === "GET" && url.pathname === "/api/tags") return json([]);
    if (method === "GET" && url.pathname === "/api/tasks/41/tags") return json([]);
    if (method === "GET" && url.pathname === "/api/tasks") {
      if (url.searchParams.has("parent_id")) return json([]);
      return json([{ ...state.task }]);
    }
    if (method === "PATCH" && url.pathname === "/api/tasks/41") {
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

async function openCalendar(startTime, endTime) {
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
  const slotY = (time) => evaluate("(() => { const hour = Number(" + JSON.stringify(time) + ".slice(0, 2)); const el = Array.from(document.querySelectorAll('.fc-timegrid-slot-label')).find(n => n.textContent.trim() === hour + '时'); if (!el) return null; const r = el.getBoundingClientRect(); return r.y + r.height / 2; })()");
  const eventBox = () => rect(".fc-event");

  await cdp("Runtime.enable");
  await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: "(" + fixture.toString() + ")(\"" + startTime + "\",\"" + endTime + "\")" });
  await cdp("Page.navigate", { url: origin + "/calendar" });
  await waitFor("!!document.querySelector('.fc-event') && !document.querySelector('.calendar-loading')", "calendar ready");
  return { cdp, evaluate, waitFor, rect, drag, slotY, eventBox, context };
}

try {
  // 场景 1：09:00-10:30 移动到 14:00
  const a = await openCalendar("09:00", "10:30");
  const box = await a.eventBox();
  check("AC-1 初始 09:00-10:30 事件存在", !!box, JSON.stringify(box));
  check("事件位于今天列", await a.evaluate("(() => { const el = document.querySelector('.fc-event'); const col = el.closest('.fc-timegrid-col'); const head = document.querySelector('.fc-col-header-cell.fc-day-today'); return !!col && !!head && col.getAttribute('data-date') === head.getAttribute('data-date'); })()"));
  const y09 = await a.slotY("09:00");
  const y14 = await a.slotY("14:00");
  check("时间轴刻度可定位", y09 !== null && y14 !== null, "y09=" + y09 + " y14=" + y14);
  await a.drag({ x: box.x + box.w / 2, y: box.y + box.h / 2 }, { x: box.x + box.w / 2, y: box.y + box.h / 2 + (y14 - y09) });
  await a.waitFor("window.__s10.patches.length > 0", "drop patch");
  const dropPatch = await a.evaluate("window.__s10.patches[0]");
  check("AC-1 拖到 14:00 保存 14:00-15:30", dropPatch.start_time === "14:00" && dropPatch.end_time === "15:30", JSON.stringify(dropPatch));
  check("AC-4 拖拽不误触详情", await a.evaluate("!document.querySelector('.inline-detail')"));

  // 取消拖拽（拖出又放回原位）后，点击仍应能打开详情。
  const boxCancel = await a.eventBox();
  await a.drag({ x: boxCancel.x + boxCancel.w / 2, y: boxCancel.y + boxCancel.h / 2 }, { x: boxCancel.x + boxCancel.w / 2, y: boxCancel.y + boxCancel.h / 2 + 6 });
  await new Promise((r) => setTimeout(r, 400));
  const clickPoint = await a.eventBox();
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
    await a.cdp("Input.dispatchMouseEvent", { type, x: clickPoint.x + clickPoint.w / 2, y: clickPoint.y + clickPoint.h / 2, button: "left", clickCount: 1 });
  }
  await a.waitFor("!!document.querySelector('.inline-detail')", "detail opens after cancelled drag");
  check("AC-4 取消拖拽后仍可打开详情", true);
  await send("Target.disposeBrowserContext", { browserContextId: a.context });

  // 场景 2：09:00-10:00 底部拉伸到 11:30，再验证失败回退
  const b = await openCalendar("09:00", "10:00");
  const y1130 = await b.slotY("11:30");
  const y1200 = await b.slotY("12:00");
  const perHour = y1200 - y1130;
  const handle = await b.rect(".fc-event-resizer-end");
  const boxB = await b.eventBox();
  check("拉伸目标可用", !!boxB && boxB.h > 0, "handle=" + JSON.stringify(handle) + " box=" + JSON.stringify(boxB));
  const grabX = boxB.x + boxB.w / 2;
  const grabY = boxB.y + boxB.h - 2;
  await b.drag({ x: grabX, y: grabY }, { x: grabX, y: grabY + perHour * 1.5 });
  await b.waitFor("window.__s10.patches.length > 0", "resize patch");
  const resizePatch = await b.evaluate("window.__s10.patches[0]");
  check("AC-2 拉伸后结束时间变为 11:30", resizePatch.end_time === "11:30", JSON.stringify(resizePatch));
  check("AC-2 拉伸不改开始时间", resizePatch.start_time === "09:00", JSON.stringify(resizePatch));

  // 失败回退：让 PATCH 失败再移动，事件应回到原位
  await b.evaluate("window.__s10.failPatch = true; window.__s10.patches.length = 0");
  const beforeFail = await b.eventBox();
  const y09b = await b.slotY("09:00");
  const y10b = await b.slotY("10:00");
  await b.drag({ x: beforeFail.x + beforeFail.w / 2, y: beforeFail.y + beforeFail.h / 2 }, { x: beforeFail.x + beforeFail.w / 2, y: beforeFail.y + beforeFail.h / 2 + (y10b - y09b) });
  await b.waitFor("window.__s10.patches.length > 0", "failing patch");
  await new Promise((r) => setTimeout(r, 700));
  const afterFail = await b.eventBox();
  check("AC-3 保存失败恢复原位置", Math.abs(afterFail.y - beforeFail.y) < 3, "before=" + beforeFail.y + " after=" + afterFail.y);
  check("AC-3 失败有错误播报", await b.evaluate("document.querySelector('.calendar-status-announcer')?.getAttribute('role') === 'alert'"));
  check("AC-3 数据库原值未被改动", await b.evaluate("window.__s10.task.end_time === '11:30'"));

  // 月视图不写入
  await b.evaluate("window.__s10.failPatch = false; window.__s10.patches.length = 0");
  await b.evaluate("document.querySelector('[aria-label=\"月视图\"]').click()");
  await new Promise((r) => setTimeout(r, 700));
  check("AC-4 月视图禁用拖拽写入", await b.evaluate("document.querySelectorAll('.fc-event').length > 0 && window.__s10.patches.length === 0"));
  await send("Target.disposeBrowserContext", { browserContextId: b.context });

  check("无未捕获浏览器异常", exceptions.length === 0, exceptions.join("; "));
  console.log("\n" + checks + "/" + checks + " 项通过");
} finally {
  ws.close();
}
