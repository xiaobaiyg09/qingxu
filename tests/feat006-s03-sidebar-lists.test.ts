import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { Sidebar } from "../web/src/components/Sidebar";
import type { Project, Tag, Task } from "../web/src/types";

// feat-006 S-03：侧栏清单分区（PRD C1/C4/C5）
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

describe("feat-006 S-03 侧栏清单分区", () => {
  it("AC-1：清单分区位于智能清单与项目区之间，清单行无星标无警示", () => {
    const html = renderSidebar([
      project(1, "list", { name: "工作事务" }),
      project(2, "list", { name: "生活事务" }),
      project(3, "project", { name: "某项目", pinned: 1, stuck: true }),
    ]);
    const listSection = html.indexOf("清单");
    const projectSection = html.indexOf("全部项目");
    const tagSection = html.indexOf("标签");
    expect(listSection).toBeGreaterThan(-1);
    expect(listSection).toBeLessThan(projectSection);
    expect(projectSection).toBeLessThan(tagSection);
    // 清单行存在且链接到 /list/:id
    expect(html).toContain('href="/list/1"');
    expect(html).toContain("工作事务");
    expect(html).toContain("生活事务");
  });

  it("AC-6：关注项目过滤排除清单（即使清单 stuck/pinned 伪造为真）", () => {
    const html = renderSidebar([
      project(1, "list", { name: "伪卡住清单", stuck: true, pinned: 1 } as Partial<Project>),
      project(2, "project", { name: "真关注项目", pinned: 1 }),
    ]);
    // 清单链接到 /list/1，不应出现在关注项目区（关注区渲染 /project/:id 链接）
    expect(html).toContain('href="/list/1"');
    expect(html).not.toContain('href="/project/1"');
    expect(html).toContain("真关注项目");
  });

  it("AC-7：无清单时分区显示空态提示", () => {
    const html = renderSidebar([]);
    expect(html).toContain("暂无清单");
  });

  it("AC-1b：清单分区标题旁有新建入口", () => {
    const html = renderSidebar([project(1, "list", { name: "工作事务" })]);
    expect(html).toContain('aria-label="新建清单"');
  });
});
