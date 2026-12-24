import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("desktopUpdater", {
  checkForUpdates: () => ipcRenderer.invoke("updater:check"),
  downloadUpdate: () => ipcRenderer.invoke("updater:download"),
  installUpdate: () => ipcRenderer.invoke("updater:install"),
  onStatus: (callback: (status: { state: string; version?: string; percent?: number; message?: string }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: { state: string; version?: string; percent?: number; message?: string }) => callback(status);
    ipcRenderer.on("updater:status", listener);
    return () => ipcRenderer.removeListener("updater:status", listener);
  },
});
