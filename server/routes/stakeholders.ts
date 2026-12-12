import { FastifyInstance } from "fastify";
import type Database from "better-sqlite3";

// 干系人 + 沟通记录（PRD R11/R12/R19）。
export function registerStakeholderRoutes(app: FastifyInstance, db: Database.Database): void {
  const now = () => new Date().toISOString();
  const today = () => {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  };

  app.get("/api/projects/:id/stakeholders", async (req) => {
    const { id } = req.params as { id: string };
    return db.prepare("SELECT * FROM stakeholders WHERE project_id=? ORDER BY created_at").all(id);
  });

  app.post("/api/stakeholders", async (req, reply) => {
    const { project_id, name, role, influence, expectation } = req.body as {
      project_id?: number;
      name?: string;
      role?: string;
      influence?: string;
      expectation?: string;
    };
    if (!project_id || !name) return reply.code(400).send({ error: "project_id and name are required" });
    const info = db
      .prepare("INSERT INTO stakeholders(project_id, name, role, influence, expectation, created_at) VALUES(?,?,?,?,?,?)")
      .run(project_id, name, role ?? null, influence ?? "medium", expectation ?? null, now());
    return reply.code(201).send(db.prepare("SELECT * FROM stakeholders WHERE id=?").get(info.lastInsertRowid));
  });

  app.delete("/api/stakeholders/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = db.prepare("SELECT * FROM stakeholders WHERE id=?").get(id);
    if (!existing) return reply.code(404).send({ error: "not found" });
    db.prepare("DELETE FROM communication_logs WHERE stakeholder_id=?").run(id);
    db.prepare("DELETE FROM stakeholders WHERE id=?").run(id);
    return reply.code(204).send();
  });

  app.post("/api/stakeholders/:id/communications", async (req, reply) => {
    const { id } = req.params as { id: string };
    const { content, date } = req.body as { content?: string; date?: string };
    const existing = db.prepare("SELECT * FROM stakeholders WHERE id=?").get(id);
    if (!existing) return reply.code(404).send({ error: "not found" });
    if (!content) return reply.code(400).send({ error: "content is required" });
    const info = db
      .prepare("INSERT INTO communication_logs(stakeholder_id, content, date, created_at) VALUES(?,?,?,?)")
      .run(id, content, date ?? today(), now());
    return reply.code(201).send(db.prepare("SELECT * FROM communication_logs WHERE id=?").get(info.lastInsertRowid));
  });

  app.get("/api/stakeholders/:id/communications", async (req) => {
    const { id } = req.params as { id: string };
    return db.prepare("SELECT * FROM communication_logs WHERE stakeholder_id=? ORDER BY date DESC, id DESC").all(id);
  });
}
