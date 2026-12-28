import Database from "better-sqlite3";
import { runMigrationWithBackup } from "./databaseBackup";

// PRD 第五部分数据契约的 schema 定义。所有表结构在此集中定义，避免散落。

const SCHEMA = `
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  color TEXT,
  group_name TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  goal TEXT,
  notes TEXT,
  due_date TEXT,
  next_action_task_id INTEGER,
  next_action_text TEXT,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  initiatives TEXT,
  kind TEXT NOT NULL DEFAULT 'project'
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  project_id INTEGER,
  status TEXT NOT NULL DEFAULT 'todo',
  priority TEXT NOT NULL DEFAULT 'none',
  due_date TEXT,
  schedule_type TEXT NOT NULL DEFAULT 'none',
  start_date TEXT,
  end_date TEXT,
  start_time TEXT,
  end_time TEXT,
  notes TEXT,
  parent_id INTEGER,
  sort_order INTEGER,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS task_tags (
  task_id INTEGER NOT NULL,
  tag_id INTEGER NOT NULL,
  PRIMARY KEY (task_id, tag_id)
);

CREATE TABLE IF NOT EXISTS stakeholders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  role TEXT,
  influence TEXT NOT NULL DEFAULT 'medium',
  expectation TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS communication_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stakeholder_id INTEGER NOT NULL,
  content TEXT NOT NULL,
  date TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS progress_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  content TEXT NOT NULL,
  date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  source_task_id INTEGER,
  auto_generated INTEGER NOT NULL DEFAULT 0
);
`;

export function initDb(db: Database.Database): void {
  const version = db.pragma("user_version", { simple: true }) as number;
  if (version > 8) throw new Error("数据库版本高于当前程序支持的版本");
  if (version === 8) return;
  if (version === 7) {
    migrateProjectGroupsV8(db);
    return;
  }
  if (version === 6) {
    db.transaction(() => {
      db.exec(`CREATE TABLE activity_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT, content TEXT NOT NULL,
        start_at TEXT NOT NULL, end_at TEXT NOT NULL, project_id INTEGER,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
        CHECK (end_at > start_at)
      ); CREATE INDEX activity_entries_start_at_idx ON activity_entries(start_at);
      CREATE INDEX activity_entries_project_id_idx ON activity_entries(project_id);`);
      db.pragma("user_version = 7");
      migrateProjectGroupsV8(db);
    })();
    return;
  }
  migrateToLatest(db);
  db.exec(`CREATE TABLE IF NOT EXISTS activity_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT, content TEXT NOT NULL,
    start_at TEXT NOT NULL, end_at TEXT NOT NULL, project_id INTEGER,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    CHECK (end_at > start_at)
  ); CREATE INDEX IF NOT EXISTS activity_entries_start_at_idx ON activity_entries(start_at);
  CREATE INDEX IF NOT EXISTS activity_entries_project_id_idx ON activity_entries(project_id);`);
  db.pragma("user_version = 7");
  migrateProjectGroupsV8(db);
}

function migrateProjectGroupsV8(db: Database.Database): void {
  db.transaction(() => {
    db.exec(`CREATE TABLE IF NOT EXISTS project_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, sort_order INTEGER NOT NULL DEFAULT 0);`);
    const columns = new Set((db.prepare("PRAGMA table_info(projects)").all() as {name:string}[]).map(c => c.name));
    if (!columns.has("group_id")) db.exec("ALTER TABLE projects ADD COLUMN group_id INTEGER REFERENCES project_groups(id) ON DELETE SET NULL");
    if (!columns.has("priority")) db.exec("ALTER TABLE projects ADD COLUMN priority INTEGER NOT NULL DEFAULT 3 CHECK(priority BETWEEN 1 AND 5)");
    if (!columns.has("sort_order")) db.exec("ALTER TABLE projects ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0");
    const groups = db.prepare("SELECT DISTINCT trim(group_name) AS legacy_group FROM projects WHERE group_name IS NOT NULL AND trim(group_name) <> '' ORDER BY 1").all() as {legacy_group:string}[];
    const insert = db.prepare("INSERT OR IGNORE INTO project_groups(name, sort_order) VALUES(?,?)");
    const find = db.prepare("SELECT id FROM project_groups WHERE name=?");
    const update = db.prepare("UPDATE projects SET group_id=? WHERE trim(group_name)=?");
    groups.forEach((group,index) => { insert.run(group.legacy_group,index); const row=find.get(group.legacy_group) as {id:number}; update.run(row.id,group.legacy_group); });
    db.pragma("user_version = 8");
  })();
}

function migrateProjectPinned(db: Database.Database): void {
  const columns = db.prepare("PRAGMA table_info(projects)").all() as { name: string }[];
  if (!columns.some((c) => c.name === "pinned")) {
    db.exec("ALTER TABLE projects ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0");
  }
}

function migrateScheduleColumns(db: Database.Database): void {
  const columns = db.prepare("PRAGMA table_info(tasks)").all() as { name: string }[];
  const existing = new Set(columns.map((column) => column.name));
  const additions = [
    ["schedule_type", "TEXT NOT NULL DEFAULT 'none'"],
    ["start_date", "TEXT"],
    ["end_date", "TEXT"],
    ["start_time", "TEXT"],
    ["end_time", "TEXT"],
  ] as const;

  for (const [name, definition] of additions) {
    if (!existing.has(name)) db.exec(`ALTER TABLE tasks ADD COLUMN ${name} ${definition}`);
  }

  db.exec(`
    UPDATE tasks
    SET schedule_type = CASE WHEN due_date IS NULL THEN 'none' ELSE 'all_day' END,
        start_date = due_date,
        end_date = due_date,
        start_time = NULL,
        end_time = NULL
  `);
}

