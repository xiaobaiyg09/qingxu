import Database from "better-sqlite3";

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
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  project_id INTEGER,
  status TEXT NOT NULL DEFAULT 'todo',
  priority TEXT NOT NULL DEFAULT 'none',
  due_date TEXT,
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
  created_at TEXT NOT NULL
);
`;

export function initDb(db: Database.Database): void {
  db.exec(SCHEMA);
  migrateDb(db);
}

// 轻量迁移：给已存在的表补齐后加的字段（CREATE TABLE IF NOT EXISTS 不会改老库）。
function migrateDb(db: Database.Database): void {
  const columns = db.prepare("PRAGMA table_info(projects)").all() as { name: string }[];
  if (!columns.some((c) => c.name === "pinned")) {
    db.exec("ALTER TABLE projects ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0");
  }
}
