import { describe, it, expect, beforeEach } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";

describe("S-05 标签（多对多）", () => {
  let db: Database.Database;
  let app: ReturnType<typeof buildApp>;

  beforeEach(() => {
    db = new Database(":memory:");
    initDb(db);
    app = buildApp(db);
  });

  async function createTask(title: string) {
    const res = await app.inject({ method: "POST", url: "/api/tasks", payload: { title } });
    return res.json();
  }
  async function createTag(name: string) {
    const res = await app.inject({ method: "POST", url: "/api/tags", payload: { name } });
    return res.json();
  }

  it("AC-1：任务打多个标签写入关联", async () => {
    const t = await createTask("任务");
    const tagA = await createTag("工作");
    const tagB = await createTag("重要");
    const res = await app.inject({
      method: "PUT",
      url: `/api/tasks/${t.id}/tags`,
      payload: { tag_ids: [tagA.id, tagB.id] },
    });
    expect(res.statusCode).toBe(200);
    const count = (db.prepare("SELECT COUNT(*) c FROM task_tags WHERE task_id=?").get(t.id) as { c: number }).c;
    expect(count).toBe(2);
  });

  it("AC-2：删除标签仅解除关联不删任务", async () => {
    const t = await createTask("任务");
    const tag = await createTag("标签");
    await app.inject({
      method: "PUT",
      url: `/api/tasks/${t.id}/tags`,
      payload: { tag_ids: [tag.id] },
    });
    const res = await app.inject({ method: "DELETE", url: `/api/tags/${tag.id}` });
    expect(res.statusCode).toBe(204);
    const taskExists = db.prepare("SELECT COUNT(*) c FROM tasks WHERE id=?").get(t.id) as { c: number };
    const linkCount = (db.prepare("SELECT COUNT(*) c FROM task_tags WHERE tag_id=?").get(tag.id) as { c: number }).c;
    expect(taskExists.c).toBe(1);
    expect(linkCount).toBe(0);
  });

  it("AC-3：同名标签复用不重复建", async () => {
    const tag1 = await createTag("工作");
    const tag2 = await createTag("工作");
    expect(tag2.id).toBe(tag1.id);
    const count = (db.prepare("SELECT COUNT(*) c FROM tags WHERE name='工作'").get() as { c: number }).c;
    expect(count).toBe(1);
  });

  it("AC-4：解绑标签用空集合覆盖，不删除标签本身", async () => {
    const t = await createTask("任务");
    const tag = await createTag("订单");
    await app.inject({
      method: "PUT",
      url: `/api/tasks/${t.id}/tags`,
      payload: { tag_ids: [tag.id] },
    });
    const res = await app.inject({
      method: "PUT",
      url: `/api/tasks/${t.id}/tags`,
      payload: { tag_ids: [] },
    });
    expect(res.statusCode).toBe(200);
    const linkCount = (db.prepare("SELECT COUNT(*) c FROM task_tags WHERE task_id=?").get(t.id) as { c: number }).c;
    const tagExists = (db.prepare("SELECT COUNT(*) c FROM tags WHERE id=?").get(tag.id) as { c: number }).c;
    expect(linkCount).toBe(0);
    expect(tagExists).toBe(1);
  });

  it("AC-5：按标签查询只返回关联的顶层任务并保留已完成任务", async () => {
    const tagged = await createTask("已完成的订单任务");
    const other = await createTask("其他任务");
    const child = await createTask("订单子任务");
    db.prepare("UPDATE tasks SET status='done', parent_id=? WHERE id=?").run(tagged.id, child.id);
    db.prepare("UPDATE tasks SET status='done' WHERE id=?").run(tagged.id);
    const tag = await createTag("订单");
    for (const task of [tagged, child]) {
      await app.inject({
        method: "PUT",
        url: `/api/tasks/${task.id}/tags`,
        payload: { tag_ids: [tag.id] },
      });
    }

    const res = await app.inject({ method: "GET", url: `/api/tasks?tag_id=${tag.id}` });
    expect(res.statusCode).toBe(200);
    expect(res.json().map((task: { id: number }) => task.id)).toEqual([tagged.id]);
    expect(other.id).not.toBe(tagged.id);
  });
});
