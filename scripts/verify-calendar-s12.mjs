#!/usr/bin/env node
// feat-002 S-12 空白时间轴快速创建验证。Node 22+，Chrome 需开 --remote-debugging-port。
// 用法：node scripts/verify-calendar-s12.mjs [cdpPort] [origin]
// 独立浏览器上下文 + 模拟 /api，不读写真实任务数据。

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

function fixture() {
  const iso = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  const today = iso(new Date());
  const project = { id: 11, name: "S12 项目", color: "#4772fa", group_name: null, status: "active", goal: null, notes: null, due_date: null, next_action_task_id: null, next_action_text: null, pinned: 0, created_at: "", updated_at: "" };
  const state = { tasks: [], failCreate: false, posts: [] };
  window.__s12 = state;
  const native = window.fetch.bind(window);
  let id = 100;
  window.fetch = (input, options = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    const method = (options.method || "GET").toUpperCase();
    if (!url.pathname.startsWith("/api/")) return native(input, options);
    const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
    if (method === "GET" && url.pathname === "/api/projects") return json([project]);
    if (method === "GET" && url.pathname === "/api/tags") return json([]);
    if (method === "GET" && url.pathname === "/api/tasks") {
      if (url.searchParams.has("parent_id")) return json([]);
      return json(state.tasks);
    }
    if (method === "POST" && url.pathname === "/api/tasks") {
      const body = JSON.parse(options.body);
      state.posts.push(body);
      if (state.failCreate) return json({ error: "injected" }, 500);
      const task = { id: ++id, title: body.title, project_id: body.project_id ?? null, status: "todo", priority: "none", notes: null, parent_id: null, sort_order: null, completed_at: null, created_at: today, updated_at: today, overdue: false, tags: [], ...body };
      state.tasks.push(task);
      return json(task);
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

async function openCalendar() {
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
  // lane 行横跨所有日期列，需要按今天的列位置取 x。
  const todayCell = (time) => evaluate("(() => { const col = document.querySelector('.fc-timegrid-col.fc-day-today'); const lane = Array.from(document.querySelectorAll('.fc-timegrid-slot-lane')).find(n => n.getAttribute('data-time') === " + JSON.stringify(time) + "); if (!col || !lane) return null; const cr = col.getBoundingClientRect(); const lr = lane.getBoundingClientRect(); return { x: cr.x + cr.width / 2, y: lr.y, h: lr.height }; })()");
  const slotCenter = async (time) => { const c = await todayCell(time); return c && { x: c.x, y: c.y + c.h / 2 }; };
  // 选区终点要落在目标格内部靠上位置，避免吸附到下一格。
  // 取行内靠上 20% 的位置，保证起点吸附到该行开始时间。
  const slotTop = async (time) => { const c = await todayCell(time); return c && { x: c.x, y: c.y + 2 }; };
  const mouse = async (type, point, extra = {}) => cdp("Input.dispatchMouseEvent", { type, x: point.x, y: point.y, button: "left", clickCount: 1, ...extra });
  const dragSelect = async (from, to) => {
    await mouse("mouseMoved", from);
    await mouse("mousePressed", from);
    await new Promise((r) => setTimeout(r, 60));
    await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: to.x, y: to.y, button: "left", buttons: 1 });
    await new Promise((r) => setTimeout(r, 120));
    await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x: to.x, y: to.y, button: "left", clickCount: 1 });
  };
  await cdp("Runtime.enable");
  await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1600, height: 1200, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: "(" + fixture.toString() + ")()" });
  await cdp("Page.navigate", { url: origin + "/calendar" });
  await waitFor("!!document.querySelector('.fc') && !document.querySelector('.calendar-loading')", "calendar ready");
  const rect = (selector) => evaluate("(() => { const el = document.querySelector(" + JSON.stringify(selector) + "); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()");
  return { cdp, evaluate, waitFor, slotCenter, slotTop, mouse, dragSelect, rect, context };
}

