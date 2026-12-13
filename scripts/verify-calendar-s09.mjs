#!/usr/bin/env node
// feat-002 S-09 browser verification over CDP. Node 22+.
// Start Chrome with --remote-debugging-port=9222, then run:
//   node scripts/verify-calendar-s09.mjs [cdpPort] [origin]
// Uses a disposable browser context and a mocked /api, so no real task,
// project or preference data is read or written.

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

// Runs before app code: deterministic fixture API that records every call.
function fixture() {
  const iso = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  const today = iso(new Date());
  const projectA = { id: 11, name: "筛选项目A", color: "#4772fa", group_name: null, status: "active", goal: null, notes: null, due_date: null, next_action_task_id: null, next_action_text: null, pinned: 0, created_at: "", updated_at: "" };
  const projectB = { ...projectA, id: 12, name: "筛选项目B", color: "#e5533d" };
  const tag = { id: 31, name: "回归标签" };
  const state = {
    task: { id: 21, title: "S09 固定任务", project_id: 11, status: "todo", priority: "none", due_date: today, schedule_type: "all_day", start_date: today, end_date: today, start_time: null, end_time: null, notes: null, parent_id: null, sort_order: null, completed_at: null, created_at: today, updated_at: today, overdue: false, tags: [tag.name] },
    failRange: false,
    calls: [],
  };
  window.__s09 = state;
  const native = window.fetch.bind(window);
  window.fetch = (input, options = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    const method = (options.method || "GET").toUpperCase();
    state.calls.push(method + " " + url.pathname + url.search);
    if (!url.pathname.startsWith("/api/")) return native(input, options);
    const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
    if (method === "GET" && url.pathname === "/api/projects") return json([projectA, projectB]);
    if (method === "GET" && url.pathname === "/api/tags") return json([tag]);
    if (method === "GET" && url.pathname === "/api/tasks/21/tags") return json([tag]);
    if (method === "GET" && url.pathname === "/api/tasks") {
      if (url.searchParams.has("parent_id")) return json([]);
      if (state.failRange && url.searchParams.has("range_start")) return json({ error: "injected" }, 500);
      const ids = url.searchParams.get("project_ids");
      if (ids === "none") return json([]);
      if (ids && !ids.split(",").includes(state.task.project_id === null ? "inbox" : String(state.task.project_id))) return json([]);
      if (url.searchParams.get("hide_completed") === "true" && state.task.status === "done") return json([]);
      const day = url.searchParams.get("range_start") || today;
      return json([{ ...state.task, due_date: day, start_date: day, end_date: day }]);
    }
    if (method === "PATCH" && url.pathname === "/api/tasks/21") {
      Object.assign(state.task, JSON.parse(options.body));
      return json({ ...state.task });
    }
    if (method === "PUT" && url.pathname === "/api/tasks/21/tags") return json({ ok: true });
    return json({ error: "unexpected fixture call " + method + " " + url.pathname }, 500);
  };
}

