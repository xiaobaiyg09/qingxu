import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { useBlocker } from "react-router-dom";
import { shiftTimelineDate } from "../../../shared/continuousTimelineRange";
import { weekRange, localToday } from "../../../server/dates";
import { WeeklyPlanStore, type WeeklyPlanState } from "./weeklyPlanStore";
import { renderMarkdown } from "../lib/markdown";

export function WeeklyPlanContent({ state, transitioning, onEdit, onSave, editing, onEditingChange, editButton }: {
  state: WeeklyPlanState;
  transitioning: boolean;
  onEdit: (value: string) => void;
  onSave: () => Promise<boolean>;
  editing: boolean;
  onEditingChange: (value: boolean) => void;
  editButton?: RefObject<HTMLButtonElement | null>;
}) {
  const [finishing, setFinishing] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const active = editing || state.status === "conflict" || state.status === "save_error";
  useEffect(() => { if (editing) editor.current?.focus(); }, [editing]);
  useEffect(() => {
    const node = editor.current;
    if (!node) return;
    node.style.height = "0px";
    node.style.height = Math.min(Math.max(node.scrollHeight, 72), window.innerHeight * .24) + "px";
  }, [active, state.draft]);
  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    if (await onSave()) { onEditingChange(false); requestAnimationFrame(() => editButton?.current?.focus()); }
    setFinishing(false);
  };
  if (!state.saved) return <div className="weekly-plan-placeholder">{state.status === "load_error" ? "暂时无法读取这一周的关键结果" : "正在读取这一周的关键结果…"}</div>;
  return <div className={"weekly-plan-content" + (active ? " is-editing" : "")} aria-busy={finishing}>
    {active ? <>
      <textarea ref={editor} id="weekly-plan-content" aria-label="这一周要拿到什么关键结果？" value={state.draft} disabled={transitioning || finishing} aria-describedby="weekly-plan-feedback" aria-invalid={[...state.draft].length > 3000} placeholder="例如：试点团队开始使用新流程，并收集首轮反馈。" onChange={event => onEdit(event.target.value)} onBlur={() => { void onSave(); }} onKeyDown={event => { if ((event.metaKey || event.ctrlKey) && event.key === "Enter") { event.preventDefault(); void finish(); } }} />
      <div className="weekly-plan-editor-footer"><span>Markdown <span aria-hidden="true">·</span> 标题、列表、粗体</span><span className={[...state.draft].length > 3000 ? "is-over-limit" : ""}>{[...state.draft].length}/3000</span><button className="weekly-plan-done" disabled={transitioning || finishing} onClick={() => { void finish(); }}>{finishing ? "保存中…" : "完成"}<kbd>⌘ ↵</kbd></button></div>
    </> : <>
      <div className="weekly-plan-preview" onClick={event => { if (!transitioning && !(event.target as Element).closest("a")) onEditingChange(true); }}>
        {state.draft ? <div dangerouslySetInnerHTML={{ __html: renderMarkdown(state.draft) }} /> : <span className="weekly-plan-empty">写下这一周想拿到的关键结果…</span>}
      </div>
    </>}
  </div>;
}

function WeeklySaveStatus({ state, transitioning }: { state: WeeklyPlanState; transitioning: boolean }) {
  const labels = { loading: "读取中", pristine: "", dirty: "待保存", saving: "保存中", load_error: "读取失败", save_error: "保存未确认", conflict: "版本冲突" };
  const pending = transitioning || state.status === "saving" || state.status === "loading";
  if (state.status === "pristine" && !pending) return null;
  return <span className={"weekly-save-status is-" + state.status + (pending ? " is-pending" : "")} role="status" aria-live="polite">
    <span className="weekly-save-dot" aria-hidden="true" />
    {transitioning ? "保存后切换" : labels[state.status]}
  </span>;
}

export interface WeekContext {
  weekStart: string;
  focusDate: string;
  navigationSequence: number;
  transition: (action: () => void) => void;
  returnToThisWeek: () => void;
}

