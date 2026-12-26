import { beforeEach, expect, it, vi } from "vitest";

const { app } = vi.hoisted(() => ({
  app: {
    isPackaged: true,
    getPath: vi.fn((name: string) => {
      if (name === "appData") return "/test/Application Support";
      throw new Error(`Unexpected path: ${name}`);
    }),
    setPath: vi.fn(),
    setName: vi.fn(),
    whenReady: vi.fn(() => new Promise<void>(() => {})),
    on: vi.fn(),
  },
}));

vi.mock("electron", () => ({ app, BrowserWindow: {}, dialog: {}, ipcMain: { handle: vi.fn() } }));
vi.mock("electron-updater", () => ({ autoUpdater: { on: vi.fn() } }));
vi.mock("node:fs", async importOriginal => ({ ...await importOriginal<typeof import("node:fs")>(), mkdirSync: vi.fn() }));
vi.mock("../server/startServer", () => ({ startServer: vi.fn() }));

beforeEach(() => { vi.clearAllMocks(); vi.resetModules(); });

it("桌面改名后仍使用原应用的数据目录，并在启动前完成设置", async () => {
  await import("../electron/main");
  expect(app.setName).toHaveBeenCalledWith("轻序");
  expect(app.setPath).toHaveBeenCalledWith("userData", "/test/Application Support/ai-native-task-manager");
  expect(app.setPath.mock.invocationCallOrder[0]).toBeLessThan(app.whenReady.mock.invocationCallOrder[0]);
});
