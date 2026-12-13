import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";
import { backupDatabase, runMigrationWithBackup, verifyDatabaseBackup } from "../server/databaseBackup";

describe("feat-002 S-01 迁移前一致性备份硬门", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  async function createSourceDb() {
    const dir = await mkdtemp(join(tmpdir(), "task-manager-backup-"));
    tempDirs.push(dir);
    const dbPath = join(dir, "app.sqlite");
    const db = new Database(dbPath);
    db.exec("CREATE TABLE tasks(id INTEGER PRIMARY KEY, title TEXT NOT NULL)");
    db.prepare("INSERT INTO tasks(title) VALUES(?)").run("迁移前任务");
    return { dir, dbPath, db };
  }

  it("AC-1：备份可重新打开并保留迁移前数据", async () => {
    const { dbPath, db } = await createSourceDb();

    const backupPath = await backupDatabase(db, dbPath, new Date(2026, 11, 13, 14, 30, 5));
    db.close();

    expect(backupPath.endsWith("backups/app.sqlite.pre-feat-002-20261213-143005.bak")).toBe(true);
    const backup = new Database(backupPath, { readonly: true });
    expect(backup.prepare("SELECT title FROM tasks").pluck().all()).toEqual(["迁移前任务"]);
    backup.close();
  });

  it("AC-2：同一秒的备份不会覆盖已有文件", async () => {
    const { dbPath, db } = await createSourceDb();
    const now = new Date(2026, 11, 13, 14, 30, 5);

    const first = await backupDatabase(db, dbPath, now);
    const second = await backupDatabase(db, dbPath, now);
    db.close();

    expect(first).not.toBe(second);
    expect(first.endsWith("app.sqlite.pre-feat-002-20261213-143005.bak")).toBe(true);
    expect(second.endsWith("app.sqlite.pre-feat-002-20261213-143005-2.bak")).toBe(true);
    for (const path of [first, second]) {
      const backup = new Database(path, { readonly: true });
      expect(backup.prepare("SELECT title FROM tasks").pluck().all()).toEqual(["迁移前任务"]);
      backup.close();
    }
  });

  it("AC-2：并发同秒备份也会分配不同文件", async () => {
    const { dbPath, db } = await createSourceDb();
    const now = new Date(2026, 11, 13, 14, 30, 5);

    const [first, second] = await Promise.all([
      backupDatabase(db, dbPath, now),
      backupDatabase(db, dbPath, now),
    ]);
    db.close();

    expect(first).not.toBe(second);
    for (const path of [first, second]) {
      const backup = new Database(path, { readonly: true });
      expect(backup.prepare("SELECT title FROM tasks").pluck().all()).toEqual(["迁移前任务"]);
      backup.close();
    }
  });

  it("AC-3：备份目录不可用时失败且源库保持不变", async () => {
    const { dir, dbPath, db } = await createSourceDb();
    await writeFile(join(dir, "backups"), "not a directory");

    await expect(backupDatabase(db, dbPath)).rejects.toThrow();
    expect(db.prepare("SELECT title FROM tasks").pluck().all()).toEqual(["迁移前任务"]);
    db.close();
  });

  it("AC-3：备份失败不会执行迁移回调", async () => {
    const { dir, dbPath, db } = await createSourceDb();
    await writeFile(join(dir, "backups"), "not a directory");
    const migrate = vi.fn();

    await expect(runMigrationWithBackup(db, dbPath, migrate)).rejects.toThrow();
    expect(migrate).not.toHaveBeenCalled();
    db.close();
  });

  it("AC-3：备份成功且可读后才执行迁移回调", async () => {
    const { dbPath, db } = await createSourceDb();
    let observedTitle: string | undefined;

    const result = await runMigrationWithBackup(db, dbPath, (backupPath) => {
      const backup = new Database(backupPath, { readonly: true });
      observedTitle = backup.prepare("SELECT title FROM tasks").pluck().get() as string;
      backup.close();
      return "migrated";
    });
    db.close();

    expect(result).toBe("migrated");
    expect(observedTitle).toBe("迁移前任务");
  });

  it("AC-3：完整性校验失败会拒绝并清理伪备份", async () => {
    const { dir } = await createSourceDb();
    const invalidBackup = join(dir, "invalid.bak");
    await writeFile(invalidBackup, "not sqlite");

    await expect(verifyDatabaseBackup(invalidBackup)).rejects.toThrow(/完整性/);
    await expect(access(invalidBackup)).rejects.toThrow();
  });

  it("AC-4：Git 忽略数据库备份", async () => {
    const gitignore = await import("node:fs/promises").then((fs) => fs.readFile(".gitignore", "utf8"));
    expect(gitignore).toContain("backups/");
    expect(gitignore).toContain("*.bak");
  });
});
