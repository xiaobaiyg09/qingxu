import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { Sidebar } from "../web/src/components/Sidebar";
import type { Project, Tag, Task } from "../web/src/types";

// feat-008 将清单管理移入设置；关注项目仍沿用 feat-006 C5。
function project(id: number, kind: "project" | "list", overrides: Partial<Project> = {}): Project {
  return {
    id, kind, name: `容器${id}`, color: "#4772fa", icon: "folder", group_name: null,
    status: "active", goal: null, notes: null, due_date: null, initiatives: null,
    next_action_task_id: null, next_action_text: null, pinned: 0,
    created_at: "", updated_at: "",
    ...overrides,
  };
}

function renderSidebar(projects: Project[]) {
  return renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(Sidebar, {
    projects, tasks: [] as Task[], tags: [] as Tag[], onTagsChanged: () => {},
  })));
}

describe("清单移入设置后的侧栏", () => {
  it("侧栏通过设置管理清单，保留全部项目和关注项目入口", () => {
    const html = renderSidebar([
      project(1, "list", { name: "工作事务" }),
      project(2, "list", { name: "生活事务" }),
      project(3, "project", { name: "某项目", pinned: 1, stuck: true }),
    ]);
    expect(html).toContain('href="/settings"');
    expect(html).toContain('href="/projects"');
    expect(html).toContain('href="/project/3"');
    expect(html).not.toContain('href="/list/1"');
    expect(html).not.toContain("工作事务");
    expect(html).not.toContain("生活事务");
  });

  it("AC-6：关注项目过滤排除清单（即使清单 stuck/pinned 伪造为真）", () => {
    const html = renderSidebar([
      project(1, "list", { name: "伪卡住清单", stuck: true, pinned: 1 } as Partial<Project>),
      project(2, "project", { name: "真关注项目", pinned: 1 }),
    ]);
    expect(html).not.toContain("伪卡住清单");
    expect(html).not.toContain('href="/project/1"');
    expect(html).toContain("真关注项目");
  });

  it("无容器时仍可进入设置，侧栏只提示暂无关注项目", () => {
    const html = renderSidebar([]);
    expect(html).toContain('href="/settings"');
    expect(html).toContain("暂无关注项目");
    expect(html).not.toContain("暂无清单");
  });

  it("侧栏保留新建项目，清单新建由设置页承接", () => {
    const html = renderSidebar([project(1, "list", { name: "工作事务" })]);
    expect(html).toContain('aria-label="新建项目"');
    expect(html).not.toContain('aria-label="新建清单"');
  });
});
