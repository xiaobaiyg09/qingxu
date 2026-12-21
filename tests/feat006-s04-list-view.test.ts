import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ListView } from "../web/src/views/ListView";
import { ProjectDetailView } from "../web/src/views/ProjectDetailView";
import type { Project, Tag } from "../web/src/types";

// feat-006 S-04：清单页路由与快速添加归属（PRD C2/C3 + 页面文件 list.md）
function list(id: number, name: string): Project {
  return {
    id, kind: "list", name, color: "#8E4EC6", icon: "folder", group_name: null,
    status: "active", goal: null, notes: null, due_date: null, initiatives: null,
    next_action_task_id: null, next_action_text: null, pinned: 0,
    created_at: "", updated_at: "",
  };
}

function renderListView(props: Record<string, unknown>) {
  return renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(ListView, {
    title: "工作事务", filter: "", tags: [] as Tag[], onTagsChanged: () => {}, ...props,
  })));
}

describe("feat-006 S-04 清单页", () => {
  it("AC-1：ListView 支持 projectId 入参——标题来自容器、面包屑为「清单 ›」", () => {
    const html = renderListView({ projectId: 21, container: list(21, "工作事务") });
    expect(html).toContain("工作事务");
    // 面包屑结构：清单 › 工作事务（span 分隔）
    expect(html).toMatch(/<span>清单<\/span><span class="breadcrumb-separator">›<\/span><span>工作事务<\/span>/);
    expect(html).not.toContain("未归属项目的任务");
  });

  it("AC-2：快速添加占位符指向清单名", () => {
    const html = renderListView({ projectId: 21, container: list(21, "生活事务"), title: "生活事务" });
    expect(html).toContain("添加任务至&quot;生活事务&quot;");
  });

  it("AC-2b：快速添加提交时携带 project_id 归属（组件标记 data-project-id）", () => {
    const html = renderListView({ projectId: 21, container: list(21, "工作事务") });
    expect(html).toMatch(/data-project-id="21"/);
  });

  it("AC-3：清单页不含进度/状态/看板/概览元素", () => {
    const html = renderListView({ projectId: 21, container: list(21, "工作事务") });
    expect(html).not.toContain("进度");
    expect(html).not.toContain("看板");
    expect(html).not.toContain("项目概览");
  });
});
