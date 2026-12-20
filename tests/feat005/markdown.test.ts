import { describe, expect, it } from "vitest";
import { renderMarkdown } from "../../web/src/lib/markdown";

// feat-005 S-01 AC-3/AC-4/AC-5：Markdown 渲染安全与语法
describe("feat-005 S-01 Markdown 渲染", () => {
  it("AC-5：标题渲染为 h3-h6，不显示 # 字符", () => {
    expect(renderMarkdown("## 标题")).toContain("<h4>标题</h4>");
    expect(renderMarkdown("# 大标题")).toContain("<h3>大标题</h3>");
    expect(renderMarkdown("### 三级")).toContain("<h5>三级</h5>");
    expect(renderMarkdown("## 标题")).not.toContain("#");
  });

  it("AC-5：列表渲染为 ul/ol", () => {
    const ul = renderMarkdown("- 第一\n- 第二");
    expect(ul).toContain("<ul>");
    expect(ul).toContain("<li>第一</li>");
    expect(ul).toContain("<li>第二</li>");
    const ol = renderMarkdown("1. 一\n2. 二");
    expect(ol).toContain("<ol>");
    expect(ol).toContain("<li>一</li>");
  });

  it("AC-5：粗体、斜体、行内代码、引用、分隔线", () => {
    expect(renderMarkdown("**粗体**")).toContain("<strong>粗体</strong>");
    expect(renderMarkdown("*斜体*")).toContain("<em>斜体</em>");
    expect(renderMarkdown("`代码`")).toContain("<code>代码</code>");
    expect(renderMarkdown("> 引用")).toContain("<blockquote>引用</blockquote>");
    expect(renderMarkdown("---")).toContain("<hr>");
  });

  it("AC-5：行内语法组合", () => {
    const out = renderMarkdown("混合**加粗**与`代码`文本");
    expect(out).toContain("<strong>加粗</strong>");
    expect(out).toContain("<code>代码</code>");
  });

  it("AC-3：HTML 被转义，脚本不执行", () => {
    const out = renderMarkdown("<script>alert(1)</script>");
    expect(out).not.toContain("<script");
    expect(out).toContain("&lt;script&gt;");
    const img = renderMarkdown('<img src=x onerror="alert(1)">');
    expect(img).not.toContain("<img");
    expect(img).toContain("&lt;img");
  });

  it("AC-4：仅 http/https 链接可点击，javascript: 协议被拒绝", () => {
    const ok = renderMarkdown("[站点](https://example.com)");
    expect(ok).toContain('<a href="https://example.com"');
    const js = renderMarkdown("[点我](javascript:alert(1))");
    expect(js).not.toContain('<a href="javascript:');
    expect(js).not.toMatch(/<a /);
    const data = renderMarkdown("[x](data:text/html,hi)");
    expect(data).not.toMatch(/<a /);
  });

  it("空输入返回空字符串", () => {
    expect(renderMarkdown("")).toBe("");
    expect(renderMarkdown(null as unknown as string)).toBe("");
  });
});
