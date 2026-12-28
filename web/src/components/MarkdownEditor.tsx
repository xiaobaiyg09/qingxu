import { useCallback, useEffect, useRef, useState } from "react";
import { renderMarkdown } from "../lib/markdown";
import { blockTriggerAction, serializeBlocks, type EditorBlock } from "../lib/inlineEditor";

// feat-005 S-03：内联 Markdown 编辑器（contenteditable，输入即成型）。
// 规则来源：PRD R62（触发转换、IME、往返一致）。

const BLOCK_SELECTOR = "p, h3, h4, h5, h6, ul, ol, li, blockquote, div";

function isBlock(el: Element): el is HTMLElement {
  return /^(P|DIV|H3|H4|H5|H6|UL|OL|LI|BLOCKQUOTE)$/.test(el.tagName);
}

function blockTypeOf(el: Element): string {
  return el.tagName.toLowerCase();
}

// 从 contenteditable DOM 读出块结构
function readBlocks(root: HTMLElement): EditorBlock[] {
  const blocks: EditorBlock[] = [];

  Array.from(root.childNodes).forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.nodeValue ?? "").trim();
      if (text) blocks.push({ type: "p", text });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const type = blockTypeOf(el);
    if (type === "ul" || type === "ol") {
      const items = Array.from(el.children)
        .filter((c) => c.tagName === "LI")
        .map((li) => (li.textContent ?? "").trim())
        .filter(Boolean);
      blocks.push({ type, text: items.join("\n") });
      return;
    }
    if (type === "br" || type === "hr") return;
    const text = (el.textContent ?? "").trim();
    if (text) blocks.push({ type: type === "div" ? "p" : type, text });
  });

  return blocks;
}

// 把光标所在位置的裸文本包成块（用于空编辑器直接输入的场景）
function ensureBlockAtCaret(root: HTMLElement): HTMLElement | null {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const startNode = sel.getRangeAt(0).startContainer;

  // 已经在块内：向上找
  let node: Node | null = startNode;
  while (node && node !== root) {
    if (node.nodeType === Node.ELEMENT_NODE && isBlock(node as Element)) {
      return node as HTMLElement;
    }
    node = node.parentNode;
  }

  // 光标在根层：把裸文本包成 p
  let wrapped: HTMLElement | null = null;
  Array.from(root.childNodes).forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      if (!(child.nodeValue ?? "").trim()) {
        child.remove();
        return;
      }
      const p = document.createElement("p");
      child.replaceWith(p);
      p.appendChild(child);
      if (child === startNode) wrapped = p;
    } else if (child.nodeType === Node.ELEMENT_NODE && !isBlock(child as Element)) {
      const p = document.createElement("p");
      child.replaceWith(p);
      p.appendChild(child);
    }
  });

  if (wrapped) {
    const r = document.createRange();
    r.selectNodeContents(wrapped);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
    return wrapped;
  }
  return null;
}

function placeCaretAtStart(el: HTMLElement) {
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(true);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(r);
}

