import type { FastifyInstance } from "fastify";
import type Database from "better-sqlite3";

const LIMIT = 30;
export function registerProjectGroupRoutes(app: FastifyInstance, db: Database.Database): void {
  app.get("/api/project-groups", async () => db.prepare("SELECT * FROM project_groups ORDER BY sort_order, id").all());
  app.post("/api/project-groups", async (req, reply) => {
    const name = (req.body as { name?: unknown })?.name;
    if (typeof name !== "string" || !name.trim() || name.trim().length > LIMIT) return reply.code(400).send({ error: "invalid group name" });
    try {
      const result = db.prepare("INSERT INTO project_groups(name, sort_order) VALUES(?, COALESCE((SELECT MAX(sort_order)+1 FROM project_groups),0))").run(name.trim());
      return reply.code(201).send(db.prepare("SELECT * FROM project_groups WHERE id=?").get(result.lastInsertRowid));
    } catch { return reply.code(409).send({ error: "group name already exists" }); }
  });
  app.patch("/api/project-groups/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = req.body as { name?: unknown; sort_order?: unknown };
    if (body.name !== undefined && (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > LIMIT)) return reply.code(400).send({ error: "invalid group name" });
    if (body.sort_order !== undefined && (!Number.isInteger(body.sort_order) || (body.sort_order as number) < 0)) return reply.code(400).send({ error: "invalid sort_order" });
    try {
      if (body.name !== undefined) db.prepare("UPDATE project_groups SET name=? WHERE id=?").run(body.name.trim(), id);
      if (body.sort_order !== undefined) db.prepare("UPDATE project_groups SET sort_order=? WHERE id=?").run(body.sort_order, id);
    } catch { return reply.code(409).send({ error: "group name already exists" }); }
    const row = db.prepare("SELECT * FROM project_groups WHERE id=?").get(id);
    if (!row) return reply.code(404).send({ error: "not found" });
    return row;
  });
  app.delete("/api/project-groups/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const remove = db.transaction(() => { db.prepare("UPDATE projects SET group_id=NULL WHERE group_id=?").run(id); return db.prepare("DELETE FROM project_groups WHERE id=?").run(id).changes; });
    if (!remove()) return reply.code(404).send({ error: "not found" });
    return reply.code(204).send();
  });
}
