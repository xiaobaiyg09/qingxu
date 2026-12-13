import { access, mkdir } from "node:fs/promises";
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

async function nextBackupPath(dbPath: string, now: Date): Promise<string> {
  const backupDir = join(dirname(dbPath), "backups");
  await mkdir(backupDir, { recursive: true });

  const base = `${basename(dbPath)}.pre-feat-002-${backupTimestamp(now)}`;
  for (let sequence = 1; ; sequence += 1) {
    const suffix = sequence === 1 ? "" : `-${sequence}`;
    const path = join(backupDir, `${base}${suffix}.bak`);
    try {
      await access(path);
    } catch {
      return path;
    }
  }
}

export async function backupDatabase(
  db: Database.Database,
  dbPath: string,
  now = new Date()
): Promise<string> {
  const backupPath = await nextBackupPath(dbPath, now);
  await db.backup(backupPath);

  const verificationDb = new Database(backupPath, { readonly: true });
  try {
    verificationDb.pragma("integrity_check");
  } finally {
    verificationDb.close();
  }

  return backupPath;
}
