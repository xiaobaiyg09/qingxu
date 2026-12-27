import { app, BrowserWindow, dialog, ipcMain, shell, screen } from "electron";
import { mkdir } from "node:fs/promises";
import { existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import Database from "better-sqlite3";
import { startServer } from "../server/startServer";
import { disposeQuickCaptureShortcut, initializeQuickCaptureShortcut, setQuickCaptureOpener } from "./quickCaptureShortcut";

let server: Awaited<ReturnType<typeof startServer>> | undefined;
let quitting = false;
let serverPort = 0;
let quickCaptureWindow: BrowserWindow | undefined;

export function showQuickCaptureWindow(): void {
  if (quickCaptureWindow && !quickCaptureWindow.isDestroyed()) {
    quickCaptureWindow.show(); quickCaptureWindow.focus(); quickCaptureWindow.webContents.send("quick-capture:open"); return;
  }
  const area = screen.getPrimaryDisplay().workArea;
  quickCaptureWindow = new BrowserWindow({ width: 500, height: 520, minWidth: 440, maxWidth: 560, minHeight: 460, maxHeight: 680,
    x: area.x + area.width - 524, y: area.y + area.height - 544, show: false, frame: false, resizable: true,
    transparent: true, backgroundColor: "#00000000", hasShadow: false,
    webPreferences: { preload: join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false } });
  quickCaptureWindow.on("closed", () => { quickCaptureWindow = undefined; });
  void quickCaptureWindow.loadURL(`http://127.0.0.1:${serverPort}/?quick-capture=1`).then(() => {
    quickCaptureWindow?.show(); quickCaptureWindow?.focus(); quickCaptureWindow?.webContents.send("quick-capture:open");
  });
}
setQuickCaptureOpener(showQuickCaptureWindow);

// 固定沿用改名前的数据目录，避免产品显示名变化后读不到已有任务。
const legacyUserDataPath = join(app.getPath("appData"), "ai-native-task-manager");
mkdirSync(legacyUserDataPath, { recursive: true });
app.setPath("userData", legacyUserDataPath);
app.setName("轻序");

ipcMain.handle("desktop:get-version", () => app.getVersion());
ipcMain.handle("desktop:open-release-page", () => shell.openExternal("https://github.com/xiaobaiyg09/qingxu/releases/latest"));
ipcMain.handle("quick-capture:open-accessibility-settings", () => shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"));
ipcMain.handle("quick-capture:close", () => quickCaptureWindow?.close());
ipcMain.handle("quick-capture:tasks-saved", () => {
  for (const window of BrowserWindow.getAllWindows()) {
    if (window !== quickCaptureWindow && !window.isDestroyed()) window.webContents.send("quick-capture:tasks-changed");
  }
});

async function importExistingDatabase(targetPath: string): Promise<void> {
  const result = await dialog.showMessageBox({
    type: "question",
    title: "导入现有任务数据",
    message: "是否导入现有的 SQLite 任务数据库？",
    detail: "导入会复制数据库到此应用的用户数据目录，原文件不会删除。也可以稍后从空数据库开始。",
    buttons: ["选择数据库文件…", "从空数据库开始"],
    defaultId: 0,
    cancelId: 1,
  });
  if (result.response !== 0) return;

  const selected = await dialog.showOpenDialog({
    title: "选择任务数据库",
    properties: ["openFile"],
    filters: [{ name: "SQLite 数据库", extensions: ["sqlite", "db"] }],
  });
  const sourcePath = selected.filePaths[0];
  if (!sourcePath) return;

  const source = new Database(sourcePath, { readonly: true });
  try {
    await source.backup(targetPath);
  } finally {
    source.close();
  }
  const imported = new Database(targetPath, { readonly: true });
  try {
    const result = imported.pragma("integrity_check") as Array<{ integrity_check?: string }>;
    if (result.length !== 1 || result[0]?.integrity_check !== "ok") {
      throw new Error("导入数据库完整性检查失败");
    }
  } finally {
    imported.close();
  }
}

async function createWindow(): Promise<void> {
  const userDataPath = app.getPath("userData");
  await mkdir(userDataPath, { recursive: true });
  const dbPath = join(userDataPath, "task-manager.sqlite");
  if (!existsSync(dbPath)) await importExistingDatabase(dbPath);

  const staticRoot = app.isPackaged
    ? join(app.getAppPath(), "dist")
    : resolve("dist");
  server ??= await startServer({ dbPath, port: 0, staticRoot });
  const address = server.server.address();
  if (!address || typeof address === "string") throw new Error("无法获取本地服务地址");
  serverPort = address.port;

  const window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    webPreferences: { preload: join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false },
  });
  await window.loadURL(`http://127.0.0.1:${address.port}`);
  await initializeQuickCaptureShortcut();
}

app.whenReady().then(createWindow).catch(async (error: unknown) => {
  await dialog.showMessageBox({
    type: "error",
    title: "桌面版启动失败",
    message: error instanceof Error ? error.message : String(error),
  });
  app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) void createWindow();
});

app.on("before-quit", (event) => {
  if (quitting || !server) return;
  event.preventDefault();
  quitting = true;
  disposeQuickCaptureShortcut();
  void server.close().finally(() => {
    server = undefined;
    app.quit();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