// 失焦时把行内语法（**x**、`c`）就地渲染为元素
function renderInlineInPlace(root: HTMLElement) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let n = walker.nextNode();
  while (n) {
    textNodes.push(n as Text);
    n = walker.nextNode();
  }

  textNodes.forEach((textNode) => {
    const text = textNode.nodeValue ?? "";
    if (!/[`*]/.test(text)) return;
    const escaped = text
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const html = escaped
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
    if (html === escaped) return;
    const span = document.createElement("span");
    span.innerHTML = html;
    textNode.replaceWith(...Array.from(span.childNodes));
  });
}

export function MarkdownEditor({
  value,
  placeholder,
  onSave,
  onCancel,
  livePreview = false,
}: {
  value: string;
  placeholder: string;
  onSave: (raw: string) => void;
  onCancel: () => void;
  livePreview?: boolean;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const composingRef = useRef(false);

  // 打开时载入已有内容（渲染态），光标放到最后一个可编辑块内
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.innerHTML = renderMarkdown(value);
    const blocks = el.querySelectorAll<HTMLElement>(BLOCK_SELECTOR);
    const last = blocks[blocks.length - 1] ?? null;
    if (last) {
      // ul/ol 落在最后一个 li 内
      const target =
        (last.tagName === "UL" || last.tagName === "OL")
          ? (last.lastElementChild as HTMLElement | null) ?? last
          : last;
      placeCaretAtStart(target);
    } else {
      el.focus();
    }
  }, [value]);

  const handleInput = useCallback(() => {
    const el = editorRef.current;
    if (!el || composingRef.current) return;
    // 块级触发：光标所在块文本 == 触发符
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const block = ensureBlockAtCaret(el);
    if (!block) return;
    const action = blockTriggerAction(block.textContent ?? "");
    if (!action) return;

    // 就地转换：保留光标，文本清空（触发符消失）
    if (action === "ul" || action === "ol") {
      const parentList = block.closest(action);
      if (parentList && parentList !== block) {
        block.textContent = "";
        placeCaretAtStart(block);
        return;
      }
      const list = document.createElement(action);
      const li = document.createElement("li");
      li.innerHTML = "<br>";
      list.appendChild(li);
      block.replaceWith(list);
      placeCaretAtStart(li);
      return;
    }
    const newBlock = document.createElement(action);
    newBlock.innerHTML = "<br>";
    block.replaceWith(newBlock);
    placeCaretAtStart(newBlock);
  }, []);

  const handleEnter = useCallback((e: React.KeyboardEvent) => {
    if (composingRef.current) return;
    const el = editorRef.current;
    if (!el) return;
    e.preventDefault();

    const block = ensureBlockAtCaret(el);
    if (!block) return;

    if (block.tagName === "LI") {
      if (!(block.textContent ?? "").trim()) {
        // 空列表项 → 退出列表
        const list = block.parentElement;
        if (list) {
          const p = document.createElement("p");
          p.innerHTML = "<br>";
          const next = list.nextSibling;
          list.removeChild(block);
          if (!list.children.length) list.replaceWith(p);
          else list.parentNode?.insertBefore(p, next);
          placeCaretAtStart(p);
        }
        return;
      }
      const newLi = document.createElement("li");
      newLi.innerHTML = "<br>";
      block.parentNode?.insertBefore(newLi, block.nextSibling);
      placeCaretAtStart(newLi);
      return;
    }

    // 标题/引用后回车 → 普通段落；段落内 → 同类新块
    const tag = /^(H[3-6]|BLOCKQUOTE)$/.test(block.tagName) ? "p" : block.tagName;
    const newBlock = document.createElement(tag === "DIV" ? "p" : tag);
    newBlock.innerHTML = "<br>";
    block.parentNode?.insertBefore(newBlock, block.nextSibling);
    placeCaretAtStart(newBlock);
  }, []);

  const submit = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    renderInlineInPlace(el);
    onSave(serializeBlocks(readBlocks(el)));
  }, [onSave]);

  return (
    <div className="md-inline-wrap">
      <div
        ref={editorRef}
        className="md-inline"
        contentEditable
        role="textbox"
        aria-multiline="true"
        aria-label={placeholder}
        data-placeholder={placeholder}
        suppressContentEditableWarning
        onInput={handleInput}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
            handleEnter(e);
          }
        }}
        onCompositionStart={() => { composingRef.current = true; }}
        onCompositionEnd={() => { composingRef.current = false; }}
        onBlur={() => {
          const el = editorRef.current;
          if (el) {
            renderInlineInPlace(el);
            if (livePreview) onSave(serializeBlocks(readBlocks(el)));
          }
        }}
        onPaste={(e) => {
          e.preventDefault();
          const text = e.clipboardData.getData("text/plain");
          document.execCommand("insertText", false, text);
        }}
      />
      {!livePreview && <div className="editable-actions">
        <button type="button" className="btn btn-sm" onClick={onCancel}>取消</button>
        <button type="button" className="btn btn-sm btn-save" onClick={submit}>保存</button>
      </div>}
    </div>
  );
}
