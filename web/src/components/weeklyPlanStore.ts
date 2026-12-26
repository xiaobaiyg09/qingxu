import { api, ApiError } from "../api";
import type { WeeklyPlan } from "../types";

type Status = "loading" | "pristine" | "dirty" | "saving" | "load_error" | "save_error" | "conflict";
export interface WeeklyPlanState {
  week: string;
  draft: string;
  saved: WeeklyPlan | null;
  status: Status;
  error?: string;
  current?: WeeklyPlan;
}
type Snapshot = { content: string; expected_revision: number };

// 一份本周页面共享此控制器；切换前 flush，不跨周提交快照。
export class WeeklyPlanStore {
  private state: WeeklyPlanState;
  private listeners = new Set<() => void>();
  private timer?: ReturnType<typeof setTimeout>;
  private generation = 0;
  private inFlight: Promise<boolean> | null = null;
  private failed: Snapshot | null = null;
  constructor(week: string) { this.state = { week, draft: "", saved: null, status: "loading" }; }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(patch: Partial<WeeklyPlanState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(listener => listener());
  }
  hasUnsaved = () => this.inFlight !== null || this.failed !== null || (this.state.saved !== null && this.state.draft !== this.state.saved.content);
  async load(week: string): Promise<void> {
    clearTimeout(this.timer);
    const generation = ++this.generation;
    this.failed = null;
    this.update({ week, draft: "", saved: null, status: "loading", error: undefined, current: undefined });
    try {
      const saved = await api.get<WeeklyPlan>("/api/weekly-plans/" + week, { signal: AbortSignal.timeout(10000) });
      if (generation === this.generation) this.update({ saved, draft: saved.content, status: "pristine" });
    } catch {
      if (generation === this.generation) this.update({ status: "load_error", error: "周目标读取失败，请重试。" });
    }
  }
  edit(draft: string) {
    if (!this.state.saved) return;
    clearTimeout(this.timer);
    const blocked = this.state.status === "conflict" || this.state.status === "save_error";
    this.update({ draft, ...(blocked ? {} : { status: this.inFlight ? "saving" : draft === this.state.saved.content ? "pristine" : "dirty" }) });
    if (!blocked) this.timer = setTimeout(() => { void this.save(); }, 600);
  }
  save = (retry = false): Promise<boolean> => {
    clearTimeout(this.timer);
    if (this.inFlight) return this.inFlight.then(async succeeded => succeeded && (this.failed !== null || (this.state.saved !== null && this.state.draft !== this.state.saved.content) ? this.save(retry) : true));
    if (!this.state.saved) return Promise.resolve(true);
    if (!retry && ["save_error", "conflict"].includes(this.state.status)) return Promise.resolve(false);
    if ([...this.state.draft].length > 3000) {
      this.update({ status: "save_error", error: "最多输入 3000 个字符；内容已保留，请缩短后重试。" });
      return Promise.resolve(false);
    }
    const generation = this.generation;
    const work = async () => {
      while (generation === this.generation && this.state.saved && (this.failed || this.state.draft !== this.state.saved.content)) {
        const snapshot = this.failed ?? { content: this.state.draft, expected_revision: this.state.saved.revision };
        this.update({ status: "saving", error: undefined, current: undefined });
        try {
          const saved = await api.put<WeeklyPlan>("/api/weekly-plans/" + this.state.week, snapshot, { signal: AbortSignal.timeout(10000) });
          if (generation !== this.generation) return false;
          this.failed = null;
          this.update({ saved });
          if ([...this.state.draft].length > 3000) {
            this.update({ status: "save_error", error: "最多输入 3000 个字符；内容已保留，请缩短后重试。" });
            return false;
          }
        } catch (error) {
          if (generation !== this.generation) return false;
          this.failed = snapshot;
          if (error instanceof ApiError && error.status === 409) {
            this.update({ status: "conflict", current: error.current as WeeklyPlan, error: "另一窗口已更新这一周，请对照内容后选择。" });
          } else this.update({ status: "save_error", error: "保存结果尚未确认，草稿已保留。已提交的内容仍可能保存成功，请重试确认。" });
          return false;
        }
      }
      if (generation === this.generation) this.update({ status: "pristine", error: undefined, current: undefined });
      return true;
    };
    this.inFlight = work().finally(() => { this.inFlight = null; });
    return this.inFlight;
  };
  overwrite = async () => {
    if (!this.state.current) return false;
    this.failed = null;
    this.update({ saved: this.state.current, status: "dirty", current: undefined });
    return this.save(true);
  };
  dispose() { clearTimeout(this.timer); this.generation++; }
}