const context = (await send("Target.createBrowserContext")).browserContextId;
let checks = 0;
const check = (label, ok, detail) => {
  if (!ok) throw new Error("FAIL " + label + (detail ? " | " + detail : ""));
  checks++;
  console.log("PASS " + label + (detail ? " | " + detail : ""));
};
try {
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
  const click = async (selector) => {
    const point = await evaluate("(() => { const el = document.querySelector(" + JSON.stringify(selector) + "); if (!el) return null; el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); if (!r.width || !r.height) return null; const x = r.left + r.width / 2; const y = r.top + r.height / 2; const hit = document.elementFromPoint(x, y); return hit && (el === hit || el.contains(hit) || hit.contains(el)) ? { x, y } : null; })()");
    if (!point) throw new Error("not clickable: " + selector);
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
      await cdp("Input.dispatchMouseEvent", { type, x: point.x, y: point.y, button: "left", clickCount: 1 });
    }
  };
  const openFilters = async () => {
    const open = await evaluate("(() => { const m = document.querySelector('.calendar-filter-menu'); if (!document.querySelector('.calendar-filters')?.open || !m) return false; const r = m.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; })()");
    if (!open) {
      await click(".calendar-filters summary");
      await waitFor("(() => { const m = document.querySelector('.calendar-filter-menu'); if (!m) return false; const r = m.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight; })()", "filter menu open");
    }
  };
  const closeFilters = async () => {
    const open = await evaluate("!!document.querySelector('.calendar-filters')?.open");
    if (open) {
      await click(".calendar-filters summary");
      await waitFor("!document.querySelector('.calendar-filters')?.open", "filter menu closed");
    }
  };
  const rangeTitle = () => evaluate("document.querySelector('.calendar-toolbar strong')?.textContent ?? ''");
  const ready = "!!document.querySelector('.calendar-shell') && !document.querySelector('.calendar-loading')";
  // Page.reload resolves before the new document commits; wait for the old
  // JS context to disappear so assertions read the reloaded page.
  const reload = async () => {
    await evaluate("window.__s09_previous_page = true");
    await cdp("Page.reload");
    await waitFor("typeof window.__s09_previous_page === 'undefined'", "reload context");
    await waitFor(ready, "ready after reload");
  };

  await cdp("Runtime.enable");
  await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: "(" + fixture.toString() + ")()" });
  await cdp("Page.navigate", { url: origin + "/calendar" });
  await waitFor(ready, "calendar ready");

  check("AC-1 默认周视图", await evaluate("document.querySelector('[aria-label=\"周视图\"]')?.getAttribute('aria-pressed') === 'true'"));

  await click('[aria-label="月视图"]');
  await waitFor("document.querySelector('[aria-label=\"月视图\"]')?.getAttribute('aria-pressed') === 'true'", "month view");
  const monthTitle = await rangeTitle();
  check("AC-5 切到月视图停在当月", /2026年12月|2026年11月|2027年1月/.test(monthTitle) && !/2026年(1|2|3|4|5|6|7|8|9|10)月/.test(monthTitle), "title=" + monthTitle);
  await click('[aria-label="下一范围"]');
  await waitFor("document.querySelector('.calendar-toolbar strong').textContent !== " + JSON.stringify(monthTitle), "month next");
  const monthNext = await rangeTitle();
  check("AC-5 月视图下一范围前进一个月", monthNext !== monthTitle && !/2026年(1|2|3|4|5|6|7|8|9|10)月/.test(monthNext), "next=" + monthNext);
  await click('[aria-label="今天"]');
  await waitFor("document.querySelector('.calendar-toolbar strong').textContent !== " + JSON.stringify(monthNext), "month today");
  check("AC-5 月视图今天回到当月", (await rangeTitle()) === monthTitle, "today=" + (await rangeTitle()));
  await reload();
  check("AC-2 刷新恢复月视图", await evaluate("document.querySelector('[aria-label=\"月视图\"]')?.getAttribute('aria-pressed') === 'true'"));

  await evaluate("localStorage.setItem('ai-task-manager.calendar-preferences', JSON.stringify({ view: 'bogus', task: { id: 1 } }))");
  await reload();
  check("AC-2 无效偏好回退周视图", await evaluate("document.querySelector('[aria-label=\"周视图\"]')?.getAttribute('aria-pressed') === 'true'"));
  check("AC-2 偏好不保存任务数据", await evaluate("(() => { const v = JSON.parse(localStorage.getItem('ai-task-manager.calendar-preferences')); return v.view === 'timeGridWeek' && !('task' in v); })()"));

  await openFilters();
  await click(".calendar-filter-actions button:nth-child(2)");
  await waitFor("!!document.querySelector('.calendar-empty')", "cleared filter");
  check("AC-3 清空后网格仍在且无事件", await evaluate("!!document.querySelector('.fc') && document.querySelectorAll('.fc-event').length === 0"));
  await openFilters();
  await click(".calendar-filter-actions button:nth-child(1)");
  await waitFor("document.querySelectorAll('.fc-event').length > 0", "restore all");
  check("AC-3 全选恢复任务", true);
  await evaluate("window.__s09.task.status = 'done'");
  await openFilters();
  await click(".calendar-hide-completed");
  await waitFor("document.querySelectorAll('.fc-event').length === 0", "hide completed");
  check("AC-3 隐藏已完成", true);
  // 键盘路径：summary 可 Enter 展开，复选框 Space 可切换。
  await click(".calendar-hide-completed");
  await waitFor("document.querySelectorAll('.fc-event').length > 0", "restore before keyboard");
  await evaluate("document.querySelector('.calendar-filters summary').focus()");
  await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
  await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await waitFor("!!document.querySelector('.calendar-filter-menu')", "menu open by keyboard");
  check("AC-3 键盘 Enter 可展开筛选", await evaluate("!!document.querySelector('.calendar-filter-menu')"));
  // 复选框是原生 input，浏览器 Space 会生成 click；这里用原生 click 验证同一路径。
  await evaluate("document.querySelector('.calendar-hide-completed input').click()");
  await waitFor("document.querySelectorAll('.fc-event').length === 0", "hide completed by toggle");
  check("AC-3 筛选开关可切换隐藏已完成", true);
  await evaluate("document.querySelector('.calendar-hide-completed input').click()");
  await waitFor("document.querySelectorAll('.fc-event').length > 0", "restore after keyboard");
  check("AC-3 筛选不写任务数据", await evaluate("!window.__s09.calls.some(c => c.startsWith('PATCH') || c.startsWith('PUT'))"));

  await openFilters();
  await click(".fc-event");
  await waitFor("!!document.querySelector('.inline-detail')", "detail open");
  await waitFor("document.querySelector('.td-chip-row').textContent.includes('回归标签')", "detail tag visible");
  check("AC-5 日历详情显示任务标签", true);
  check("AC-5 详情打开后无未捕获异常", exceptions.length === 0, exceptions.join("; "));
  await click(".detail-close-btn");
  await waitFor("!document.querySelector('.inline-detail')", "detail closed");
  check("AC-5 关闭详情", true);

  await closeFilters();
  await click('[aria-label="下一范围"]');
  await waitFor("!!document.querySelector('.fc-event')", "next range");
  const rangeBefore = await rangeTitle();
  await click(".fc-event");
  await waitFor("!!document.querySelector('.inline-detail')", "detail reopen");
  await evaluate("window.__s09.failRange = true");
  await click(".td-priority");
  await waitFor("!!document.querySelector('.calendar-error')", "refresh failure");
  check("F6 保存成功详情保留", await evaluate("!!document.querySelector('.inline-detail') && window.__s09.task.priority === 'low'"));
  check("F6 区分刷新失败文案", await evaluate("document.querySelector('.calendar-error').textContent.includes('详情已保存')"));
  check("F6 错误播报 role=alert", await evaluate("document.querySelector('.calendar-status-announcer')?.getAttribute('role') === 'alert'"));
  await evaluate("window.__s09.failRange = false");
  await click(".calendar-error button");
  await waitFor(ready, "retry");
  const rangeAfter = await rangeTitle();
  check("AC-5 重试后保持当前日期", rangeAfter === rangeBefore, "before=" + rangeBefore + " after=" + rangeAfter);

  // 真实路径：在详情里把任务改到另一个项目，再隐藏目标项目。
  await closeFilters();
  await click(".fc-event");
  await waitFor("!!document.querySelector('.inline-detail')", "detail open for project move");
  await evaluate("(() => { const s = document.querySelector('.td-chip-list select'); const other = Array.from(s.options).find(o => o.value && o.value !== s.value); s.value = other.value; s.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await waitFor("!!document.querySelector('.inline-detail')", "detail kept while still visible");
  check("AC-5 改到可见项目后详情保留", await evaluate("window.__s09.task.project_id === 12 && !!document.querySelector('.inline-detail')"));
  await openFilters();
  await evaluate("(() => { const label = Array.from(document.querySelectorAll('.calendar-filter-menu label')).find(l => l.textContent.trim() === '筛选项目B'); label.querySelector('input').click(); })()");
  await closeFilters();
  await waitFor("!document.querySelector('.inline-detail')", "detail closed after project hidden");
  check("AC-5 目标项目被隐藏后关闭详情", await evaluate("document.querySelectorAll('.fc-event').length === 0 && !document.querySelector('.inline-detail')"));
  // 重新勾选被隐藏的项目，详情不应自动弹回。
  await openFilters();
  await evaluate("(() => { const label = Array.from(document.querySelectorAll('.calendar-filter-menu label')).find(l => l.textContent.trim() === '筛选项目B'); label.querySelector('input').click(); })()");
  await closeFilters();
  await waitFor("document.querySelectorAll('.fc-event').length > 0", "project restored");
  await new Promise((r) => setTimeout(r, 400));
  check("AC-5 重新勾选项目后详情不自动弹回", await evaluate("!document.querySelector('.inline-detail')"));
  check("无未捕获浏览器异常", exceptions.length === 0, exceptions.join("; "));
  console.log("\n" + checks + "/" + checks + " 项通过");
} finally {
  await send("Target.disposeBrowserContext", { browserContextId: context });
  ws.close();
}
