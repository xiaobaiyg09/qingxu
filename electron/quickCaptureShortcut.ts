import { app, BrowserWindow, globalShortcut, ipcMain } from "electron";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { UiohookKey, uIOhook } from "uiohook-napi";

const fallbackShortcut = "CommandOrControl+Alt+M";
const modifierKeys = new Map<number, "Shift" | "Ctrl">([
  [UiohookKey.Shift, "Shift"], [UiohookKey.ShiftRight, "Shift"],
  [UiohookKey.Ctrl, "Ctrl"], [UiohookKey.CtrlRight, "Ctrl"],
]);
type Config = { mode: "double-modifier"; modifier: "Shift" | "Ctrl" } | { mode: "combo"; accelerator: string };
type State = { config: Config; status: "registered" | "modifier-unavailable" | "conflict"; message: string; activeShortcut: string | null };
let state: State = { config: { mode: "double-modifier", modifier: "Shift" }, status: "modifier-unavailable", message: "快捷键尚未初始化", activeShortcut: null };
let hookAvailable = false;
let hookError = "";
let initialized = false;
let registeredCombo: string | null = null;
const lastDown = new Map<string, number>();
const heldModifiers = new Set<string>();
let openWindow: () => void = () => {};
export function setQuickCaptureOpener(callback: () => void): void { openWindow = callback; }
const settingsPath = () => join(app.getPath("userData"), "quick-capture-shortcut.json");

function publish(): void { for (const window of BrowserWindow.getAllWindows()) window.webContents.send("quick-capture:state", state); }
function openCapture(): void { openWindow(); }
function registerCombo(accelerator: string): boolean {
  if (registeredCombo === accelerator) return true;
  try { if (!globalShortcut.register(accelerator, openCapture)) return false; }
  catch { return false; }
  const previous = registeredCombo;
  registeredCombo = accelerator;
  if (previous) globalShortcut.unregister(previous);
  return true;
}
function unregisterCombo(): void {
  if (registeredCombo) globalShortcut.unregister(registeredCombo);
  registeredCombo = null;
}
function registerFallback(): boolean { return registeredCombo === fallbackShortcut || registerCombo(fallbackShortcut); }
async function loadConfig(): Promise<Config> {
  try {
    const value = JSON.parse(await readFile(settingsPath(), "utf8")) as Record<string, unknown>;
    if (value.mode === "combo" && typeof value.accelerator === "string") return { mode: "combo", accelerator: value.accelerator };
    if (value.mode === "double-modifier" && (value.modifier === "Shift" || value.modifier === "Ctrl")) return { mode: "double-modifier", modifier: value.modifier };
  } catch { /* use default */ }
  return { mode: "double-modifier", modifier: "Shift" };
}
async function saveConfig(config: Config): Promise<void> {
  const path = settingsPath();
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(config), "utf8");
}
function modifierPermissionMessage(modifier: "Shift" | "Ctrl", fallbackActive: boolean): string {
  const reason = hookError ? `（${hookError}）` : "";
  return `双击 ${modifier} 不可用${reason}。请在 macOS“系统设置 → 隐私与安全性 → 辅助功能”允许轻序后重启应用。${fallbackActive ? ` 当前可用：${fallbackShortcut}` : " 当前没有可用快捷键，请录制组合快捷键。"}`;
}

