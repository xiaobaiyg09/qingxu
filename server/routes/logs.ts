import { FastifyInstance } from "fastify";
import type Database from "better-sqlite3";

// 项目进展记录（活动日志，PRD R13）。
export function registerLogRoutes(app: FastifyInstance, db: Database.Database): void {
  const now = () => new Date().toISOString();
  const today = () => {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  };

  app.get("/api/projects/:id/progress-logs", async (req) => {
    const { id } = req.params as { id: string };
    return db.prepare("SELECT * FROM progress_logs WHERE project_id=? ORDER BY date DESC, id DESC").all(id);
  });

  app.post("/api/projects/:id/progress-logs", async (req, reply) => {
    const { id } = req.params as { id: string };
    const { content, date } = req.body as { content?: string; date?: string };
    const project = db.prepare("SELECT * FROM projects WHERE id=?").get(id);
    if (!project) return reply.code(404).send({ error: "not found" });
    if (!content) return reply.code(400).send({ error: "content is required" });
    const info = db
      .prepare("INSERT INTO progress_logs(project_id, content, date, created_at) VALUES(?,?,?,?)")
      .run(id, content, date ?? today(), now());
    return reply.code(201).send(db.prepare("SELECT * FROM progress_logs WHERE id=?").get(info.lastInsertRowid));
  });
}
