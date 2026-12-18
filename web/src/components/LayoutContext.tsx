import type { Project } from "../types";
import { createContext, useContext } from "react";

// 全局布局状态：清单侧栏折叠与否由顶栏「收起/展开侧栏」按钮控制，
// 顶栏按钮分散在各视图里，所以状态放 Context 而不是各视图自持。
export interface LayoutState {
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  creatingProject: boolean;
  startCreateProject: () => void;
  closeCreateProject: () => void;
  previewProjectColor: (color: string | null) => void;
  setProjectTheme: (project: Project | null) => void;
}

export const LayoutContext = createContext<LayoutState>({
  sidebarCollapsed: false,
  toggleSidebar: () => {},
  creatingProject: false,
  startCreateProject: () => {},
  closeCreateProject: () => {},
  previewProjectColor: () => {},
  setProjectTheme: () => {},
});

export function useLayout(): LayoutState {
  return useContext(LayoutContext);
}
