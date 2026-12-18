import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProjectThemePicker } from "../web/src/components/ProjectAppearance";
import { ProjectCreateForm } from "../web/src/components/ProjectCreateForm";

describe("feat-004 外观控件", () => {
  it("主题是单选，已有中性色能定位到所在色板，无多选/模式/滑杆控件", () => {
    const html = renderToStaticMarkup(React.createElement(ProjectThemePicker, { value: "#000000", onChange: () => {} }));
    expect(html).toContain("中性色");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="无颜色"');
    expect(html).not.toMatch(/type="range"|添加颜色|跟随系统/);
  });
  it("创建表单空名称禁用提交，具备取消入口且不把主题当弹窗", () => {
    const html = renderToStaticMarkup(React.createElement(ProjectCreateForm, { onCreated: () => {} }));
    expect(html).toMatch(/type="submit"[^>]*disabled/);
    expect(html).toContain("取消");
    expect(html).not.toContain('role="dialog"');
  });
});
