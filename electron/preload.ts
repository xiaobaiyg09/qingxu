import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("desktopRelease", {
  getVersion: () => ipcRenderer.invoke("desktop:get-version"),
  openReleasePage: () => ipcRenderer.invoke("desktop:open-release-page"),
});

contextBridge.exposeInMainWorld("desktopQuickCapture", {
  getState: () => ipcRenderer.invoke("quick-capture:get-state"),
  setShortcut: (config: { mode: "double-modifier"; modifier: "Shift" | "Ctrl" } | { mode: "combo"; accelerator: string }) => ipcRenderer.invoke("quick-capture:set-shortcut", config),
  onOpen: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on("quick-capture:open", listener);
    return () => ipcRenderer.removeListener("quick-capture:open", listener);
  },
  onState: (callback: (state: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: unknown) => callback(state);
    ipcRenderer.on("quick-capture:state", listener);
    return () => ipcRenderer.removeListener("quick-capture:state", listener);
  },
});