function assertScheduleConsistency(db: Database.Database): void {
  const invalid = db.prepare(`
    SELECT COUNT(*) AS count
    FROM tasks
    WHERE NOT (
      (schedule_type = 'none' AND start_date IS NULL AND end_date IS NULL
        AND start_time IS NULL AND end_time IS NULL AND due_date IS NULL)
      OR
      (schedule_type = 'all_day' AND start_date IS NOT NULL AND end_date IS NOT NULL
        AND start_time IS NULL AND end_time IS NULL AND due_date = start_date
        AND end_date >= start_date)
      OR
      (schedule_type = 'timed' AND start_date IS NOT NULL AND end_date IS NOT NULL
        AND start_time IS NOT NULL AND end_time IS NOT NULL AND due_date = start_date)
    )
  `).pluck().get() as number;
  if (invalid !== 0) throw new Error(`排期迁移一致性检查失败: ${invalid} 条无效任务`);
}

function migrateToScheduleV1(db: Database.Database): void {
  const migrate = db.transaction(() => {
    db.exec(SCHEMA);
    migrateProjectPinned(db);
    migrateScheduleColumns(db);
    assertScheduleConsistency(db);
    db.pragma("user_version = 1");
  });
  migrate();
}

// feat-005 S-01：projects.initiatives、progress_logs.source_task_id / auto_generated
function migrateProjectInitiatives(db: Database.Database): void {
  const columns = db.prepare("PRAGMA table_info(projects)").all() as { name: string }[];
  if (!columns.some((c) => c.name === "initiatives")) {
    db.exec("ALTER TABLE projects ADD COLUMN initiatives TEXT");
  }
}

function migrateProgressLogSource(db: Database.Database): void {
  const columns = db.prepare("PRAGMA table_info(progress_logs)").all() as { name: string }[];
  if (!columns.some((c) => c.name === "source_task_id")) {
    db.exec("ALTER TABLE progress_logs ADD COLUMN source_task_id INTEGER");
  }
  if (!columns.some((c) => c.name === "auto_generated")) {
    db.exec("ALTER TABLE progress_logs ADD COLUMN auto_generated INTEGER NOT NULL DEFAULT 0");
  }
}

// feat-006 S-01：projects.kind 列（容器类型判别），幂等迁移
function migrateProjectKind(db: Database.Database): void {
  const columns = db.prepare("PRAGMA table_info(projects)").all() as { name: string }[];
  if (!columns.some((c) => c.name === "kind")) {
    db.exec("ALTER TABLE projects ADD COLUMN kind TEXT NOT NULL DEFAULT 'project'");
  }
}

// feat-008 S-01：旧任务去向无法从旧字段可靠推断，统一保留为待处理收件箱事项。
function migrateGtdState(db: Database.Database): void {
  const columns = db.prepare("PRAGMA table_info(tasks)").all() as { name: string }[];
  if (!columns.some((c) => c.name === "gtd_state")) {
    db.exec("ALTER TABLE tasks ADD COLUMN gtd_state TEXT NOT NULL DEFAULT 'inbox'");
  }
  if (!columns.some((c) => c.name === "waiting_for")) {
    db.exec("ALTER TABLE tasks ADD COLUMN waiting_for TEXT");
  }
  if (!columns.some((c) => c.name === "review_date")) {
    db.exec("ALTER TABLE tasks ADD COLUMN review_date TEXT");
  }
}

function migrateToLatest(db: Database.Database): void {
  db.transaction(() => {
    if ((db.pragma("user_version", { simple: true }) as number) < 1) migrateToScheduleV1(db);
    const columns = db.prepare("PRAGMA table_info(projects)").all() as { name: string }[];
    if (!columns.some((column) => column.name === "icon")) {
      db.exec("ALTER TABLE projects ADD COLUMN icon TEXT NOT NULL DEFAULT 'folder'");
    }
    migrateProjectInitiatives(db);
    migrateProgressLogSource(db);
    migrateProjectKind(db);
    migrateGtdState(db);
    db.exec(`CREATE TABLE weekly_plans (
      week_start TEXT PRIMARY KEY,
      content TEXT NOT NULL,
      revision INTEGER NOT NULL CHECK (revision > 0),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`);
    db.pragma("user_version = 6");
  })();
}

export async function initializeDatabase(
  db: Database.Database,
  dbPath: string,
  existedBeforeOpen: boolean,
  now = new Date()
): Promise<void> {
  const version = db.pragma("user_version", { simple: true }) as number;
  if (version > 8) throw new Error("数据库版本高于当前程序支持的版本");
  if (version === 8) return;

  const migrateActivityEntries = () => {
    db.exec(`CREATE TABLE IF NOT EXISTS activity_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT, content TEXT NOT NULL,
      start_at TEXT NOT NULL, end_at TEXT NOT NULL, project_id INTEGER,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      CHECK (end_at > start_at)
    ); CREATE INDEX IF NOT EXISTS activity_entries_start_at_idx ON activity_entries(start_at);
    CREATE INDEX IF NOT EXISTS activity_entries_project_id_idx ON activity_entries(project_id);`);
    db.pragma("user_version = 7");
    migrateProjectGroupsV8(db);
  };

  if (!existedBeforeOpen || dbPath === ":memory:") {
    migrateToLatest(db);
    migrateActivityEntries();
    return;
  }

  await runMigrationWithBackup(db, dbPath, () => {
    if (version < 6) migrateToLatest(db);
    migrateActivityEntries();
  }, now);
}
