import type { FastifyInstance } from "fastify";
import type Database from "better-sqlite3";

type ActivityInput = { content?: unknown; start_at?: unknown; end_at?: unknown; project_id?: unknown };
const localDateTime = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  const [date, time] = value.split("T");
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const parsed = new Date(year, month - 1, day, hour, minute);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day && hour <= 23 && minute <= 59;
};

export function registerActivityEntryRoutes(app: FastifyInstance, db: Database.Database): void {
  app.get("/api/activity-entries", async (request, reply) => {
    const query = request.query as { from?: string; to?: string };
    if ((query.from && !localDateTime(query.from)) || (query.to && !localDateTime(query.to))) return reply.code(400).send({ error: "时间范围格式应为 YYYY-MM-DDTHH:mm" });
    const rows = db.prepare(`SELECT a.*, p.name AS project_name FROM activity_entries a LEFT JOIN projects p ON p.id=a.project_id WHERE (? IS NULL OR a.end_at > ?) AND (? IS NULL OR a.start_at < ?) ORDER BY a.start_at DESC, a.id DESC`).all(query.from ?? null, query.from ?? null, query.to ?? null, query.to ?? null);
    return rows;
  });

  app.post("/api/activity-entries", async (request, reply) => {
    const body = request.body as ActivityInput;
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    if (!content) return reply.code(400).send({ error: "请填写记录内容", field: "content" });
    if (!localDateTime(body.start_at) || !localDateTime(body.end_at) || body.end_at <= body.start_at) return reply.code(400).send({ error: "结束时间必须晚于开始时间", field: "end_at" });
    let projectId: number | null = null;
    if (body.project_id !== undefined && body.project_id !== null && body.project_id !== "") {
      projectId = Number(body.project_id);
      if (!Number.isInteger(projectId) || !db.prepare("SELECT id FROM projects WHERE id=?").get(projectId)) return reply.code(400).send({ error: "项目不存在", field: "project_id" });
    }
    const now = new Date().toISOString();
    const result = db.prepare("INSERT INTO activity_entries(content,start_at,end_at,project_id,created_at,updated_at) VALUES(?,?,?,?,?,?)").run(content, body.start_at, body.end_at, projectId, now, now);
    return reply.code(201).send(db.prepare("SELECT a.*, p.name AS project_name FROM activity_entries a LEFT JOIN projects p ON p.id=a.project_id WHERE a.id=?").get(result.lastInsertRowid));
  });
}
