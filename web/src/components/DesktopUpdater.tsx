import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";

type UpdateStatus = { state: string; version?: string; percent?: number; message?: string };

declare global {
  interface Window {
    desktopUpdater?: {
      checkForUpdates: () => Promise<void>;
      downloadUpdate: () => Promise<void>;
      installUpdate: () => Promise<void>;
      onStatus: (callback: (status: UpdateStatus) => void) => () => void;
    };
  }
}

export function desktopUpdaterAvailable(): boolean {
  return typeof window !== "undefined" && Boolean(window.desktopUpdater);
}

export function DesktopUpdater() {
  const updater = window.desktopUpdater;
  const location = useLocation();
  const [status, setStatus] = useState<UpdateStatus>({ state: "idle" });
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => updater?.onStatus(setStatus), [updater]);
  useEffect(() => {
    const section = new URLSearchParams(location.search).get("section");
    setHost(location.pathname === "/settings" && section === "updates" ? document.getElementById("desktop-updater-host") : null);
  }, [location.pathname, location.search]);
  if (!updater || !host) return null;

  const action = () => {
    if (status.state === "available") void updater.downloadUpdate();
    else if (status.state === "downloaded") void updater.installUpdate();
    else void updater.checkForUpdates();
  };

  const label = status.state === "available" ? `下载 v${status.version}`
    : status.state === "downloading" ? `正在下载 ${Math.floor(status.percent ?? 0)}%`
      : status.state === "downloaded" ? `重启并安装 v${status.version}`
        : status.state === "checking" ? "正在检查…"
          : status.state === "up-to-date" ? "已是最新版本"
            : status.state === "error" ? "更新检查失败"
              : "检查更新";

  return createPortal(
    <div className="desktop-updater" aria-live="polite">
      <button type="button" onClick={action} disabled={status.state === "checking" || status.state === "downloading"}>
        {label}
      </button>
      {status.state === "error" && <span>{status.message || "请检查网络后重试"}</span>}
    </div>,
    host,
  );
}
