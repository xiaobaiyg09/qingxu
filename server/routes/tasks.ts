import { FastifyInstance } from "fastify";
import type Database from "better-sqlite3";
import { localToday, weekRange } from "../dates";
import {
  hasScheduleInput, isScheduleOverdue, nextLocalDate, normalizeScheduleInput, ScheduleValidationError, validateLocalDate,
} from "../schedule";

function addScheduleRangeCondition(
  conds: string[],
  params: unknown[],
  rangeStart: string,
  rangeEnd: string
): void {
  const rangeEndExclusive = nextLocalDate(rangeEnd);
  conds.push(`(
    (schedule_type = 'all_day' AND start_date <= ? AND end_date >= ?)
    OR
    (schedule_type = 'timed' AND (end_date || 'T' || end_time) > (? || 'T00:00')
      AND (start_date || 'T' || start_time) < (? || 'T00:00'))
  )`);
  params.push(rangeEnd, rangeStart, rangeStart, rangeEndExclusive);
}

// 任务 CRUD。project_id 可空（空=收件箱）。删除父任务级联删除子任务（PRD R18）。
export function registerTaskRoutes(app: FastifyInstance, db: Database.Database): void {
  const now = () => new Date().toISOString();

  app.get("/api/tasks", async (req, reply) => {
    const { filter, project_id, parent_id, tag_id, range_start, range_end, project_ids, hide_completed } = req.query as {
      filter?: string; project_id?: string; parent_id?: string; tag_id?: string; range_start?: string; range_end?: string;
      project_ids?: string; hide_completed?: string;
    };
    let sql = "SELECT * FROM tasks";
    const conds: string[] = [];
    const params: unknown[] = [];
    const hasRangeStart = range_start !== undefined;
    const hasRangeEnd = range_end !== undefined;
    if (hasRangeStart !== hasRangeEnd) {
      return reply.code(400).send({ error: "range_start and range_end are required together" });
    }
    if (hasRangeStart && hasRangeEnd) {
      let rangeStart: string;
      let rangeEnd: string;
      try {
        rangeStart = validateLocalDate(range_start, "range_start");
        rangeEnd = validateLocalDate(range_end, "range_end");
      } catch (error) {
        return reply.code(400).send({
          error: error instanceof Error ? error.message : String(error),
          ...(error instanceof ScheduleValidationError ? { field: error.field } : {}),
        });
      }
      if (rangeEnd < rangeStart) return reply.code(400).send({ error: "range_end must not be before range_start", field: "range_end" });
      addScheduleRangeCondition(conds, params, rangeStart, rangeEnd);
      if (project_ids !== undefined) {
        if (project_ids === "") return reply.code(400).send({ error: "project_ids is invalid", field: "project_ids" });
        const selections = project_ids.split(",");
        if (selections.includes("none")) {
          if (selections.length !== 1) return reply.code(400).send({ error: "project_ids is invalid", field: "project_ids" });
          conds.push("0 = 1");
        } else {
        if (selections.some((value) => value !== "inbox" && !/^[1-9]\d*$/.test(value))) {
          return reply.code(400).send({ error: "project_ids is invalid", field: "project_ids" });
        }
        const includeInbox = selections.includes("inbox");
        const projectIds = selections.filter((value) => value !== "inbox").map(Number);
        const projectConditions: string[] = [];
        if (projectIds.length > 0) {
          projectConditions.push(`project_id IN (${projectIds.map(() => "?").join(",")})`);
          params.push(...projectIds);
        }
        if (includeInbox) projectConditions.push("project_id IS NULL");
        conds.push(`(${projectConditions.join(" OR ")})`);
        }
      }
      if (hide_completed !== undefined && hide_completed !== "true" && hide_completed !== "false") {
        return reply.code(400).send({ error: "hide_completed is invalid", field: "hide_completed" });
      }
      if (hide_completed === "true") conds.push("status != 'done'");
    }

    if (project_id) {
      conds.push("project_id=?");
      params.push(project_id);
    }
    if (tag_id) {
      conds.push("EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id=tasks.id AND tt.tag_id=?)");
      params.push(tag_id);
    }
    if (parent_id) {
      // 显式查子任务（PRD R16）
      conds.push("parent_id=?");
      params.push(parent_id);
    } else {
      // 默认只返回顶层任务，子任务跟随父任务折叠（PRD 假设4）
      conds.push("parent_id IS NULL");
    }
    if (filter === "inbox") {
      conds.push("project_id IS NULL");
    } else if (filter === "today") {
      const today = localToday();
      addScheduleRangeCondition(conds, params, today, today);
    } else if (filter === "week") {
      const { start, end } = weekRange();
      addScheduleRangeCondition(conds, params, start, end);
    }
    if (conds.length) sql += " WHERE " + conds.join(" AND ");
    sql += " ORDER BY created_at DESC";

    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    // 逾期标记（PRD R10）+ 标签（任务行显示 chips）
    const tagStmt = db.prepare(
      "SELECT t.name FROM tags t JOIN task_tags tt ON t.id=tt.tag_id WHERE tt.task_id=?"
    );
    return rows.map((r) => ({
      ...r,
      overdue: isScheduleOverdue(r as { schedule_type: unknown; end_date: unknown; end_time: unknown; status: unknown }),
      tags: (tagStmt.all(r.id) as { name: string }[]).map((t) => t.name),
    }));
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
    const { title, project_id, status, priority, notes, parent_id, sort_order } = req.body as {
      title?: string;
      project_id?: number | null;
      status?: string;
      priority?: string;
      notes?: string;
      parent_id?: number | null;
      sort_order?: number | null;
    };
    if (!title) return reply.code(400).send({ error: "title is required" });
    if (project_id != null && !db.prepare("SELECT id FROM projects WHERE id=?").get(project_id)) {
      return reply.code(400).send({ error: "project not found", field: "project_id" });
    }
    if (parent_id != null && !db.prepare("SELECT id FROM tasks WHERE id=?").get(parent_id)) {
      return reply.code(400).send({ error: "parent task not found", field: "parent_id" });
    }
    let schedule;
    try {
      schedule = normalizeScheduleInput(req.body as Record<string, unknown>);
    } catch (error) {
      return reply.code(400).send({
        error: error instanceof Error ? error.message : String(error),
        ...(error instanceof ScheduleValidationError ? { field: error.field } : {}),
      });
    }
    const ts = now();
    const info = db
      .prepare(
        `INSERT INTO tasks(
          title, project_id, status, priority, due_date, schedule_type, start_date, end_date, start_time, end_time,
          notes, parent_id, sort_order, created_at, updated_at
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .run(
        title,
        project_id ?? null,
        status ?? "todo",
        priority ?? "none",
        schedule.due_date,
        schedule.schedule_type,
        schedule.start_date,
        schedule.end_date,
        schedule.start_time,
        schedule.end_time,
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
    const existing = db.prepare("SELECT * FROM tasks WHERE id=?").get(id) as
      | { id: number; title: string; project_id: number | null }
      | undefined;
    if (!existing) return reply.code(404).send({ error: "not found" });

    const body = req.body as Record<string, unknown>;
    if (body.project_id != null && !db.prepare("SELECT id FROM projects WHERE id=?").get(body.project_id)) {
      return reply.code(400).send({ error: "project not found", field: "project_id" });
    }
    if (body.parent_id != null) {
      if (String(body.parent_id) === id) {
        return reply.code(400).send({ error: "task cannot be its own parent", field: "parent_id" });
      }
      if (!db.prepare("SELECT id FROM tasks WHERE id=?").get(body.parent_id)) {
        return reply.code(400).send({ error: "parent task not found", field: "parent_id" });
      }
    }
    const fields: string[] = [];
    const values: unknown[] = [];
    const allowed = ["title", "project_id", "status", "priority", "notes", "parent_id", "sort_order"];
    for (const key of allowed) {
      if (key in body) {
        fields.push(`${key}=?`);
        values.push(body[key] ?? null);
      }
    }
    if (hasScheduleInput(body)) {
      let schedule;
      try {
        schedule = normalizeScheduleInput(body);
      } catch (error) {
        return reply.code(400).send({
          error: error instanceof Error ? error.message : String(error),
          ...(error instanceof ScheduleValidationError ? { field: error.field } : {}),
        });
      }
      for (const key of ["due_date", "schedule_type", "start_date", "end_date", "start_time", "end_time"] as const) {
        fields.push(`${key}=?`);
        values.push(schedule[key]);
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
    const update = db.transaction(() => {
      db.prepare(`UPDATE tasks SET ${fields.join(",")} WHERE id=?`).run(...values);
      // feat-006 S-02：自动留痕仅对项目容器生效（PRD R2）；清单容器只更新状态
      const container = existing.project_id != null
        ? (db.prepare("SELECT kind FROM projects WHERE id=?").get(existing.project_id) as { kind: string } | undefined)
        : undefined;
      if ("status" in body && container?.kind === "project") {
        if (body.status === "done") {
          db.prepare("DELETE FROM progress_logs WHERE source_task_id=? AND auto_generated=1").run(id);
          db.prepare(
            "INSERT INTO progress_logs(project_id, content, date, created_at, source_task_id, auto_generated) VALUES(?,?,?,?,?,1)"
          ).run(existing.project_id, `完成待办：${body.title ?? existing.title}`, localToday(), now(), id);
        } else {
          db.prepare("DELETE FROM progress_logs WHERE source_task_id=? AND auto_generated=1").run(id);
        }
      }
    });
    update();
    return db.prepare("SELECT * FROM tasks WHERE id=?").get(id);
  });

  app.delete("/api/tasks/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = db.prepare("SELECT * FROM tasks WHERE id=?").get(id);
    if (!existing) return reply.code(404).send({ error: "not found" });

    // feat-005：清理引用——项目下一步与任务完成自动留痕（PRD R66/R70）
    const cleanup = db.transaction(() => {
      db.prepare("UPDATE projects SET next_action_task_id=NULL WHERE next_action_task_id=?").run(id);
      db.prepare("DELETE FROM progress_logs WHERE source_task_id=? AND auto_generated=1").run(id);
      db.prepare("DELETE FROM tasks WHERE parent_id=?").run(id);
      db.prepare("DELETE FROM tasks WHERE id=?").run(id);
    });
    cleanup();
    return reply.code(204).send();
  });
}
