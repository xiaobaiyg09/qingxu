import Fastify, { FastifyInstance } from "fastify";
import type Database from "better-sqlite3";
import { registerProjectRoutes } from "./routes/projects";
import { registerTaskRoutes } from "./routes/tasks";
import { registerTagRoutes } from "./routes/tags";
import { registerStakeholderRoutes } from "./routes/stakeholders";
import { registerLogRoutes } from "./routes/logs";

// buildApp：构建 Fastify 实例并注册路由。传入 db 以便测试注入内存库。
export function buildApp(db: Database.Database): FastifyInstance {
  const app = Fastify();

  app.get("/api/health", async () => {
    return { status: "ok" };
  });

  registerProjectRoutes(app, db);
  registerTaskRoutes(app, db);
  registerTagRoutes(app, db);
  registerStakeholderRoutes(app, db);
  registerLogRoutes(app, db);

  return app;
}
