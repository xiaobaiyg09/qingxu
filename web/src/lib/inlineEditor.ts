// feat-005 S-03：内联 Markdown 编辑器的纯逻辑部分。
// DOM 交互（光标、contenteditable 事件）在 MarkdownEditor.tsx 中，此处只放可独立测试的规则。

// 块级触发：输入的块文本正好是触发符 + 空格时返回目标块类型。
// # → h3（避免压过页面标题），## → h4，### → h5，#### → h6。
export function blockTriggerAction(text: string): string | null {
  const normalized = text.replace(/ /g, " ");
  let m: RegExpExecArray | null;

  if ((m = /^(#{1,4})\s$/.exec(normalized))) {
    return `h${Math.min(m[1].length + 2, 6)}`;
  }
  if (/^[-*+]\s$/.test(normalized)) return "ul";
  if (/^\d+\.\s$/.test(normalized)) return "ol";
  if (/^>\s$/.test(normalized)) return "blockquote";
  return null;
}

// 简化的块描述——由 MarkdownEditor 从 contenteditable DOM 映射而来。
export interface EditorBlock {
  type: string; // "h3" | "h4" | "h5" | "h6" | "p" | "ul" | "ol" | "blockquote"
  text: string; // 段落文本；ul/ol 时为各 li 以 \n 连接
}

const HEADING_PREFIX: Record<string, string> = {
  h3: "#",
  h4: "##",
  h5: "###",
  h6: "####",
};

// 把块结构序列化回 Markdown 源码（PRD R62 往返一致）。
export function serializeBlocks(blocks: EditorBlock[]): string {
  const lines: string[] = [];

  for (const block of blocks) {
    const text = block.text.replace(/ /g, " ").trim();
    if (block.type in HEADING_PREFIX) {
      if (text) lines.push(`${HEADING_PREFIX[block.type]} ${text}`);
      continue;
    }
    if (block.type === "ul" || block.type === "ol") {
      const items = text.split("\n").map((s) => s.trim()).filter(Boolean);
      items.forEach((item, i) => {
        lines.push(block.type === "ul" ? `- ${item}` : `${i + 1}. ${item}`);
      });
      continue;
    }
    if (block.type === "blockquote") {
      if (text) lines.push(`> ${text}`);
      continue;
    }
    // p 与未知类型
    if (text) lines.push(text);
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
