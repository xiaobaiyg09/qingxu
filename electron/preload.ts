import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("desktopRelease", {
  getVersion: () => ipcRenderer.invoke("desktop:get-version"),
  openReleasePage: () => ipcRenderer.invoke("desktop:open-release-page"),
});
