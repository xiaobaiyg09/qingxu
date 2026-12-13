import { existsSync } from "node:fs";
import Database from "better-sqlite3";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app";
import { initializeDatabase } from "./db";

export async function startServer({
  dbPath,
  port,
  host = "127.0.0.1",
}: {
  dbPath: string;
  port: number;
  host?: string;
}) {
  const existedBeforeOpen = existsSync(dbPath);
  const db = new Database(dbPath);
  let app: FastifyInstance | undefined;

  try {
    await initializeDatabase(db, dbPath, existedBeforeOpen);
    app = buildApp(db);
    app.addHook("onClose", async () => db.close());
    await app.listen({ port, host });
    return app;
  } catch (error) {
    if (app) await app.close();
    else db.close();
    throw error;
  }
}
