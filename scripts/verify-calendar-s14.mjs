// S-14 收敛：视觉几何、对比度、图标命名、键盘可达性实测
const base = "http://127.0.0.1:9222";
const origin = process.argv[2] ?? "http://localhost:5173";
const version = await (await fetch(base + "/json/version")).json();
const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener("message", ({ data }) => { const m = JSON.parse(data); const e = pending.get(m.id); if (!e) return; pending.delete(m.id); m.error ? e.reject(new Error(JSON.stringify(m.error))) : e.resolve(m.result); });
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
function fixture() {
  const iso = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  const today = iso(new Date());
  const project = { id: 9, name: "项目九", color: "#4772fa", group_name: null, status: "active", goal: null, notes: null, due_date: null, next_action_task_id: null, next_action_text: null, pinned: 1, created_at: "", updated_at: "" };
  const mk = (i, start, end) => ({ id: 70 + i, title: "重叠任务" + i, project_id: 9, status: "todo", priority: "none", due_date: today, schedule_type: "timed", start_date: today, start_time: start, end_date: today, end_time: end, notes: null, parent_id: null, sort_order: null, completed_at: null, created_at: today, updated_at: today, overdue: false, tags: [] });
  const state = { tasks: [mk(1, "09:00", "11:00"), mk(2, "10:00", "12:00"), mk(3, "14:00", "15:00")] };
  window.__s14 = state;
  const native = window.fetch.bind(window);
  window.fetch = (input, options = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    const method = (options.method || "GET").toUpperCase();
    if (!url.pathname.startsWith("/api/")) return native(input, options);
    const json = (b, s = 200) => Promise.resolve(new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } }));
    if (method === "GET" && url.pathname === "/api/projects") return json([project]);
    if (method === "GET" && url.pathname === "/api/tags") return json([]);
    if (method === "GET" && /\/tags$/.test(url.pathname)) return json([]);
    if (method === "GET" && url.pathname === "/api/tasks") { if (url.searchParams.has("parent_id")) return json([]); return json(state.tasks); }
    return json({ error: "unexpected" }, 500);
  };
}
const ctx = (await send("Target.createBrowserContext")).browserContextId;
const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId: ctx });
const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
const cdp = (m, p) => send(m, p, sessionId);
const ev = async (e) => { const r = await cdp("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
const wait = async (e, label) => { const end = Date.now() + 10000; while (Date.now() < end) { if (await ev(e)) return; await new Promise(r => setTimeout(r, 50)); } throw new Error("timeout " + label); };
await cdp("Runtime.enable");
await cdp("Page.enable");
await cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: "(" + fixture.toString() + ")()" });
await cdp("Page.navigate", { url: origin + "/calendar" });
await wait("!!document.querySelector(\".fc-event\")", "events");
const report = {};
for (const label of ["日视图", "周视图", "月视图"]) {
  await ev("document.querySelector('[aria-label=\"" + label + "\"]').click()");
  await new Promise(r => setTimeout(r, 500));
  report[label] = await ev("(() => { const evs = Array.from(document.querySelectorAll('.fc-event')).map(n => { const r = n.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }); const overlap = []; for (let i = 0; i < evs.length; i++) for (let j = i + 1; j < evs.length; j++) { const a = evs[i], b = evs[j]; if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) overlap.push([i, j]); } const scroll = document.querySelector('.calendar-canvas'); return { count: evs.length, overlap, scrollOverflowX: scroll ? scroll.scrollWidth > scroll.clientWidth + 1 : null }; })()");
}
console.log("VIEWS", JSON.stringify(report));
// 图标按钮命名
const unnamed = await ev("Array.from(document.querySelectorAll('button')).filter(b => { const t = (b.getAttribute('aria-label') || b.getAttribute('title') || b.textContent || '').trim(); return !t; }).map(b => b.className)");
console.log("UNNAMED_BUTTONS", JSON.stringify(unnamed));
// 对比度（正文文字 vs 背景）
// 对比度：先把半透明前景与不透明背景合成，再按 WCAG 计算。
const contrast = await ev("(() => { const parse = (c) => { const m = c.match(/[\\d.]+/g); if (!m) return null; return { r: +m[0], g: +m[1], b: +m[2], a: m.length > 3 ? +m[3] : 1 }; }; const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 }); const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }; const els = Array.from(document.querySelectorAll('.fc-col-header-cell-cushion, .fc-timegrid-slot-label-cushion, .calendar-toolbar strong, .page-title, .fc-event-title, .fc-event-time')); const out = []; for (const el of els.slice(0, 16)) { let node = el, bg = null; while (node) { const c = parse(getComputedStyle(node).backgroundColor); if (c && c.a > 0) { bg = c; break; } node = node.parentElement; } if (!bg) bg = parse(getComputedStyle(document.body).backgroundColor); const fg = parse(getComputedStyle(el).color); if (!fg || !bg) continue; const composed = fg.a < 1 ? over(fg, bg) : fg; const L1 = lum(composed), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); out.push({ text: el.textContent.trim().slice(0, 12), ratio: Math.round(ratio * 100) / 100, pass: ratio >= 4.5 }); } return out; })()");
console.log("CONTRAST", JSON.stringify(contrast));
// 键盘：Tab 到事件并 Enter 打开详情
await ev("document.querySelector('.fc-event').focus()");
const focused = await ev("document.activeElement.className");
await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
await new Promise(r => setTimeout(r, 600));
const detailOpen = await ev("!!document.querySelector('.inline-detail')");
await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
await new Promise(r => setTimeout(r, 400));
const afterEsc = await ev("!!document.querySelector('.inline-detail')");
console.log("KEYBOARD", JSON.stringify({ focused, detailOpen, afterEsc }));
// 窄屏
await cdp("Emulation.setDeviceMetricsOverride", { width: 820, height: 900, deviceScaleFactor: 1, mobile: false });
await new Promise(r => setTimeout(r, 500));
console.log("NARROW", JSON.stringify(await ev("(() => ({ bodyOverflowX: document.documentElement.scrollWidth > innerWidth + 1, canvasWidth: document.querySelector('.calendar-canvas')?.clientWidth }))()")));
await send("Target.disposeBrowserContext", { browserContextId: ctx });
ws.close();
