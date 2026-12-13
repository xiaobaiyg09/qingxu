import { existsSync } from "node:fs";
import Database from "better-sqlite3";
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

  try {
    await initializeDatabase(db, dbPath, existedBeforeOpen);
    const app = buildApp(db);
    await app.listen({ port, host });
    app.addHook("onClose", async () => db.close());
    return app;
  } catch (error) {
    db.close();
    throw error;
  }
}