export async function initializeQuickCaptureShortcut(): Promise<void> {
  if (initialized) return;
  initialized = true;
  const saved = await loadConfig();
  uIOhook.on("keydown", event => {
    const key = modifierKeys.get(event.keycode);
    if (!key || heldModifiers.has(key)) return;
    heldModifiers.add(key);
    if (!hookAvailable || state.config.mode !== "double-modifier" || key !== state.config.modifier) return;
    const now = Date.now(); const previous = lastDown.get(key);
    if (previous !== undefined && now - previous <= 400) { lastDown.delete(key); openCapture(); }
    else lastDown.set(key, now);
  });
  uIOhook.on("keyup", event => {
    const key = modifierKeys.get(event.keycode);
    if (key) heldModifiers.delete(key);
  });
  try { uIOhook.start(); hookAvailable = true; }
  catch (error) { hookAvailable = false; hookError = error instanceof Error ? error.message : String(error); }

  if (saved.mode === "combo") {
    if (registerCombo(saved.accelerator)) {
      state = { config: saved, status: "registered", message: "快捷键已启用", activeShortcut: saved.accelerator };
    } else {
      const fallbackActive = registerFallback();
      state = { config: saved, status: "conflict", message: `保存的组合快捷键 ${saved.accelerator} 无法注册，可能与其他应用冲突。${fallbackActive ? ` 当前回退快捷键：${fallbackShortcut}` : " 当前没有可用快捷键，请重新录制。"}`, activeShortcut: fallbackActive ? fallbackShortcut : null };
    }
  } else if (hookAvailable) {
    state = { config: saved, status: "registered", message: `双击 ${saved.modifier} 已启用`, activeShortcut: `双击 ${saved.modifier}` };
  } else {
    const fallbackActive = registerFallback();
    state = { config: saved, status: "modifier-unavailable", message: modifierPermissionMessage(saved.modifier, fallbackActive), activeShortcut: fallbackActive ? fallbackShortcut : null };
  }
  ipcMain.handle("quick-capture:get-state", () => state);
  ipcMain.handle("quick-capture:set-shortcut", async (_event, value: unknown) => {
    if (!value || typeof value !== "object") return state;
    const next = value as Record<string, unknown>;
    if (next.mode === "double-modifier" && (next.modifier === "Shift" || next.modifier === "Ctrl")) {
      const config: Config = { mode: "double-modifier", modifier: next.modifier };
      if (!hookAvailable) {
        const fallbackActive = registerFallback();
        if (!fallbackActive) {
          state = { ...state, status: "conflict", message: `双击 ${config.modifier} 不可用，回退组合快捷键也无法注册；当前设置仍保留` };
          publish(); return state;
        }
        await saveConfig(config);
        state = { config, status: "modifier-unavailable", message: modifierPermissionMessage(config.modifier, fallbackActive), activeShortcut: fallbackActive ? fallbackShortcut : null };
      } else {
        await saveConfig(config);
        unregisterCombo();
        state = { config, status: "registered", message: `双击 ${config.modifier} 已启用`, activeShortcut: `双击 ${config.modifier}` };
      }
      publish(); return state;
    }
    if (next.mode === "combo" && typeof next.accelerator === "string" && /^[A-Za-z0-9+]+$/.test(next.accelerator) && next.accelerator.length <= 80) {
      const accelerator = next.accelerator.split("+");
      const modifiers = new Set(["Command", "CommandOrControl", "Control", "Ctrl", "Alt", "Option", "AltGr", "Shift", "Super", "Meta"]);
      const key = accelerator.at(-1);
      if (!key || accelerator.length < 2 || accelerator.slice(0, -1).some(part => !modifiers.has(part)) || modifiers.has(key) || new Set(accelerator.slice(0, -1)).size !== accelerator.length - 1) {
        state = { ...state, status: "conflict", message: "快捷键格式无效，请至少包含一个修饰键和一个主键" }; publish(); return state;
      }
      if (!registerCombo(next.accelerator)) {
        state = { ...state, status: "conflict", message: `组合快捷键 ${next.accelerator} 无法注册，当前设置仍保留；已生效：${state.activeShortcut ?? "无"}` }; publish(); return state;
      }
      const config: Config = { mode: "combo", accelerator: next.accelerator };
      try { await saveConfig(config); }
      catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        state = { ...state, status: "conflict", message: `快捷键已注册，但无法保存设置：${message}`, activeShortcut: next.accelerator };
        publish(); return state;
      }
      state = { config, status: "registered", message: "组合快捷键已启用并保存", activeShortcut: next.accelerator }; publish();
    }
    return state;
  });
}

export function disposeQuickCaptureShortcut(): void {
  try { uIOhook.stop(); } catch { /* hook not started */ }
  globalShortcut.unregisterAll(); registeredCombo = null; lastDown.clear(); heldModifiers.clear();
  ipcMain.removeHandler("quick-capture:get-state"); ipcMain.removeHandler("quick-capture:set-shortcut");
  initialized = false;
}
