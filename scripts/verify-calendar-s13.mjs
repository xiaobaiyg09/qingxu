#!/usr/bin/env node
// feat-002 S-13 项目日历验证。Node 22+，Chrome 需开 --remote-debugging-port。
// 用法：node scripts/verify-calendar-s13.mjs [cdpPort] [origin]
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
  const projectA = { id: 9, name: "项目九", color: "#4772fa", group_name: null, status: "active", goal: null, notes: null, due_date: null, next_action_task_id: null, next_action_text: null, pinned: 0, created_at: "", updated_at: "" };
  const projectB = { ...projectA, id: 10, name: "项目十", color: "#e5533d" };
  const mk = (id, title, projectId, start, end) => ({ id, title, project_id: projectId, status: "todo", priority: "none", due_date: today, schedule_type: "timed", start_date: today, start_time: start, end_date: today, end_time: end, notes: null, parent_id: null, sort_order: null, completed_at: null, created_at: today, updated_at: today, overdue: false, tags: [] });
  const state = {
    tasks: [mk(61, "项目九任务", 9, "09:00", "10:00"), mk(62, "项目十任务", 10, "11:00", "12:00")],
    posts: [], patches: [], failRange: false,
  };
  window.__s13 = state;
  const native = window.fetch.bind(window);
  window.fetch = (input, options = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    const method = (options.method || "GET").toUpperCase();
    if (!url.pathname.startsWith("/api/")) return native(input, options);
    const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
    if (method === "GET" && url.pathname === "/api/projects") return json([projectA, projectB]);
    if (method === "GET" && url.pathname === "/api/projects/9") return json(projectA);
    if (method === "GET" && url.pathname === "/api/projects/9/progress") return json({ percent: 0 });
    if (method === "GET" && url.pathname === "/api/projects/9/stuck") return json({ stuck: false });
    if (method === "GET" && url.pathname === "/api/projects/9/stakeholders") return json([]);
    if (method === "GET" && url.pathname === "/api/projects/9/progress-logs") return json([]);
    if (method === "GET" && url.pathname === "/api/tags") return json([]);
    if (method === "GET" && /^\/api\/tasks\/\d+\/progress$/.test(url.pathname)) return json({ done: 0, total: 0 });
    if (method === "GET" && url.pathname === "/api/tasks") {
      if (url.searchParams.has("parent_id")) return json([]);
      if (url.searchParams.has("range_start")) {
        if (state.failRange) return json({ error: "injected" }, 500);
        const pid = Number(url.searchParams.get("project_id"));
        return json(state.tasks.filter((t) => t.project_id === pid));
      }
      const pid = url.searchParams.get("project_id");
      return json(pid ? state.tasks.filter((t) => String(t.project_id) === pid) : state.tasks);
    }
    if (method === "PATCH" && /^\/api\/tasks\/\d+$/.test(url.pathname)) {
      const taskId = Number(url.pathname.split("/").pop());
      const patch = JSON.parse(options.body);
      state.patches.push({ taskId, patch });
      const task = state.tasks.find((t) => t.id === taskId);
      if (task) Object.assign(task, patch);
      return json(task);
    }
    if (method === "POST" && url.pathname === "/api/tasks") {
      const body = JSON.parse(options.body);
      state.posts.push(body);
      const task = { id: 90 + state.posts.length, status: "todo", priority: "none", notes: null, parent_id: null, sort_order: null, completed_at: null, created_at: today, updated_at: today, overdue: false, tags: [], ...body };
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

async function openProject() {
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
  await cdp("Runtime.enable");
  await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1600, height: 1200, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: "(" + fixture.toString() + ")()" });
  await cdp("Page.navigate", { url: origin + "/project/9" });
  await waitFor("!!document.querySelector(\".filter-tab\")", "project loaded");
  return { cdp, evaluate, waitFor, rect, context };
}

