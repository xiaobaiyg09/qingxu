// feat-005 S-01：轻量 Markdown 渲染器（零外部依赖，宪章约束不引入第三方库）。
// 安全规则（PRD R63）：先做 HTML 转义再解析语法；链接仅允许 http/https 协议。

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderInline(t: string): string {
  return t
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    );
}

export function renderMarkdown(src: string): string {
  if (!src) return "";
  const lines = escapeHtml(src).split("\n");
  const out: string[] = [];
  let inList: "ul" | "ol" | null = null;

  const closeList = () => {
    if (inList) {
      out.push(`</${inList}>`);
      inList = null;
    }
  };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    let m: RegExpExecArray | null;

    if (!line.trim()) {
      closeList();
      continue;
    }

    if ((m = /^(#{1,4})\s+(.*)$/.exec(line))) {
      closeList();
      const lvl = Math.min(m[1].length + 2, 6); // # → h3，避免压过页面标题
      out.push(`<h${lvl}>${renderInline(m[2])}</h${lvl}>`);
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      closeList();
      out.push("<hr>");
      continue;
    }

    if ((m = /^&gt;\s?(.*)$/.exec(line))) {
      closeList();
      out.push(`<blockquote>${renderInline(m[1])}</blockquote>`);
      continue;
    }

    if ((m = /^[-*+]\s+(.*)$/.exec(line))) {
      if (inList !== "ul") {
        closeList();
        out.push("<ul>");
        inList = "ul";
      }
      out.push(`<li>${renderInline(m[1])}</li>`);
      continue;
    }

    if ((m = /^\d+\.\s+(.*)$/.exec(line))) {
      if (inList !== "ol") {
        closeList();
        out.push("<ol>");
        inList = "ol";
      }
      out.push(`<li>${renderInline(m[1])}</li>`);
      continue;
    }

    closeList();
    out.push(`<p>${renderInline(line)}</p>`);
  }

  closeList();
  return out.join("");
}
