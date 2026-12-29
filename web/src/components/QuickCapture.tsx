import { useEffect, useState } from "react";
import { api } from "../api";
import type { GtdState, Project } from "../types";

type Kind = "task" | "activity";
const destinations: Array<{ value: GtdState; label: string }> = [
  { value: "inbox", label: "收集箱" }, { value: "action", label: "行动" }, { value: "waiting", label: "等待" },
  { value: "reference", label: "参考" }, { value: "someday", label: "将来也许" },
];
type ShortcutState = { config: { mode: "double-modifier"; modifier: "Shift" | "Ctrl" } | { mode: "combo"; accelerator: string }; status: string; message: string; activeShortcut: string | null };
declare global { interface Window { desktopQuickCapture?: { close: () => Promise<void>; notifyTasksChanged: () => Promise<void>; getState: () => Promise<ShortcutState>; setShortcut: (config: ShortcutState["config"]) => Promise<ShortcutState>; openAccessibilitySettings: () => Promise<void>; onOpen: (callback: () => void) => () => void; onTasksChanged: (callback: () => void) => () => void; onState: (callback: (state: ShortcutState) => void) => () => void } } }

export function QuickCapture({ projects }: { projects: Project[] }) {
  const [open, setOpen] = useState(false); const [kind, setKind] = useState<Kind>("task"); const [content, setContent] = useState(""); const [notes, setNotes] = useState("");
  const [startAt, setStartAt] = useState(() => localInput(new Date(Date.now() - 3600000)));
  const [endAt, setEndAt] = useState(() => localInput(new Date()));
  const [containerId, setContainerId] = useState(""); const [gtdState, setGtdState] = useState<GtdState>("inbox"); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  useEffect(() => window.desktopQuickCapture?.onOpen(() => {
    const now = new Date();
    setStartAt(localInput(new Date(now.getTime() - 3600000))); setEndAt(localInput(now));
    setOpen(true); setKind("task"); setGtdState("inbox"); setContent(""); setNotes(""); setMessage("");
    setTimeout(() => document.getElementById("quick-capture-content")?.focus(), 0);
  }), []);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") void window.desktopQuickCapture?.close(); };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [open]);
  if (!open) return null;
  const save = async () => {
    if (!content.trim() || busy) return;
    setBusy(true); setMessage("");
    try {
      if (kind === "task") await api.post("/api/tasks", { title: content.trim(), notes: notes.trim() || null, gtd_state: gtdState, project_id: containerId ? Number(containerId) : null });
      else {
        const task = await api.post<{ id: number }>("/api/tasks", { title: content.trim(), notes: notes.trim() || null, gtd_state: gtdState, project_id: containerId ? Number(containerId) : null, schedule_type: "timed", start_date: startAt.slice(0, 10), end_date: endAt.slice(0, 10), start_time: startAt.slice(11), end_time: endAt.slice(11) });
        await api.patch(`/api/tasks/${task.id}`, { status: "done" });
      }
      await window.desktopQuickCapture?.notifyTasksChanged();
      setContent(""); setNotes(""); setMessage(kind === "task" ? "待办已保存" : "工作记录已保存");
      requestAnimationFrame(() => document.getElementById("quick-capture-content")?.focus());
    } catch (e) { setMessage(e instanceof Error ? e.message : "保存失败"); }
    finally { setBusy(false); }
  };
  return <div className="quick-capture-backdrop"><section className="quick-capture" role="dialog" aria-modal="true" aria-label="快速记录">
    <header style={{ WebkitAppRegion: "drag" } as React.CSSProperties}><div><small>轻序 · 快速记录</small><h2>{kind === "task" ? "记下接下来要做的事" : "记下刚才做过的事"}</h2></div><button style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties} type="button" aria-label="关闭" onClick={() => void window.desktopQuickCapture?.close()}>×</button></header>
    <div className="quick-capture-types" role="tablist" aria-label="记录类型">
      <button role="tab" aria-selected={kind === "task"} type="button" className={kind === "task" ? "active" : ""} onClick={() => { setKind("task"); setGtdState("inbox"); document.getElementById("quick-capture-content")?.focus(); }}><b>＋ 待办</b></button>
      <button role="tab" aria-selected={kind === "activity"} type="button" className={kind === "activity" ? "active" : ""} onClick={() => { setKind("activity"); setGtdState("action"); document.getElementById("quick-capture-content")?.focus(); }}><b>◷ 工作记录</b></button>
    </div>
    <label className="quick-capture-label">{kind === "task" ? "待办内容" : "完成了什么"}<textarea id="quick-capture-content" value={content} onChange={e => setContent(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void save(); } }} placeholder={kind === "task" ? "例如：整理周会材料" : "例如：完成方案评审"} /></label>
    {kind === "task" && <label className="quick-capture-label">任务备注<textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="可选，支持 Markdown" /></label>}
    {kind === "activity" && <label className="quick-capture-label">备注<textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="可选，补充这段工作的背景或结果" /></label>}
    {kind === "activity" && <div className="quick-capture-fields"><label>开始<input type="datetime-local" value={startAt} onChange={e => setStartAt(e.target.value)} /></label><label>结束<input type="datetime-local" value={endAt} onChange={e => setEndAt(e.target.value)} /></label></div>}
    <div className="quick-capture-meta"><label>去向<select value={gtdState} onChange={e => setGtdState(e.target.value as GtdState)}>{destinations.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label>分类<select aria-label="选择清单或项目" value={containerId} onChange={e => setContainerId(e.target.value)}><option value="">未分类</option><optgroup label="清单">{projects.filter(p => p.kind === "list").map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup><optgroup label="项目">{projects.filter(p => p.kind === "project").map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup></select></label></div>
    <footer><span role="status">{message || "⌘/Ctrl + Enter 保存 · Esc 关闭"}</span><button type="button" className="quick-capture-save" disabled={busy || !content.trim()} onClick={() => void save()}>{busy ? "保存中…" : "保存"}</button></footer>
  </section></div>;
}
function localInput(date: Date): string { const pad = (n: number) => String(n).padStart(2, "0"); return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`; }