export function WeeklyWorkspace({ children, beforePlan }: { children: (context: WeekContext) => ReactNode; beforePlan?: (context: WeekContext) => ReactNode }) {
  const [store] = useState(() => new WeeklyPlanStore(weekRange().start));
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const [focusDate, setFocusDate] = useState(localToday);
  const [navigationSequence, setNavigationSequence] = useState(0);
  const [transitioning, setTransitioning] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { setEditing(false); }, [state.week]);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname && store.hasUnsaved());
  const blockerHandled = useRef(false);
  const pendingRef = useRef<(() => void) | null>(null);
  const busy = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => { void store.load(weekRange().start); return () => store.dispose(); }, [store]);
  useEffect(() => {
    const protect = (event: BeforeUnloadEvent) => { if (store.hasUnsaved()) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [store]);
  const transition = async (action: () => void) => {
    if (busy.current || pendingRef.current) return;
    busy.current = true; setTransitioning(true);
    const saved = await store.save();
    if (saved) action();
    else { pendingRef.current = action; setPending(() => action); }
    busy.current = false; setTransitioning(false);
  };
  useEffect(() => {
    if (blocker.state === "blocked" && !blockerHandled.current && !busy.current && !pendingRef.current) {
      blockerHandled.current = true;
      const navigation = blocker;
      void transition(() => navigation.proceed());
    } else if (blocker.state === "unblocked") blockerHandled.current = false;
  }, [blocker, transitioning, pending]);
  useEffect(() => { if (pending) dialog.current?.showModal(); else dialog.current?.close(); }, [pending]);
  const clearPending = () => { pendingRef.current = null; setPending(null); };
  const cancel = () => { clearPending(); if (blocker.state === "blocked") blocker.reset(); };
  const retry = async () => {
    if (busy.current) return;
    busy.current = true; setTransitioning(true);
    if (await store.save(true)) { const action = pendingRef.current; clearPending(); action?.(); }
    busy.current = false; setTransitioning(false);
  };
  const discardAndContinue = () => {
    if (!window.confirm("放弃未提交的草稿并继续切换？已提交请求不会撤销。")) return;
    const action = pendingRef.current;
    clearPending();
    void store.load(state.week);
    action?.();
  };
  const selectWeek = (week: string, focus = week) => {
    void transition(() => { if (week !== state.week) void store.load(week); setFocusDate(focus); setNavigationSequence(value => value + 1); });
  };
  const context: WeekContext = { weekStart: state.week, focusDate, navigationSequence, transition: action => { void transition(action); }, returnToThisWeek: () => selectWeek(weekRange().start, localToday()) };
  return <>
    {beforePlan?.(context)}
    <section className="weekly-plan" aria-label="周关键结果" aria-busy={transitioning}>
      <div className="weekly-plan-heading">
        <div className="weekly-plan-title"><h1>周关键结果</h1><label htmlFor="weekly-plan-content">这一周要拿到什么关键结果？</label></div>
        <button ref={editButton} className="weekly-plan-edit" aria-label="编辑周关键结果" aria-pressed={editing} disabled={!state.saved || transitioning || editing} onClick={() => setEditing(true)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15l-1 6Z" /></svg>编辑</button>
        <WeeklySaveStatus state={state} transitioning={transitioning} />
        <div className="weekly-plan-navigation" role="group" aria-label="选择自然周">
          <span className="weekly-plan-range">{state.week} — {shiftTimelineDate(state.week, 6)}</span>
          <button className="btn" disabled={transitioning || !!pending} onClick={() => selectWeek(shiftTimelineDate(state.week, -7))} aria-label="上一周">‹</button>
          <button className="btn" disabled={transitioning || !!pending} onClick={() => selectWeek(weekRange().start, localToday())}>回到本周</button>
          <button className="btn" disabled={transitioning || !!pending} onClick={() => selectWeek(shiftTimelineDate(state.week, 7))} aria-label="下一周">›</button>
        </div>
      </div>
      <WeeklyPlanContent key={state.week} state={state} transitioning={transitioning} onEdit={value => store.edit(value)} onSave={() => store.save()} editing={editing} onEditingChange={setEditing} editButton={editButton} />
      <div id="weekly-plan-feedback" className="weekly-plan-feedback" role="status" aria-live="polite" hidden={!state.error}>
        <span>{state.error}</span>
        {state.status === "load_error" && <button className="btn" onClick={() => { void store.load(state.week); }}>重试读取</button>}
        {state.status === "save_error" && <><button className="btn" onClick={() => { void store.save(true); }}>重试保存</button><button className="btn" onClick={() => { if (window.confirm("放弃未提交的本地修改并重新读取？已经提交的内容仍可能保存成功。")) void store.load(state.week); }}>放弃本地修改</button></>}
      </div>
      {state.status === "conflict" && <div className="weekly-plan-conflict" role="alert">
        <div><strong>本地草稿</strong><pre>{state.draft}</pre></div><div><strong>另一窗口的内容</strong><pre>{state.current?.content}</pre></div>
        <button className="btn" onClick={() => { if (window.confirm("放弃本地草稿，重新读取这一周的最新内容？")) void store.load(state.week); }}>重新加载</button>
        <button className="btn" onClick={() => { if (window.confirm("用本地草稿覆盖另一窗口的内容？")) void store.overwrite(); }}>用本地草稿覆盖</button>
      </div>}
    </section>
    {children(context)}
    <dialog ref={dialog} className="weekly-plan-dialog" aria-labelledby="weekly-plan-dialog-title" onCancel={event => { event.preventDefault(); cancel(); }}>
      <h2 id="weekly-plan-dialog-title">内容尚未保存</h2><p>草稿已保留。请重试保存，或明确放弃后继续。已经提交的内容仍可能保存成功。</p>
      {state.status === "conflict" && <p>请先留在当前周，对照双方内容并处理版本冲突。</p>}
      <div><button className="btn" autoFocus disabled={transitioning} onClick={cancel}>留在当前周</button><button className="btn" disabled={transitioning || state.status === "conflict"} onClick={() => { void retry(); }}>重试保存</button><button className="btn" disabled={transitioning} onClick={discardAndContinue}>放弃修改并切换</button></div>
    </dialog>
  </>;
}
