import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskRow } from "../web/src/components/TaskRow";
import type { Task, GtdState } from "../web/src/types";

describe("任务行直接展示 GTD 去向", () => {
  for (const [state, label] of [["inbox", "收集箱"], ["action", "行动"], ["waiting", "等待"], ["reference", "参考"], ["someday", "将来也许"]]) {
    it(label + "在每一行可见，支持从标签选择其他去向", () => {
      const task = { title: "测试事项", gtd_state: state as GtdState, status: "todo", priority: "none" } as Task;
      const html = renderToStaticMarkup(React.createElement(TaskRow, { task, onOpen() {}, onToggle() {}, onGtdStateChange: async () => {} }));
      expect(html).toContain('aria-label="更改任务去向：测试事项"');
      expect(html).toContain('value="' + state + '" selected="">' + label);
      expect(html.match(/<option /g)).toHaveLength(5);
    });
  }
});
