import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { startServer } from "../server/startServer";

describe("feat-002 S-02 服务启动迁移硬门", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  async function unusedPort(): Promise<number> {
    const server = createServer();
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("无法分配测试端口");
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    return address.port;
  }

  it("AC-3：备份失败时服务不会监听端口", async () => {
    const dir = await mkdtemp(join(tmpdir(), "task-manager-startup-"));
    tempDirs.push(dir);
    const dbPath = join(dir, "app.sqlite");
    const db = new Database(dbPath);
    db.exec("CREATE TABLE tasks(id INTEGER PRIMARY KEY, title TEXT NOT NULL)");
    db.close();
    await writeFile(join(dir, "backups"), "not a directory");
    const port = await unusedPort();

    await expect(startServer({ dbPath, port })).rejects.toThrow();

    await expect(fetch(`http://127.0.0.1:${port}/api/health`)).rejects.toThrow();
  });

  it("AC-5：成功启动可服务并能完整关闭", async () => {
    const dir = await mkdtemp(join(tmpdir(), "task-manager-startup-"));
    tempDirs.push(dir);
    const dbPath = join(dir, "app.sqlite");
    const port = await unusedPort();

    const app = await startServer({ dbPath, port });
    const health = await fetch(`http://127.0.0.1:${port}/api/health`);
    expect(health.status).toBe(200);

    await app.close();
    await expect(fetch(`http://127.0.0.1:${port}/api/health`)).rejects.toThrow();

    const reopened = new Database(dbPath);
    expect(reopened.pragma("user_version", { simple: true })).toBeGreaterThanOrEqual(3);
    reopened.close();
  });
});
