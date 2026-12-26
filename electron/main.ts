import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { mkdir } from "node:fs/promises";
import { existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import Database from "better-sqlite3";
import { autoUpdater } from "electron-updater";
import { startServer } from "../server/startServer";

let server: Awaited<ReturnType<typeof startServer>> | undefined;
let quitting = false;

// 固定沿用改名前的数据目录，避免产品显示名变化后读不到已有任务。
const legacyUserDataPath = join(app.getPath("appData"), "ai-native-task-manager");
mkdirSync(legacyUserDataPath, { recursive: true });
app.setPath("userData", legacyUserDataPath);
app.setName("轻序");

function sendUpdateStatus(status: { state: string; version?: string; percent?: number; message?: string }): void {
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send("updater:status", status);
}

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;
autoUpdater.on("checking-for-update", () => sendUpdateStatus({ state: "checking" }));
autoUpdater.on("update-available", (info) => sendUpdateStatus({ state: "available", version: info.version }));
autoUpdater.on("update-not-available", () => sendUpdateStatus({ state: "up-to-date" }));
autoUpdater.on("download-progress", (progress) => sendUpdateStatus({ state: "downloading", percent: progress.percent }));
autoUpdater.on("update-downloaded", (info) => sendUpdateStatus({ state: "downloaded", version: info.version }));
autoUpdater.on("error", (error) => sendUpdateStatus({ state: "error", message: error.message }));

ipcMain.handle("updater:check", async () => {
  if (!app.isPackaged) {
    sendUpdateStatus({ state: "up-to-date", message: "开发环境不检查发布版本" });
    return;
  }
  await autoUpdater.checkForUpdates();
});
ipcMain.handle("updater:download", () => autoUpdater.downloadUpdate());
ipcMain.handle("updater:install", () => autoUpdater.quitAndInstall(false, true));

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

  const window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    webPreferences: { preload: join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false },
  });
  await window.loadURL(`http://127.0.0.1:${address.port}`);
  if (app.isPackaged) setTimeout(() => void autoUpdater.checkForUpdates().catch(() => {}), 8000);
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
  void server.close().finally(() => {
    server = undefined;
    app.quit();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
