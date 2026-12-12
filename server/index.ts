import Database from "better-sqlite3";
import { initDb } from "./db";
import { buildApp } from "./app";

const DB_PATH = process.env.DB_PATH || "./data/app.sqlite";

const db = new Database(DB_PATH);
initDb(db);

const app = buildApp(db);

const PORT = Number(process.env.PORT || 3000);
app.listen({ port: PORT, host: "127.0.0.1" }, (err) => {
  if (err) {
    console.error(err);
    process.exit(1);
  }
  console.log(`Server listening on http://127.0.0.1:${PORT}`);
});
