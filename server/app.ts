import { registerGtdRoutes } from "./routes/gtd";
import Fastify, { FastifyInstance } from "fastify";
import fastifyStatic from "@fastify/static";
import { resolve } from "node:path";
import type Database from "better-sqlite3";
import { registerProjectRoutes } from "./routes/projects";
import { registerProjectGroupRoutes } from "./routes/projectGroups";
import { registerTaskRoutes } from "./routes/tasks";
import { registerTagRoutes } from "./routes/tags";
import { registerStakeholderRoutes } from "./routes/stakeholders";
import { registerLogRoutes } from "./routes/logs";
import { registerWeeklyPlanRoutes } from "./routes/weeklyPlans";
import { registerActivityEntryRoutes } from "./routes/activityEntries";

// buildApp：构建 Fastify 实例并注册路由。传入 db 以便测试注入内存库。
export function buildApp(db: Database.Database, { staticRoot }: { staticRoot?: string } = {}): FastifyInstance {
  const app = Fastify();

  app.get("/api/health", async () => {
    return { status: "ok" };
  });

  registerProjectRoutes(app, db);
  registerProjectGroupRoutes(app, db);
  registerTaskRoutes(app, db);
  registerGtdRoutes(app, db);
  registerTagRoutes(app, db);
  registerStakeholderRoutes(app, db);
  registerLogRoutes(app, db);
  registerWeeklyPlanRoutes(app, db);
  registerActivityEntryRoutes(app, db);

  if (staticRoot) {
    app.register(fastifyStatic, { root: resolve(staticRoot), wildcard: false });
    app.setNotFoundHandler((request, reply) => {
      if (request.method === "GET" && !request.url.startsWith("/api")) {
        return reply.sendFile("index.html");
      }
      return reply.code(404).send({ message: "Not Found" });
    });
  }

  return app;
}
