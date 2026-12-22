import { describe, expect, it } from "vitest";
import { placeTaskDatePicker } from "../web/src/calendar/popoverPosition";

describe("任务日期面板视口避让", () => {
  it("右下角的触发按钮向左、向上展开，面板完整留在窗口内", () => {
    expect(placeTaskDatePicker({ left: 740, top: 470, width: 50, height: 30 }, { width: 800, height: 600 }, { width: 320, height: 430 })).toEqual({ left: 468, top: 32 });
  });
  it("窄屏短窗口使用受限尺寸，留出四周安全边距", () => {
    expect(placeTaskDatePicker({ left: 290, top: 160, width: 70, height: 30 }, { width: 390, height: 320 }, { width: 366, height: 296 })).toEqual({ left: 12, top: 12 });
  });
  it("有足够空间时紧贴触发按钮下方", () => {
    expect(placeTaskDatePicker({ left: 300, top: 50, width: 90, height: 30 }, { width: 1200, height: 800 }, { width: 320, height: 430 })).toEqual({ left: 300, top: 88 });
  });
});
