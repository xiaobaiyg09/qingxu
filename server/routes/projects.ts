import { FastifyInstance } from "fastify";
import type Database from "better-sqlite3";
import { localToday } from "../dates";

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

// feat-006 S-01：kind 白名单与 group_name 校验（PRD 第五部分输入校验规则）
const PROJECT_KINDS = new Set(["project", "list"]);
const GROUP_NAME_LIMIT = 30;

function containerBodyError(body: unknown): string | null {
  const appearance = appearanceError(body);
  if (appearance) return appearance;
  const record = body as Record<string, unknown>;
  if ("kind" in record && (typeof record.kind !== "string" || !PROJECT_KINDS.has(record.kind))) return "invalid kind";
  if ("group_name" in record && record.group_name !== null) {
    if (typeof record.group_name !== "string") return "group_name must be a string";
    if (record.group_name.trim().length > GROUP_NAME_LIMIT) return "group_name too long";
  }
  if ("priority" in record && (!Number.isInteger(record.priority) || (record.priority as number) < 1 || (record.priority as number) > 5)) return "invalid priority";
  return null;
}

// 项目 CRUD。删除级联删除其下任务/干系人/进展/沟通记录（PRD R17）。
export function registerProjectRoutes(app: FastifyInstance, db: Database.Database): void {
  const now = () => new Date().toISOString();

  // 项目列表：附带 stuck 标记（活跃且无下一步行动，PRD R7），供侧栏「需要关注」筛选使用
  app.get("/api/projects", async () => {
    const rows = db.prepare("SELECT * FROM projects ORDER BY created_at DESC").all() as {
      id: number;
      kind: string;
      status: string;
      next_action_task_id: number | null;
      next_action_text: string | null;
    }[];
    return rows.map((row) => ({
      ...row,
      // feat-006 S-02：卡住仅对项目容器生效（PRD R2 清单语义减法）
      stuck: row.kind === "project" && row.status === "active" && row.next_action_task_id == null,
    }));
  });

  app.put("/api/projects/order", async (req, reply) => {
    const projectIds = (req.body as { project_ids?: unknown })?.project_ids;
    if (!Array.isArray(projectIds) || projectIds.some(id => !Number.isInteger(id)) || new Set(projectIds).size !== projectIds.length) return reply.code(400).send({ error: "invalid project order" });
    const current = (db.prepare("SELECT id FROM projects WHERE kind='project' ORDER BY sort_order, id").pluck().all() as number[]);
    if (current.length !== projectIds.length || current.some(id => !projectIds.includes(id))) return reply.code(400).send({ error: "project order must include all projects" });
    db.transaction(() => { const update = db.prepare("UPDATE projects SET sort_order=? WHERE id=? AND kind='project'"); projectIds.forEach((id, index) => update.run(index, id)); })();
    return { ok: true };
  });

  app.get("/api/projects/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = db.prepare("SELECT * FROM projects WHERE id=?").get(id);
    if (!row) return reply.code(404).send({ error: "not found" });
    return withAdvanceSummary(row as Record<string, unknown>);
  });

  // 项目进度：已完成顶层任务数/顶层任务总数（PRD R5 + 假设4：子任务跟随父任务，不计入顶层）
  app.get("/api/projects/:id/progress", async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = db.prepare("SELECT * FROM projects WHERE id=?").get(id) as { kind: string } | undefined;
    if (!row) return reply.code(404).send({ error: "not found" });
    // feat-006 S-02：清单无进度语义（PRD R2）
    if (row.kind === "list") return { done: 0, total: 0, percent: 0 };
    const done = (db.prepare("SELECT COUNT(*) c FROM tasks WHERE project_id=? AND parent_id IS NULL AND status='done'").get(id) as { c: number }).c;
    const total = (db.prepare("SELECT COUNT(*) c FROM tasks WHERE project_id=? AND parent_id IS NULL").get(id) as { c: number }).c;
    const percent = total === 0 ? 0 : Math.round((done / total) * 100);
    return { done, total, percent };
  });

  // 卡住检测：仅活跃项目且无下一步行动时 stuck（PRD R7）
  app.get("/api/projects/:id/stuck", async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = db.prepare("SELECT * FROM projects WHERE id=?").get(id) as { kind: string; status: string; next_action_task_id: number | null };
    if (!row) return reply.code(404).send({ error: "not found" });
    // feat-006 S-02：清单恒不卡住（PRD R2）
    const stuck = row.kind === "project" && row.status === "active" && row.next_action_task_id == null;
    return { stuck };
  });

  app.post("/api/projects", async (req, reply) => {
    const error = containerBodyError(req.body);
    if (error) return reply.code(400).send({ error });
    const { name, color, icon, group_name, group_id, priority, goal, notes, due_date, status, kind } = req.body as {
      icon?: string;
      name?: string;
      color?: string;
      group_name?: string;
      group_id?: number | null;
      priority?: number;
      goal?: string;
      notes?: string;
      due_date?: string;
      status?: string;
      kind?: string;
    };
    if (!name) return reply.code(400).send({ error: "name is required" });
    const isList = kind === "list";
    if (!isList && group_id != null && !db.prepare("SELECT 1 FROM project_groups WHERE id=?").get(group_id)) return reply.code(400).send({ error: "invalid group_id" });
    const ts = now();
    // feat-006 S-01：清单只写基础字段，项目语义字段恒空（PRD R2 清单语义减法）
    const insert = db
      .prepare(
        `INSERT INTO projects(name, color, group_name, group_id, priority, status, goal, notes, due_date, created_at, updated_at, icon, kind)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`
      );
    const info = insert.run(
      name,
      color === undefined ? "#0090FF" : color,
      isList ? null : (group_name?.trim() || null),
      isList ? null : (group_id ?? null),
      isList ? 3 : (priority ?? 3),
      isList ? "active" : (status ?? "active"),
      isList ? null : (goal ?? null),
      isList ? null : (notes ?? null),
      isList ? null : (due_date ?? null),
      ts,
      ts,
      icon ?? "folder",
      isList ? "list" : "project"
    );
    const row = db.prepare("SELECT * FROM projects WHERE id=?").get(info.lastInsertRowid);
    return reply.code(201).send(row);
  });

  // feat-005 S-04：next_action_task_id 校验——必须属于本项目、未完成、未逾期（PRD R64/R66）
  function nextActionError(projectId: number, taskId: unknown): string | null {
    if (taskId === null || taskId === undefined) return null;
    const t = db
      .prepare(
        `SELECT t.id, t.project_id, t.status, t.due_date FROM tasks t WHERE t.id=?`
      )
      .get(taskId as number) as { id: number; project_id: number; status: string; due_date: string | null } | undefined;
    if (!t) return "next_action_task_id refers to a missing task";
    if (t.project_id !== projectId) return "next_action_task_id must belong to the same project";
    if (t.status === "done") return "next_action_task_id must not be a completed task";
    if (t.due_date && t.due_date < localToday()) return "next_action_task_id must not be overdue";
    return null;
  }

  // 详情响应派生推进摘要（PRD 第五部分输出格式）
  function withAdvanceSummary(row: Record<string, unknown>) {
    const taskId = row.next_action_task_id as number | null;
    let nextAction: Record<string, unknown> | null = null;
    let invalidReason: "completed" | "overdue" | "deleted" | null = null;

    if (taskId != null) {
      const t = db.prepare("SELECT * FROM tasks WHERE id=?").get(taskId) as
        | { id: number; title: string; status: string; due_date: string | null; start_date: string | null; schedule_type: string }
        | undefined;
      if (!t) invalidReason = "deleted";
      else if (t.status === "done") invalidReason = "completed";
      else if (t.due_date && t.due_date < localToday()) invalidReason = "overdue";
      else nextAction = { id: t.id, title: t.title, status: t.status, due_date: t.due_date, schedule_type: t.schedule_type };
    }

    return {
      ...row,
      next_action: nextAction,
      next_action_invalid_reason: invalidReason,
      has_legacy_next_action_text: !!(row.next_action_text as string | null),
    };
  }

  app.patch("/api/projects/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = db.prepare("SELECT * FROM projects WHERE id=?").get(id);
    if (!existing) return reply.code(404).send({ error: "not found" });

    const body = req.body as Record<string, unknown>;
    const error = containerBodyError(body);
    if (error) return reply.code(400).send({ error });
    if ("next_action_task_id" in body) {
      const naError = nextActionError(Number(id), body.next_action_task_id);
      if (naError) return reply.code(400).send({ error: naError });
    }
    const fields: string[] = [];
    const values: unknown[] = [];
    const allowed = ["name", "color", "icon", "group_name", "group_id", "priority", "status", "goal", "notes", "due_date", "next_action_task_id", "next_action_text", "pinned", "initiatives"];
    // feat-006 S-02：清单 PATCH 拒绝项目语义字段（PRD R2 + 安全清单越权防护）
    const listForbidden = new Set(["goal", "initiatives", "notes", "due_date", "next_action_task_id", "next_action_text", "pinned", "status", "group_name", "group_id", "priority"]);
    if ((existing as { kind: string }).kind === "list") {
      for (const key of listForbidden) {
        if (key in body) return reply.code(400).send({ error: `field ${key} is not allowed on a list` });
      }
    }
    if ("group_id" in body && body.group_id != null && !db.prepare("SELECT 1 FROM project_groups WHERE id=?").get(body.group_id)) return reply.code(400).send({ error: "invalid group_id" });
    for (const key of allowed) {
      if (key in body) {
        fields.push(`${key}=?`);
        values.push(key === "group_name" ? (typeof body[key] === "string" ? body[key].trim() || null : null) : body[key] ?? null);
      }
    }
    fields.push("updated_at=?");
    values.push(now());
    values.push(id);
    db.prepare(`UPDATE projects SET ${fields.join(",")} WHERE id=?`).run(...values);
    return withAdvanceSummary(db.prepare("SELECT * FROM projects WHERE id=?").get(id) as Record<string, unknown>);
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
    db.prepare("UPDATE activity_entries SET project_id=NULL, updated_at=? WHERE project_id=?").run(new Date().toISOString(), id);
    db.prepare("DELETE FROM tasks WHERE project_id=?").run(id);
    db.prepare("DELETE FROM projects WHERE id=?").run(id);
    return reply.code(204).send();
  });
}
