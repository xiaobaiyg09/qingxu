import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  return {
    handlers,
    getPath: vi.fn(() => ""),
    register: vi.fn(() => true),
    unregister: vi.fn(),
    unregisterAll: vi.fn(),
    handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => handlers.set(channel, handler)),
    removeHandler: vi.fn(),
    on: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
});

vi.mock("electron", () => ({
  app: { getPath: mocks.getPath },
  BrowserWindow: { getAllWindows: () => [] },
  globalShortcut: { register: mocks.register, unregister: mocks.unregister, unregisterAll: mocks.unregisterAll },
  ipcMain: { handle: mocks.handle, removeHandler: mocks.removeHandler },
}));

vi.mock("uiohook-napi", () => ({
  UiohookKey: { Shift: 1, ShiftRight: 2, Ctrl: 3, CtrlRight: 4 },
  uIOhook: { on: mocks.on, start: mocks.start, stop: mocks.stop },
}));

describe("quick capture shortcut", () => {
  let userDataPath: string;

  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    mocks.handlers.clear();
    mocks.start.mockImplementation(() => undefined);
    userDataPath = await mkdtemp(join(tmpdir(), "quick-capture-shortcut-"));
    mocks.getPath.mockReturnValue(userDataPath);
  });

  afterEach(async () => {
    await rm(userDataPath, { recursive: true, force: true });
  });

  it("切回双击修饰键时注销组合键，且不保留备用组合键", async () => {
    const combo = { mode: "combo", accelerator: "CommandOrControl+Shift+K" };
    await writeFile(join(userDataPath, "quick-capture-shortcut.json"), JSON.stringify(combo));
    const shortcut = await import("../electron/quickCaptureShortcut");

    await shortcut.initializeQuickCaptureShortcut();
    const setShortcut = mocks.handlers.get("quick-capture:set-shortcut");
    const result = await setShortcut?.({}, { mode: "double-modifier", modifier: "Shift" }) as { config: { mode: string; modifier?: string }; activeShortcut: string | null };

    expect(mocks.register).toHaveBeenCalledWith(combo.accelerator, expect.any(Function));
    expect(mocks.unregister).toHaveBeenCalledWith(combo.accelerator);
    expect(mocks.register).toHaveBeenCalledTimes(1);
    expect(result.config).toEqual({ mode: "double-modifier", modifier: "Shift" });
    expect(result.activeShortcut).toBe("双击 Shift");
    expect(JSON.parse(await readFile(join(userDataPath, "quick-capture-shortcut.json"), "utf8"))).toEqual(result.config);
  });

  it("双击监听不可用时仍注册回退组合键", async () => {
    mocks.start.mockImplementation(() => { throw new Error("permission denied"); });
    const shortcut = await import("../electron/quickCaptureShortcut");

    await shortcut.initializeQuickCaptureShortcut();
    const getState = mocks.handlers.get("quick-capture:get-state");
    const result = getState?.({}) as { status: string; activeShortcut: string | null };

    expect(mocks.register).toHaveBeenCalledWith("CommandOrControl+Alt+M", expect.any(Function));
    expect(result.status).toBe("modifier-unavailable");
    expect(result.activeShortcut).toBe("CommandOrControl+Alt+M");
  });
});
