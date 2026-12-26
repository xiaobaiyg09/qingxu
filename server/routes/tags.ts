import { FastifyInstance } from "fastify";
import type Database from "better-sqlite3";

// 标签 + 任务-标签关联（PRD 数据契约 5.2/5.3，规则 R20）。
export function registerTagRoutes(app: FastifyInstance, db: Database.Database): void {
  app.get("/api/tags", async () => {
    return db.prepare("SELECT * FROM tags ORDER BY name").all();
  });

  app.post("/api/tags", async (req, reply) => {
    const { name } = req.body as { name?: string };
    if (!name) return reply.code(400).send({ error: "name is required" });
    // 同名复用（数据契约 5.2 标签全局唯一）
    const existing = db.prepare("SELECT * FROM tags WHERE name=?").get(name);
    if (existing) return reply.code(200).send(existing);
    const info = db.prepare("INSERT INTO tags(name) VALUES(?)").run(name);
    return reply.code(201).send(db.prepare("SELECT * FROM tags WHERE id=?").get(info.lastInsertRowid));
  });

  app.patch("/api/tags/:id", async (req, reply) => {
    const {id} = req.params as {id:string};
    const {name} = req.body as {name?:unknown};
    if(typeof name !== "string" || !name.trim()) return reply.code(400).send({error:"标签名称不能为空"});
    if(!db.prepare("SELECT id FROM tags WHERE id=?").get(id)) return reply.code(404).send({error:"标签不存在"});
    if(db.prepare("SELECT id FROM tags WHERE name=? AND id!=?").get(name.trim(),id)) return reply.code(409).send({error:"标签名称已存在"});
    db.prepare("UPDATE tags SET name=? WHERE id=?").run(name.trim(),id);
    return db.prepare("SELECT * FROM tags WHERE id=?").get(id);
  });

  app.delete("/api/tags/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = db.prepare("SELECT * FROM tags WHERE id=?").get(id);
    if (!existing) return reply.code(404).send({ error: "not found" });
    db.prepare("DELETE FROM task_tags WHERE tag_id=?").run(id);
    db.prepare("DELETE FROM tags WHERE id=?").run(id);
    return reply.code(204).send();
  });

  // 设置任务的标签集合（替换式）
  app.put("/api/tasks/:id/tags", async (req, reply) => {
    const { id } = req.params as { id: string };
    const { tag_ids } = req.body as { tag_ids?: number[] };
    const task = db.prepare("SELECT * FROM tasks WHERE id=?").get(id);
    if (!task) return reply.code(404).send({ error: "not found" });
    db.prepare("DELETE FROM task_tags WHERE task_id=?").run(id);
    if (Array.isArray(tag_ids)) {
      const ins = db.prepare("INSERT INTO task_tags(task_id, tag_id) VALUES(?,?)");
      for (const tagId of tag_ids) ins.run(id, tagId);
    }
    return { task_id: Number(id), tag_ids: tag_ids ?? [] };
  });

  // 查询任务的标签
  app.get("/api/tasks/:id/tags", async (req) => {
    const { id } = req.params as { id: string };
    return db
      .prepare("SELECT t.* FROM tags t JOIN task_tags tt ON t.id=tt.tag_id WHERE tt.task_id=? ORDER BY t.name")
      .all(id);
  });
}
