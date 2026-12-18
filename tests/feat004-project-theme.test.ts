import { describe, expect, it } from "vitest";
import { projectTheme } from "../web/src/projectTheme";

describe("feat-004 S-02 项目底色与可读文字", () => {
  it("无颜色恢复薄荷默认，黑白底色分别使用白字和深字", () => {
    expect(projectTheme(null)["--space-color"]).toBe("#90C9C2");
    expect(projectTheme("#000000")["--space-text"]).toBe("#FFFFFF");
    expect(projectTheme("#FFFFFF")["--space-text"]).toBe("#111111");
    expect(projectTheme("#8E4EC6")["--space-text"]).toBe("#FFFFFF");
  });
});
