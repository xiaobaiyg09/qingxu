import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { SettingsView } from "../web/src/views/SettingsView";

describe("设置分类导航", () => {
  const render = (url: string) => renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [url] }, React.createElement(SettingsView, { projects: [], tags: [], onChanged: () => {}, onTagsChanged: () => {} })));
  it("默认进入清单，标签通过独立链接访问而非同时铺开", () => {
    const html = render("/settings");
    expect(html).toContain('aria-label="设置分类"');
    expect(html).toContain('href="/settings?section=tags"');
    expect(html).toMatch(/id="settings-tags"[^>]*hidden=""/);
    expect(html).not.toMatch(/id="settings-lists"[^>]*hidden=""/);
  });
  it("直接打开标签分类时只展示标签管理，两个分类仍可到达", () => {
    const html = render("/settings?section=tags");
    expect(html).toMatch(/id="settings-lists"[^>]*hidden=""/);
    expect(html).not.toMatch(/id="settings-tags"[^>]*hidden=""/);
    expect(html).toContain('href="/settings?section=lists"');
    expect(html).toContain("新建标签");
  });
});
