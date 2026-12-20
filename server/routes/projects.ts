import { FastifyInstance } from "fastify";
import type Database from "better-sqlite3";

const PROJECT_ICONS = new Set(["folder", "flags", "calendar-classic", "people-body", "timeline", "tag"]);

// feat-005：Markdown 信息字段的长度上限（PRD 第五部分）
const TEXT_FIELD_LIMIT = 20000;

function markdownFieldError(body: Record<string, unknown>): string | null {
  for (const key of ["initiatives", "goal", "notes"] as const) {
    if (key in body && body[key] !== null && (typeof body[key] !== "string" || (body[key] as string).length > TEXT_FIELD_LIMIT)) {
      return `${key} must be a string of at most ${TEXT_FIELD_LIMIT} characters`;
    }
  }
  return null;
}

function appearanceError(body: unknown): string | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return "project body must be an object";
  if ("icon" in body && (typeof body.icon !== "string" || !PROJECT_ICONS.has(body.icon))) return "invalid project icon";
  if ("color" in body && body.color !== null && (typeof body.color !== "string" || !/^#[0-9a-f]{6}$/i.test(body.color))) return "invalid project color";
  if ("name" in body && (typeof body.name !== "string" || !body.name.trim())) return "name is required";
  const md = markdownFieldError(body as Record<string, unknown>);
  if (md) return md;
  return null;
}

// 项目 CRUD。删除级联删除其下任务/干系人/进展/沟通记录（PRD R17）。
export function registerProjectRoutes(app: FastifyInstance, db: Database.Database): void {
  const now = () => new Date().toISOString();

  // 项目列表：附带 stuck 标记（活跃且无下一步行动，PRD R7），供侧栏「需要关注」筛选使用
  app.get("/api/projects", async () => {
    const rows = db.prepare("SELECT * FROM projects ORDER BY created_at DESC").all() as {
      id: number;
      status: string;
      next_action_task_id: number | null;
      next_action_text: string | null;
    }[];
    return rows.map((row) => ({
      ...row,
      stuck:
        row.status === "active" &&
        row.next_action_task_id == null &&
        (row.next_action_text == null || row.next_action_text === ""),
    }));
  });

  app.get("/api/projects/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = db.prepare("SELECT * FROM projects WHERE id=?").get(id);
    if (!row) return reply.code(404).send({ error: "not found" });
    return row;
  });

  // 项目进度：已完成顶层任务数/顶层任务总数（PRD R5 + 假设4：子任务跟随父任务，不计入顶层）
  app.get("/api/projects/:id/progress", async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = db.prepare("SELECT * FROM projects WHERE id=?").get(id);
    if (!row) return reply.code(404).send({ error: "not found" });
    const done = (db.prepare("SELECT COUNT(*) c FROM tasks WHERE project_id=? AND parent_id IS NULL AND status='done'").get(id) as { c: number }).c;
    const total = (db.prepare("SELECT COUNT(*) c FROM tasks WHERE project_id=? AND parent_id IS NULL").get(id) as { c: number }).c;
    const percent = total === 0 ? 0 : Math.round((done / total) * 100);
    return { done, total, percent };
  });

  // 卡住检测：仅活跃项目且无下一步行动时 stuck（PRD R7）
  app.get("/api/projects/:id/stuck", async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = db.prepare("SELECT * FROM projects WHERE id=?").get(id) as { status: string; next_action_task_id: number | null; next_action_text: string | null };
    if (!row) return reply.code(404).send({ error: "not found" });
    const hasNextAction = row.next_action_task_id != null || (row.next_action_text != null && row.next_action_text !== "");
    const stuck = row.status === "active" && !hasNextAction;
    return { stuck };
  });

  app.post("/api/projects", async (req, reply) => {
    const error = appearanceError(req.body);
    if (error) return reply.code(400).send({ error });
    const { name, color, icon, group_name, goal, notes, due_date, status } = req.body as {
      icon?: string;
      name?: string;
      color?: string;
      group_name?: string;
      goal?: string;
      notes?: string;
      due_date?: string;
      status?: string;
    };
    if (!name) return reply.code(400).send({ error: "name is required" });
    const ts = now();
    const info = db
      .prepare(
        `INSERT INTO projects(name, color, group_name, status, goal, notes, due_date, created_at, updated_at, icon)
         VALUES(?,?,?,?,?,?,?,?,?,?)`
      )
      .run(name, color === undefined ? "#0090FF" : color, group_name ?? null, status ?? "active", goal ?? null, notes ?? null, due_date ?? null, ts, ts, icon ?? "folder");
    const row = db.prepare("SELECT * FROM projects WHERE id=?").get(info.lastInsertRowid);
    return reply.code(201).send(row);
  });

  app.patch("/api/projects/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = db.prepare("SELECT * FROM projects WHERE id=?").get(id);
    if (!existing) return reply.code(404).send({ error: "not found" });

    const body = req.body as Record<string, unknown>;
    const error = appearanceError(body);
    if (error) return reply.code(400).send({ error });
    const fields: string[] = [];
    const values: unknown[] = [];
    const allowed = ["name", "color", "icon", "group_name", "status", "goal", "notes", "due_date", "next_action_task_id", "next_action_text", "pinned", "initiatives"];
    for (const key of allowed) {
      if (key in body) {
        fields.push(`${key}=?`);
        values.push(body[key] ?? null);
      }
    }
    fields.push("updated_at=?");
    values.push(now());
    values.push(id);
    db.prepare(`UPDATE projects SET ${fields.join(",")} WHERE id=?`).run(...values);
    return db.prepare("SELECT * FROM projects WHERE id=?").get(id);
  });

  app.delete("/api/projects/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = db.prepare("SELECT * FROM projects WHERE id=?").get(id);
    if (!existing) return reply.code(404).send({ error: "not found" });

    // 级联删除：先删沟通记录（依赖干系人），再删干系人、进展、任务、项目
    db.prepare(
      "DELETE FROM communication_logs WHERE stakeholder_id IN (SELECT id FROM stakeholders WHERE project_id=?)"
    ).run(id);
    db.prepare("DELETE FROM stakeholders WHERE project_id=?").run(id);
    db.prepare("DELETE FROM progress_logs WHERE project_id=?").run(id);
    db.prepare("DELETE FROM tasks WHERE project_id=?").run(id);
    db.prepare("DELETE FROM projects WHERE id=?").run(id);
    return reply.code(204).send();
  });
}
