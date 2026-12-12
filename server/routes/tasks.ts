import { FastifyInstance } from "fastify";
import type Database from "better-sqlite3";

// 任务 CRUD。project_id 可空（空=收件箱）。删除父任务级联删除子任务（PRD R18）。
export function registerTaskRoutes(app: FastifyInstance, db: Database.Database): void {
  const now = () => new Date().toISOString();

  app.get("/api/tasks", async () => {
    return db.prepare("SELECT * FROM tasks ORDER BY created_at DESC").all();
  });

  app.get("/api/tasks/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = db.prepare("SELECT * FROM tasks WHERE id=?").get(id);
    if (!row) return reply.code(404).send({ error: "not found" });
    return row;
  });

  // 父任务子进度：已完成子任务数/子任务总数（PRD R16）
  app.get("/api/tasks/:id/progress", async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = db.prepare("SELECT * FROM tasks WHERE id=?").get(id);
    if (!row) return reply.code(404).send({ error: "not found" });
    const done = (db.prepare("SELECT COUNT(*) c FROM tasks WHERE parent_id=? AND status='done'").get(id) as { c: number }).c;
    const total = (db.prepare("SELECT COUNT(*) c FROM tasks WHERE parent_id=?").get(id) as { c: number }).c;
    return { done, total };
  });

  app.post("/api/tasks", async (req, reply) => {
    const { title, project_id, status, priority, due_date, notes, parent_id, sort_order } = req.body as {
      title?: string;
      project_id?: number | null;
      status?: string;
      priority?: string;
      due_date?: string;
      notes?: string;
      parent_id?: number | null;
      sort_order?: number | null;
    };
    if (!title) return reply.code(400).send({ error: "title is required" });
    const ts = now();
    const info = db
      .prepare(
        `INSERT INTO tasks(title, project_id, status, priority, due_date, notes, parent_id, sort_order, created_at, updated_at)
         VALUES(?,?,?,?,?,?,?,?,?,?)`
      )
      .run(
        title,
        project_id ?? null,
        status ?? "todo",
        priority ?? "none",
        due_date ?? null,
        notes ?? null,
        parent_id ?? null,
        sort_order ?? null,
        ts,
        ts
      );
    return reply.code(201).send(db.prepare("SELECT * FROM tasks WHERE id=?").get(info.lastInsertRowid));
  });

  app.patch("/api/tasks/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = db.prepare("SELECT * FROM tasks WHERE id=?").get(id);
    if (!existing) return reply.code(404).send({ error: "not found" });

    const body = req.body as Record<string, unknown>;
    const fields: string[] = [];
    const values: unknown[] = [];
    const allowed = ["title", "project_id", "status", "priority", "due_date", "notes", "parent_id", "sort_order"];
    for (const key of allowed) {
      if (key in body) {
        fields.push(`${key}=?`);
        values.push(body[key] ?? null);
      }
    }
    // 状态流转联动 completed_at（PRD R2）：done 写入时间，撤销清空
    if ("status" in body) {
      fields.push("completed_at=?");
      values.push(body.status === "done" ? now() : null);
    }
    fields.push("updated_at=?");
    values.push(now());
    values.push(id);
    db.prepare(`UPDATE tasks SET ${fields.join(",")} WHERE id=?`).run(...values);
    return db.prepare("SELECT * FROM tasks WHERE id=?").get(id);
  });

  app.delete("/api/tasks/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = db.prepare("SELECT * FROM tasks WHERE id=?").get(id);
    if (!existing) return reply.code(404).send({ error: "not found" });

    db.prepare("DELETE FROM tasks WHERE parent_id=?").run(id);
    db.prepare("DELETE FROM tasks WHERE id=?").run(id);
    return reply.code(204).send();
  });
}
