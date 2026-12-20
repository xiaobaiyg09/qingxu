import { describe, expect, it } from "vitest";
import { blockTriggerAction, serializeBlocks } from "../../web/src/lib/inlineEditor";

// feat-005 S-03：内联编辑器的块级触发与序列化逻辑（纯函数部分）
describe("feat-005 S-03 块级触发判定", () => {
  it("`## ` 触发 h4（# → h3, ## → h4, ### → h5, #### → h6）", () => {
    expect(blockTriggerAction("## ")).toBe("h4");
    expect(blockTriggerAction("# ")).toBe("h3");
    expect(blockTriggerAction("### ")).toBe("h5");
    expect(blockTriggerAction("#### ")).toBe("h6");
    expect(blockTriggerAction("##### ")).toBeNull(); // 超出支持层级
  });

  it("`- ` / `* ` / `+ ` 触发 ul", () => {
    expect(blockTriggerAction("- ")).toBe("ul");
    expect(blockTriggerAction("* ")).toBe("ul");
    expect(blockTriggerAction("+ ")).toBe("ul");
  });

  it("`1. ` 触发 ol", () => {
    expect(blockTriggerAction("1. ")).toBe("ol");
  });

  it("`> ` 触发引用", () => {
    expect(blockTriggerAction("> ")).toBe("blockquote");
  });

  it("非触发文本返回 null", () => {
    expect(blockTriggerAction("普通文字")).toBeNull();
    expect(blockTriggerAction("##没有空格")).toBeNull();
    expect(blockTriggerAction("-没有空格")).toBeNull();
    expect(blockTriggerAction("")).toBeNull();
    expect(blockTriggerAction("## ")).toBe("h4");
    expect(blockTriggerAction("  - ")).toBeNull(); // 前导空格不触发
  });

  it("含 NBSP 的触发文本仍生效（contenteditable 空格）", () => {
    expect(blockTriggerAction("## ")).toBe("h4");
    expect(blockTriggerAction("- ")).toBe("ul");
  });
});

describe("feat-005 S-03 块结构序列化回 Markdown", () => {
  // serializeBlocks 接收简化的块描述，映射自 DOM 结构
  interface Block { type: string; text: string }

  it("标题序列化为 # 前缀", () => {
    const md = serializeBlocks([
      { type: "h4", text: "三条主线" },
    ] as Block[]);
    expect(md).toBe("## 三条主线");
  });

  it("段落序列化为纯文本", () => {
    const md = serializeBlocks([{ type: "p", text: "普通段落" }] as Block[]);
    expect(md).toBe("普通段落");
  });

  it("ul 的每个 li 序列化为 - ", () => {
    const md = serializeBlocks([
      { type: "ul", text: "第一项\n第二项" },
    ] as Block[]);
    expect(md).toBe("- 第一项\n- 第二项");
  });

  it("ol 的 li 序列化为 1. 2. ", () => {
    const md = serializeBlocks([
      { type: "ol", text: "一\n二\n三" },
    ] as Block[]);
    expect(md).toBe("1. 一\n2. 二\n3. 三");
  });

  it("blockquote 序列化为 > ", () => {
    const md = serializeBlocks([{ type: "blockquote", text: "引用的话" }] as Block[]);
    expect(md).toBe("> 引用的话");
  });

  it("多个块按顺序换行连接；跳过空段落", () => {
    const md = serializeBlocks([
      { type: "h4", text: "标题" },
      { type: "p", text: "" },
      { type: "p", text: "内容" },
    ] as Block[]);
    expect(md).toBe("## 标题\n内容");
  });

  it("行内语法保留原样（粗体/代码标记不解析，交给渲染器）", () => {
    const md = serializeBlocks([{ type: "p", text: "加粗**重点**与`代码`" }] as Block[]);
    expect(md).toBe("加粗**重点**与`代码`");
  });

  it("空输入返回空字符串", () => {
    expect(serializeBlocks([] as Block[])).toBe("");
  });
});
