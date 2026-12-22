import { describe, expect, it } from "vitest";
import { syncCalendarEventElement } from "../web/src/components/calendar/CalendarEventContent";

describe("feat-002 日历事件归属颜色", () => {
  it("项目变化后用新主题色覆盖事件元素上的旧主题色", () => {
    const styles = new Map([["--calendar-event-color", "#0cce9c"]]);
    const attributes = new Map<string, string>();
    const eventElement = {
      style: { setProperty: (name: string, value: string) => styles.set(name, value) },
      setAttribute: (name: string, value: string) => attributes.set(name, value),
      title: "",
    };
    const content = { closest: (selector: string) => selector === ".fc-event" ? eventElement : null };

    syncCalendarEventElement(
      content as unknown as HTMLElement,
      "#4772fa",
      "测试，15:00–15:30，测试，未完成",
    );

    expect(styles.get("--calendar-event-color")).toBe("#4772fa");
    expect(attributes.get("aria-label")).toContain("测试，未完成");
    expect(eventElement.title).toContain("测试，未完成");
  });
});
