import type { FastifyInstance } from "fastify";
import type Database from "better-sqlite3";
import { validateLocalDate } from "../schedule";
import type { WeeklyPlan } from "../../shared/types";

export function validateWeekStart(value: unknown): string {
  const date = validateLocalDate(value, "week_start");
  if (new Date(date + "T12:00:00").getDay() !== 1) throw new Error("week_start must be a Monday");
  return date;
}

export function registerWeeklyPlanRoutes(app: FastifyInstance, db: Database.Database): void {
  const read = (week: string): WeeklyPlan => (db.prepare("SELECT * FROM weekly_plans WHERE week_start=?").get(week) as WeeklyPlan | undefined)
    ?? { week_start: week, content: "", revision: 0, created_at: null, updated_at: null };

  app.get("/api/weekly-plans/:week_start", async (req, reply) => {
    let week: string;
    try { week = validateWeekStart((req.params as { week_start: string }).week_start); }
    catch { return reply.code(400).send({ error: "week_start must be a valid Monday", field: "week_start" }); }
    try { return read(week); }
    catch { return reply.code(500).send({ error: "周目标读取失败" }); }
  });

  app.put("/api/weekly-plans/:week_start", async (req, reply) => {
    let week: string;
    try { week = validateWeekStart((req.params as { week_start: string }).week_start); }
    catch { return reply.code(400).send({ error: "week_start must be a valid Monday", field: "week_start" }); }
    const body = req.body as { content?: unknown; expected_revision?: unknown } | null;
    if (typeof body?.content !== "string" || [...body.content].length > 3000) {
      return reply.code(400).send({ error: "content must be a string of at most 3000 code points", field: "content" });
    }
    if (!Number.isSafeInteger(body.expected_revision) || (body.expected_revision as number) < 0) {
      return reply.code(400).send({ error: "expected_revision must be a non-negative integer", field: "expected_revision" });
    }
    const content = body.content;
    try {
      const result = db.transaction(() => {
        const current = read(week);
        if (current.content === content) return { plan: current, conflict: false };
        if (current.revision !== body.expected_revision) return { plan: current, conflict: true };
        const now = new Date().toISOString();
        db.prepare(`INSERT INTO weekly_plans(week_start,content,revision,created_at,updated_at) VALUES(?,?,1,?,?)
          ON CONFLICT(week_start) DO UPDATE SET content=excluded.content,revision=revision+1,updated_at=excluded.updated_at`)
          .run(week, content, now, now);
        return { plan: read(week), conflict: false };
      })();
      if (result.conflict) return reply.code(409).send({ error: "revision_conflict", current: result.plan });
      return result.plan;
    } catch { return reply.code(500).send({ error: "周目标保存失败" }); }
  });
}
