import Database from 'better-sqlite3';
import { config } from './config';

// SQLite for zero-config local dev. Schema uses ANSI types so it ports to Postgres
// by replacing this module with a `pg` Pool wrapper of the same surface.
export const db = new Database(config.dbPath);
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  name TEXT,
  provider TEXT DEFAULT 'local',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS holdings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  quantity REAL NOT NULL,
  avg_cost REAL NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  UNIQUE(user_id, symbol)
);

CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  op TEXT NOT NULL CHECK(op IN ('>', '<')),
  threshold REAL NOT NULL,
  triggered INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS price_history (
  symbol TEXT NOT NULL,
  ts INTEGER NOT NULL,
  price REAL NOT NULL,
  PRIMARY KEY (symbol, ts)
);
`);

export type UserRow = {
  id: number;
  email: string;
  password_hash: string | null;
  name: string | null;
  provider: string;
  created_at: string;
};

export type HoldingRow = {
  id: number;
  user_id: number;
  symbol: string;
  quantity: number;
  avg_cost: number;
  created_at: string;
};

export type AlertRow = {
  id: number;
  user_id: number;
  symbol: string;
  op: '>' | '<';
  threshold: number;
  triggered: 0 | 1;
  created_at: string;
};