try {
  // AC-1：拖选 14:00-15:30
  const a = await openCalendar();
  const from = await a.slotTop("14:00:00");
  const to = await a.slotCenter("15:30:00");
  // 15:30 行内 20% 处（约 y=498）会被吸附到 16:00，用行顶上方一点更稳。
  const toQuarter = await a.evaluate("(() => { const lane = Array.from(document.querySelectorAll('.fc-timegrid-slot-lane')).find(n => n.getAttribute('data-time') === '15:30:00'); const col = document.querySelector('.fc-timegrid-col.fc-day-today'); const lr = lane.getBoundingClientRect(); const cr = col.getBoundingClientRect(); return { x: cr.x + cr.width / 2, y: lr.y - 6 }; })()");
  check("时间格可定位", !!from && !!to, JSON.stringify({ from, to }));
  await a.dragSelect(from, toQuarter);
  await a.waitFor("!!document.querySelector('.calendar-quick-create')", "quick create open");
  check("AC-1 快速创建打开且标题获焦", await a.evaluate("document.activeElement?.getAttribute('aria-label') === '快速创建任务标题'"));
  const summary = await a.evaluate("document.querySelector('.calendar-quick-summary').textContent");
  check("AC-1 预填 14:00-15:30", summary.includes("14:00–15:30"), summary);
  await a.evaluate("(() => { const el = document.querySelector('.calendar-quick-create input'); const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(el, 'S12 拖选任务'); el.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await new Promise((r) => setTimeout(r, 100));
  await a.evaluate("Array.from(document.querySelectorAll('.calendar-quick-actions button')).find(b => b.textContent.trim() === '创建').click()");
  await a.waitFor("window.__s12.posts.length > 0", "create post");
  const post = await a.evaluate("window.__s12.posts[0]");
  check("AC-1 创建带完整排期的一条任务", post.title === "S12 拖选任务" && post.start_time === "14:00" && post.end_time === "15:30" && post.schedule_type === "timed", JSON.stringify(post));
  check("AC-1 默认收件箱", post.project_id === null, JSON.stringify(post));
  await a.waitFor("document.querySelectorAll('.fc-event').length === 1", "single event");
  check("AC-1 成功后只显示一条实际任务", await a.evaluate("document.querySelectorAll('.fc-event').length === 1"));
  await send("Target.disposeBrowserContext", { browserContextId: a.context });

  // AC-2：单击 30 分钟格 → 一小时
  const b = await openCalendar();
  const cell = await b.slotCenter("10:00:00");
  await b.mouse("mouseMoved", cell);
  await b.mouse("mousePressed", cell);
  await b.mouse("mouseReleased", cell);
  await b.waitFor("!!document.querySelector('.calendar-quick-create')", "click quick create");
  await b.evaluate("(() => { const el = document.querySelector('.calendar-quick-create input'); const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(el, 'S12 单击任务'); el.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await new Promise((r) => setTimeout(r, 100));
  await b.evaluate("Array.from(document.querySelectorAll('.calendar-quick-actions button')).find(b => b.textContent.trim() === '创建').click()");
  await b.waitFor("window.__s12.posts.length > 0", "click create post");
  const clickPost = await b.evaluate("window.__s12.posts[0]");
  check("AC-2 单击创建一小时任务", clickPost.start_time === "10:00" && clickPost.end_time === "11:00", JSON.stringify(clickPost));
  await send("Target.disposeBrowserContext", { browserContextId: b.context });

  // AC-3：空标题不创建、取消不留临时块
  const c = await openCalendar();
  const cfrom = await c.slotCenter("09:00:00");
  const cto = await c.slotCenter("10:00:00");
  await c.dragSelect(cfrom, cto);
  await c.waitFor("!!document.querySelector('.calendar-quick-create')", "cancel scenario open");
  check("AC-3 空标题时创建按钮禁用", await c.evaluate("Array.from(document.querySelectorAll('.calendar-quick-actions button')).find(b => b.textContent.trim() === '创建').disabled"));
  await c.evaluate("Array.from(document.querySelectorAll('.calendar-quick-actions button')).find(b => b.textContent.trim() === '取消').click()");
  await c.waitFor("!document.querySelector('.calendar-quick-create')", "cancel closed");
  check("AC-3 取消不创建任务", await c.evaluate("window.__s12.posts.length === 0 && document.querySelectorAll('.fc-event').length === 0"));
  await send("Target.disposeBrowserContext", { browserContextId: c.context });

  // AC-4：创建失败保留输入
  const d = await openCalendar();
  await d.evaluate("window.__s12.failCreate = true");
  const dfrom = await d.slotCenter("11:00:00");
  const dto = await d.slotCenter("12:00:00");
  await d.dragSelect(dfrom, dto);
  await d.waitFor("!!document.querySelector('.calendar-quick-create')", "fail scenario open");
  await d.evaluate("(() => { const el = document.querySelector('.calendar-quick-create input'); const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(el, 'S12 失败任务'); el.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await new Promise((r) => setTimeout(r, 100));
  await d.evaluate("Array.from(document.querySelectorAll('.calendar-quick-actions button')).find(b => b.textContent.trim() === '创建').click()");
  await d.waitFor("!!document.querySelector('.calendar-quick-error')", "create failure");
  check("AC-4 失败保留输入", await d.evaluate("document.querySelector('.calendar-quick-create input').value === 'S12 失败任务'"));
  check("AC-4 失败不保留临时事件", await d.evaluate("document.querySelectorAll('.fc-event').length === 0"));
  await d.evaluate("window.__s12.failCreate = false");
  await d.evaluate("Array.from(document.querySelectorAll('.calendar-quick-actions button')).find(b => b.textContent.trim() === '创建').click()");
  await d.waitFor("document.querySelectorAll('.fc-event').length === 1", "retry success");
  check("AC-4 重试成功只显示一条", await d.evaluate("document.querySelectorAll('.fc-event').length === 1 && window.__s12.tasks.length === 1"));
  await send("Target.disposeBrowserContext", { browserContextId: d.context });

  // AC-2 日界：23:00 单击应创建 23:00→次日00:00，而不是非法的 24:00。
  const e = await openCalendar();
  await e.evaluate("Array.from(document.querySelectorAll('.calendar-toolbar-actions button')).find(b => b.getAttribute('aria-label') === '展开完整时段')?.click()");
  await new Promise((r) => setTimeout(r, 400));
  const lateCell = await e.slotCenter("23:00:00");
  check("23:00 时间格可定位", !!lateCell, JSON.stringify(lateCell));
  await e.mouse("mouseMoved", lateCell);
  await e.mouse("mousePressed", lateCell);
  await e.mouse("mouseReleased", lateCell);
  await e.waitFor("!!document.querySelector('.calendar-quick-create')", "23:00 quick create");
  const lateSummary = await e.evaluate("document.querySelector('.calendar-quick-summary').textContent");
  check("AC-2 23:00 摘要不是 24:00", !lateSummary.includes("24:00"), lateSummary);
  await e.evaluate("(() => { const el = document.querySelector('.calendar-quick-create input'); const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(el, 'S12 午夜任务'); el.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await new Promise((r) => setTimeout(r, 100));
  await e.evaluate("Array.from(document.querySelectorAll('.calendar-quick-actions button')).find(b => b.textContent.trim() === '创建').click()");
  await e.waitFor("window.__s12.posts.length > 0", "midnight create post");
  const midnightPost = await e.evaluate("window.__s12.posts[0]");
  check("AC-2 23:00 创建跨日一小时", midnightPost.start_time === "23:00" && midnightPost.end_time === "00:00" && midnightPost.end_date !== midnightPost.start_date, JSON.stringify(midnightPost));
  await send("Target.disposeBrowserContext", { browserContextId: e.context });

  // AC-1 跨午夜拖选：今天 22:00 → 次日 02:00，应保留 4 小时。
  const f = await openCalendar();
  await f.evaluate("Array.from(document.querySelectorAll('.calendar-toolbar-actions button')).find(b => b.getAttribute('aria-label') === '展开完整时段')?.click()");
  await new Promise((r) => setTimeout(r, 400));
  const crossFrom = await f.slotTop("22:00:00");
  const crossTo = await f.evaluate("(() => { const cols = Array.from(document.querySelectorAll('.fc-timegrid-col')); const today = cols.findIndex(c => c.classList.contains('fc-day-today')); const target = cols[today + 1]; const lane = Array.from(document.querySelectorAll('.fc-timegrid-slot-lane')).find(n => n.getAttribute('data-time') === '02:00:00'); if (!target || !lane) return null; const cr = target.getBoundingClientRect(); const lr = lane.getBoundingClientRect(); return { x: cr.x + cr.width / 2, y: lr.y + 3 }; })()");
  check("次日 02:00 可定位", !!crossTo, JSON.stringify(crossTo));
  await f.dragSelect(crossFrom, crossTo);
  await f.waitFor("!!document.querySelector('.calendar-quick-create')", "cross-midnight select");
  const crossSummary = await f.evaluate("document.querySelector('.calendar-quick-summary').textContent");
  check("AC-1 跨午夜选区保留真实时长", crossSummary.includes("22:00") && crossSummary.includes("明天") && !crossSummary.includes("23:00–"), crossSummary);
  await send("Target.disposeBrowserContext", { browserContextId: f.context });

  // 月视图点击日期应切到该日的日视图。
  const h = await openCalendar();
  await h.evaluate("document.querySelector('[aria-label=\"月视图\"]').click()");
  await new Promise((r) => setTimeout(r, 600));
  const dayCell = await h.rect(".fc-daygrid-day-frame");
  await h.mouse("mouseMoved", { x: dayCell.x + dayCell.w / 2, y: dayCell.y + dayCell.h / 2 });
  await h.mouse("mousePressed", { x: dayCell.x + dayCell.w / 2, y: dayCell.y + dayCell.h / 2 });
  await h.mouse("mouseReleased", { x: dayCell.x + dayCell.w / 2, y: dayCell.y + dayCell.h / 2 });
  await h.waitFor("!!document.querySelector('.fc-timegrid')", "month click switches to day view");
  check("月视图点击日期切到日视图", await h.evaluate("document.querySelector('[aria-label=\"日视图\"]').getAttribute('aria-pressed') === 'true'"));
  await send("Target.disposeBrowserContext", { browserContextId: h.context });

  // 全天区点击不应触发快速创建。
  const g = await openCalendar();
  const allDayCell = await g.rect(".fc-daygrid-day-frame");
  await g.mouse("mouseMoved", { x: allDayCell.x + allDayCell.w / 2, y: allDayCell.y + allDayCell.h / 2 });
  await g.mouse("mousePressed", { x: allDayCell.x + allDayCell.w / 2, y: allDayCell.y + allDayCell.h / 2 });
  await g.mouse("mouseReleased", { x: allDayCell.x + allDayCell.w / 2, y: allDayCell.y + allDayCell.h / 2 });
  await new Promise((r) => setTimeout(r, 500));
  check("全天区点击不触发快速创建", await g.evaluate("!document.querySelector('.calendar-quick-create')"));
  await send("Target.disposeBrowserContext", { browserContextId: g.context });

  check("无未捕获浏览器异常", exceptions.length === 0, exceptions.join("; "));
  console.log("\n" + checks + "/" + checks + " 项通过");
} finally {
  ws.close();
}
