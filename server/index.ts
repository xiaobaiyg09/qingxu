import { startServer } from "./startServer";

const DB_PATH = process.env.DB_PATH || "./data/app.sqlite";

const PORT = Number(process.env.PORT || 3000);

try {
  await startServer({ dbPath: DB_PATH, port: PORT });
  console.log(`Server listening on http://127.0.0.1:${PORT}`);
} catch (error) {
  console.error(error);
  process.exit(1);
}
