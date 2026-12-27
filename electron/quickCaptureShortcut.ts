import { app, BrowserWindow, globalShortcut, ipcMain } from "electron";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { UiohookKey, uIOhook } from "uiohook-napi";

const fallbackShortcut = "CommandOrControl+Alt+M";
const modifierKeys = new Map<number, "Shift" | "Ctrl">([
  [UiohookKey.Shift, "Shift"], [UiohookKey.ShiftRight, "Shift"],
  [UiohookKey.Ctrl, "Ctrl"], [UiohookKey.CtrlRight, "Ctrl"],
]);
type Config = { mode: "double-modifier"; modifier: "Shift" | "Ctrl" } | { mode: "combo"; accelerator: string };
type State = { config: Config; status: "registered" | "modifier-unavailable" | "conflict"; message: string };
let state: State = { config: { mode: "double-modifier", modifier: "Shift" }, status: "modifier-unavailable", message: "快捷键尚未初始化" };
let hookAvailable = false;
let initialized = false;
let registeredCombo: string | null = null;
const lastDown = new Map<string, number>();
const settingsPath = () => join(app.getPath("userData"), "quick-capture-shortcut.json");

function publish(): void { for (const window of BrowserWindow.getAllWindows()) window.webContents.send("quick-capture:state", state); }
function openCapture(): void {
  const window = BrowserWindow.getAllWindows()[0];
  if (!window || window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  window.show(); window.focus(); window.webContents.send("quick-capture:open");
}
function registerCombo(accelerator: string): boolean {
  try { if (!globalShortcut.register(accelerator, openCapture)) return false; }
  catch { return false; }
  const previous = registeredCombo;
  registeredCombo = accelerator;
  if (previous && previous !== accelerator) globalShortcut.unregister(previous);
  return true;
}
async function loadConfig(): Promise<Config> {
  try {
    const value = JSON.parse(await readFile(settingsPath(), "utf8")) as Record<string, unknown>;
    if (value.mode === "combo" && typeof value.accelerator === "string") return { mode: "combo", accelerator: value.accelerator };
    if (value.mode === "double-modifier" && (value.modifier === "Shift" || value.modifier === "Ctrl")) return { mode: "double-modifier", modifier: value.modifier };
  } catch { /* use default */ }
  return { mode: "double-modifier", modifier: "Shift" };
}

export async function initializeQuickCaptureShortcut(): Promise<void> {
  if (initialized) return;
  initialized = true;
  const saved = await loadConfig();
  uIOhook.on("keydown", event => {
    if (!hookAvailable || state.config.mode !== "double-modifier") return;
    const key = modifierKeys.get(event.keycode);
    if (key !== state.config.modifier) return;
    const now = Date.now(); const previous = lastDown.get(key);
    if (previous !== undefined && now - previous <= 400) { lastDown.delete(key); openCapture(); }
    else lastDown.set(key, now);
  });
  try { uIOhook.start(); hookAvailable = true; } catch { hookAvailable = false; }
  if (saved.mode === "combo") {
    if (registerCombo(saved.accelerator)) state = { config: saved, status: "registered", message: "组合快捷键已启用" };
  } else if (hookAvailable) {
    state = { config: saved, status: "registered", message: `双击 ${saved.modifier} 已启用` };
    if (!registerCombo(fallbackShortcut)) state.message += "；备用组合快捷键注册失败";
  } else if (registerCombo(fallbackShortcut)) {
    state = { config: saved, status: "modifier-unavailable", message: `双击 ${saved.modifier} 不可用；备用组合快捷键 ${fallbackShortcut} 已启用` };
  }
  ipcMain.handle("quick-capture:get-state", () => state);
  ipcMain.handle("quick-capture:set-shortcut", async (_event, value: unknown) => {
    if (!value || typeof value !== "object") return state;
    const next = value as Record<string, unknown>;
    if (next.mode === "double-modifier" && (next.modifier === "Shift" || next.modifier === "Ctrl")) {
      if (!hookAvailable) {
        state = { ...state, status: "modifier-unavailable", message: `双击 ${next.modifier} 不可用；备用组合快捷键 ${registeredCombo ?? fallbackShortcut} 仍可使用` };
        publish(); return state;
      }
      const config: Config = { mode: "double-modifier", modifier: next.modifier };
      await writeFile(settingsPath(), JSON.stringify(config), "utf8");
      state = { config, status: "registered", message: `双击 ${config.modifier} 已启用` }; publish(); return state;
    }
    if (next.mode === "combo" && typeof next.accelerator === "string" && /^[A-Za-z0-9+]+$/.test(next.accelerator) && next.accelerator.length <= 80) {
      const accelerator = next.accelerator.split("+");
      const modifiers = new Set(["Command", "CommandOrControl", "Control", "Ctrl", "Alt", "Option", "AltGr", "Shift", "Super", "Meta"]);
      const key = accelerator.at(-1);
      if (!key || accelerator.length < 2 || accelerator.slice(0, -1).some(part => !modifiers.has(part)) || modifiers.has(key) || new Set(accelerator.slice(0, -1)).size !== accelerator.length - 1) {
        state = { ...state, status: "conflict", message: "快捷键格式无效，请至少包含一个修饰键和一个主键" }; publish(); return state;
      }
      if (!registerCombo(next.accelerator)) {
        state = { ...state, status: "conflict", message: "快捷键不可用，原快捷键仍保持生效" }; publish(); return state;
      }
      const config: Config = { mode: "combo", accelerator: next.accelerator };
      await writeFile(settingsPath(), JSON.stringify(config), "utf8");
      state = { config, status: "registered", message: "组合快捷键已启用" }; publish();
    }
    return state;
  });
}

export function disposeQuickCaptureShortcut(): void {
  try { uIOhook.stop(); } catch { /* hook not started */ }
  globalShortcut.unregisterAll(); registeredCombo = null; lastDown.clear();
  ipcMain.removeHandler("quick-capture:get-state"); ipcMain.removeHandler("quick-capture:set-shortcut");
  initialized = false;
}
