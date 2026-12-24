import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app";
import { initializeDatabase } from "./db";

export async function startServer({
  dbPath,
  port,
  host = "127.0.0.1",
  staticRoot,
}: {
  dbPath: string;
  port: number;
  host?: string;
  staticRoot?: string;
}) {
  if (dbPath !== ":memory:") await mkdir(dirname(dbPath), { recursive: true });
  const existedBeforeOpen = existsSync(dbPath);
  const db = new Database(dbPath);
  let app: FastifyInstance | undefined;

  try {
    await initializeDatabase(db, dbPath, existedBeforeOpen);
    app = buildApp(db, { staticRoot: staticRoot ?? (process.env.SERVE_WEB === "true" ? "./dist" : undefined) });
    app.addHook("onClose", async () => db.close());
    await app.listen({ port, host });
    return app;
  } catch (error) {
    if (app) await app.close();
    else db.close();
    throw error;
  }
}