try {
  // AC-1：项目日历只显示本项目任务
  const a = await openProject();
  await a.evaluate("Array.from(document.querySelectorAll(\".filter-tab\")).find(b => b.textContent.trim() === \"日历\").click()");
  await a.waitFor("!!document.querySelector(\".calendar-shell\")", "project calendar");
  await new Promise((r) => setTimeout(r, 800));
  check("AC-1 项目日历渲染统一画布", await a.evaluate("!!document.querySelector(\".project-calendar .calendar-shell\")"));
  check("AC-1 不显示全局项目筛选", await a.evaluate("!document.querySelector(\".calendar-filters\")"));
  const titles = await a.evaluate("Array.from(document.querySelectorAll(\".fc-event\")).map(n => n.textContent)");
  check("AC-1 只显示当前项目任务", titles.length === 1 && titles[0].includes("项目九任务"), JSON.stringify(titles));
  check("AC-1 项目头部保留", await a.evaluate("!!document.querySelector(\".project-meta\") && document.querySelector(\".page-title\").textContent.includes(\"项目九\")"));
  // 切日/周/月三视图
  for (const label of ["日视图", "月视图", "周视图"]) {
    await a.evaluate("document.querySelector('[aria-label=\"" + label + "\"]').click()");
    await new Promise((r) => setTimeout(r, 400));
  }
  check("AC-1 三视图可切换", await a.evaluate("document.querySelector('[aria-label=\"周视图\"]').getAttribute('aria-pressed') === 'true'"));
  await send("Target.disposeBrowserContext", { browserContextId: a.context });

  // AC-2：点击任务打开统一右侧详情，不出现第二套行内详情
  const b = await openProject();
  await b.evaluate("Array.from(document.querySelectorAll(\".filter-tab\")).find(x => x.textContent.trim() === \"日历\").click()");
  await b.waitFor("!!document.querySelector(\".fc-event\")", "events");
  await new Promise((r) => setTimeout(r, 600));
  await b.evaluate("document.querySelector(\".fc-event\").click()");
  await b.waitFor("!!document.querySelector(\".inline-detail\")", "detail open");
  check("AC-2 打开统一右侧详情", await b.evaluate("document.querySelectorAll(\".inline-detail\").length === 1 && !!document.querySelector(\".inline-detail.docked\")"));
  await send("Target.disposeBrowserContext", { browserContextId: b.context });

  // AC-3：在详情里把任务改到其他项目，应从本项目日历移出，日期与视图不变。
  const e = await openProject();
  await e.evaluate("Array.from(document.querySelectorAll(\".filter-tab\")).find(x => x.textContent.trim() === \"日历\").click()");
  await e.waitFor("!!document.querySelector(\".fc-event\")", "events for move");
  await new Promise((r) => setTimeout(r, 600));
  const viewBefore = await e.evaluate("document.querySelector('[aria-label=\"周视图\"]').getAttribute('aria-pressed')");
  const rangeBefore = await e.evaluate("document.querySelector(\".calendar-toolbar strong\").textContent");
  await e.evaluate("document.querySelector(\".fc-event\").click()");
  await e.waitFor("!!document.querySelector(\".inline-detail\")", "detail for move");
  await e.evaluate("(() => { const s = document.querySelector(\".td-chip-list select\"); const other = Array.from(s.options).find(o => o.value === \"10\"); s.value = other.value; s.dispatchEvent(new Event(\"change\", { bubbles: true })); })()");
  await e.waitFor("!Array.from(document.querySelectorAll(\".fc-event\")).some(n => n.textContent.includes(\"项目九任务\"))", "task left project calendar");
  check("AC-3 改到其他项目后从本项目日历移出", await e.evaluate("window.__s13.tasks.find(t => t.id === 61).project_id === 10"));
  check("AC-3 视图与日期不变", await e.evaluate("document.querySelector('[aria-label=\"周视图\"]').getAttribute('aria-pressed')") === viewBefore && await e.evaluate("document.querySelector(\".calendar-toolbar strong\").textContent") === rangeBefore);
  await send("Target.disposeBrowserContext", { browserContextId: e.context });

  // AC-5：项目日历快速创建锁定当前项目
  const c = await openProject();
  await c.evaluate("Array.from(document.querySelectorAll(\".filter-tab\")).find(x => x.textContent.trim() === \"日历\").click()");
  await c.waitFor("!!document.querySelector(\".calendar-shell\")", "calendar");
  await new Promise((r) => setTimeout(r, 700));
  const cell = await c.evaluate("(() => { const col = document.querySelector(\".fc-timegrid-col.fc-day-today\"); const lane = Array.from(document.querySelectorAll(\".fc-timegrid-slot-lane\")).find(n => n.getAttribute(\"data-time\") === \"15:00:00\"); if (!col || !lane) return null; const cr = col.getBoundingClientRect(); const lr = lane.getBoundingClientRect(); return { x: cr.x + cr.width / 2, y: lr.y + lr.height / 2 }; })()");
  check("项目日历时间格可定位", !!cell, JSON.stringify(cell));
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
    await c.cdp("Input.dispatchMouseEvent", { type, x: cell.x, y: cell.y, button: "left", clickCount: 1 });
  }
  await c.waitFor("!!document.querySelector(\".calendar-quick-create\")", "quick create");
  check("AC-5 锁定项目只读显示", await c.evaluate("!!document.querySelector(\".calendar-quick-locked\") && !document.querySelector(\".calendar-quick-create select\")"));
  await c.evaluate("(() => { const el = document.querySelector(\".calendar-quick-create input\"); const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, \"value\").set; setter.call(el, \"项目内新建\"); el.dispatchEvent(new Event(\"input\", { bubbles: true })); })()");
  await new Promise((r) => setTimeout(r, 100));
  await c.evaluate("Array.from(document.querySelectorAll(\".calendar-quick-actions button\")).find(x => x.textContent.trim() === \"创建\").click()");
  await c.waitFor("window.__s13.posts.length > 0", "project create post");
  const post = await c.evaluate("window.__s13.posts[0]");
  check("AC-5 创建请求固定当前项目", post.project_id === 9 && post.title === "项目内新建", JSON.stringify(post));
  await c.waitFor("document.querySelectorAll(\".fc-event\").length >= 1", "task appears");
  check("AC-5 成功后任务留在项目日历", await c.evaluate("Array.from(document.querySelectorAll(\".fc-event\")).some(n => n.textContent.includes(\"项目内新建\"))"));
  await send("Target.disposeBrowserContext", { browserContextId: c.context });

  // AC-4：加载失败显示带重试错误态
  const d = await openProject();
  await d.evaluate("window.__s13.failRange = true");
  await d.evaluate("Array.from(document.querySelectorAll(\".filter-tab\")).find(x => x.textContent.trim() === \"日历\").click()");
  await d.waitFor("!!document.querySelector(\".calendar-error\")", "project calendar error");
  check("AC-4 项目日历错误态", await d.evaluate("document.querySelector(\".calendar-error\").textContent.includes(\"日历加载失败\") && !!document.querySelector(\".calendar-error button\")"));
  await d.evaluate("window.__s13.failRange = false");
  await d.evaluate("document.querySelector(\".calendar-error button\").click()");
  await d.waitFor("!!document.querySelector(\".calendar-shell\") && !document.querySelector(\".calendar-error\")", "retry");
  check("AC-4 重试后恢复", true);
  // 列表视图能力仍在
  await d.evaluate("Array.from(document.querySelectorAll(\".filter-tab\")).find(x => x.textContent.trim() === \"列表\").click()");
  await new Promise((r) => setTimeout(r, 500));
  check("AC-4 列表视图仍可用", await d.evaluate("!!document.querySelector(\".task-list\")"));
  await send("Target.disposeBrowserContext", { browserContextId: d.context });

  check("无未捕获浏览器异常", exceptions.length === 0, exceptions.join("; "));
  console.log("\n" + checks + "/" + checks + " 项通过");
} finally {
  ws.close();
}
