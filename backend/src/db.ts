import { DatabaseSync } from 'node:sqlite';

const dbPath = process.env.DB_PATH ?? './sleep.db';

function open(): DatabaseSync {
  try {
    return new DatabaseSync(dbPath);
  } catch (err) {
    throw new Error(`Failed to open SQLite database at "${dbPath}"`, { cause: err });
  }
}

const db = open();

function exec(sql: string, description: string): void {
  try {
    db.exec(sql);
  } catch (err) {
    throw new Error(`Database initialization failed (${description})`, { cause: err });
  }
}

exec('PRAGMA journal_mode = WAL', 'enable WAL journal');
exec('PRAGMA foreign_keys = ON', 'enable foreign keys');

const foreignKeys = db.prepare('PRAGMA foreign_keys').get() as unknown as
  | { foreign_keys: number }
  | undefined;
if (foreignKeys?.foreign_keys !== 1) {
  // Account deletion relies on ON DELETE CASCADE to remove sleep sessions.
  throw new Error('Refusing to start: SQLite foreign key enforcement is off');
}

exec(
  `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS sleep_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    started_at TEXT NOT NULL,
    ended_at TEXT NOT NULL,
    quality_rating INTEGER CHECK(quality_rating BETWEEN 1 AND 5),
    notes TEXT,
    source TEXT NOT NULL DEFAULT 'manual',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user_started
    ON sleep_sessions(user_id, started_at DESC);
`,
  'create schema',
);

export default db;
