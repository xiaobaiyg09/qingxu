import { access, mkdir, open, rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import Database from "better-sqlite3";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function backupTimestamp(now: Date): string {
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    "-",
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join("");
}

async function reserveBackupPath(dbPath: string, now: Date): Promise<{ path: string; lockPath: string }> {
  const backupDir = join(dirname(dbPath), "backups");
  await mkdir(backupDir, { recursive: true });

  const base = `${basename(dbPath)}.pre-feat-002-${backupTimestamp(now)}`;
  for (let sequence = 1; ; sequence += 1) {
    const suffix = sequence === 1 ? "" : `-${sequence}`;
    const path = join(backupDir, `${base}${suffix}.bak`);
    const lockPath = `${path}.lock`;
    try {
      const lock = await open(lockPath, "wx");
      await lock.close();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") continue;
      throw error;
    }

    try {
      await access(path);
      await rm(lockPath, { force: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { path, lockPath };
      await rm(lockPath, { force: true });
      throw error;
    }
  }
}

export async function verifyDatabaseBackup(backupPath: string): Promise<void> {
  let verificationDb: Database.Database | undefined;
  try {
    verificationDb = new Database(backupPath, { readonly: true });
    const results = verificationDb.pragma("integrity_check") as Array<{ integrity_check?: string }>;
    if (results.length !== 1 || results[0]?.integrity_check !== "ok") {
      throw new Error("integrity_check did not return ok");
    }
  } catch (error) {
    await rm(backupPath, { force: true });
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`数据库备份完整性校验失败: ${detail}`);
  } finally {
    verificationDb?.close();
  }
}

export async function backupDatabase(
  db: Database.Database,
  dbPath: string,
  now = new Date()
): Promise<string> {
  const { path: backupPath, lockPath } = await reserveBackupPath(dbPath, now);
  try {
    await db.backup(backupPath);
    await verifyDatabaseBackup(backupPath);
    return backupPath;
  } catch (error) {
    await rm(backupPath, { force: true });
    throw error;
  } finally {
    await rm(lockPath, { force: true });
  }
}

export async function runMigrationWithBackup<T>(
  db: Database.Database,
  dbPath: string,
  migrate: (backupPath: string) => T | Promise<T>,
  now = new Date()
): Promise<T> {
  const backupPath = await backupDatabase(db, dbPath, now);
  return migrate(backupPath);
}
