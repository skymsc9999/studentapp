import { Global, Module, OnModuleInit } from '@nestjs/common';
import { DrizzleModule } from '@nestjs/drizzle';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import * as schema from './schema.js';
import { CHAPTER_SEEDS, SUBJECT_SEEDS } from './seeds.js';
import { STUDY_SCHEMA } from './study-schema.js';

const dbPath = resolve(process.cwd(), 'data', 'app.db');
mkdirSync(dirname(dbPath), { recursive: true });

const sqlite = new Database(dbPath);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');

export const db = drizzle(sqlite, { schema });

const CREATE_TABLES = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  grade INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS subjects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  order_index INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS chapters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT
);
CREATE TABLE IF NOT EXISTS timetable_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  chapter_id INTEGER REFERENCES chapters(id) ON DELETE SET NULL,
  minutes INTEGER NOT NULL DEFAULT 120,
  status TEXT NOT NULL DEFAULT 'planned',
  note TEXT
);
CREATE INDEX IF NOT EXISTS idx_chapters_subject ON chapters(subject_id);
CREATE INDEX IF NOT EXISTS idx_timetable_date ON timetable_entries(date);
CREATE TABLE IF NOT EXISTS chapter_states (
  chapter_id INTEGER PRIMARY KEY REFERENCES chapters(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  notes TEXT,
  revision_count INTEGER NOT NULL DEFAULT 0,
  last_studied_at TEXT
);
CREATE TABLE IF NOT EXISTS study_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  chapter_id INTEGER REFERENCES chapters(id) ON DELETE SET NULL,
  minutes INTEGER NOT NULL,
  note TEXT
);
CREATE INDEX IF NOT EXISTS idx_study_logs_date ON study_logs(date);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS revision_sheets (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  progress TEXT NOT NULL,
  PRIMARY KEY(user_id, topic)
);
`;

@Global()
@Module({
  imports: [DrizzleModule.forRoot({ db })],
  exports: [DrizzleModule],
})
export class DatabaseModule implements OnModuleInit {
  onModuleInit() {
    sqlite.exec(CREATE_TABLES);
    sqlite.exec(STUDY_SCHEMA);
    this.seedSyllabus();
  }

  private seedSyllabus() {
    const subjectCount = sqlite
      .prepare('SELECT COUNT(*) AS c FROM subjects')
      .get() as { c: number };
    if (subjectCount.c > 0) return;

    const insertSubject = sqlite.prepare(
      'INSERT INTO subjects (name, order_index) VALUES (?, ?)',
    );
    const insertChapter = sqlite.prepare(
      'INSERT INTO chapters (subject_id, title, order_index) VALUES (?, ?, ?)',
    );
    const tx = sqlite.transaction(() => {
      for (const s of SUBJECT_SEEDS) {
        const { lastInsertRowid } = insertSubject.run(s.name, s.orderIndex);
        const titles = CHAPTER_SEEDS[s.name] ?? [];
        titles.forEach((title, i) =>
          insertChapter.run(lastInsertRowid, title, i + 1),
        );
      }
    });
    tx();
    this.seedSettings();
  }

  private seedSettings() {
    const count = sqlite
      .prepare('SELECT COUNT(*) AS c FROM settings')
      .get() as { c: number };
    if (count.c > 0) return;
    const insert = sqlite.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
    const tx = sqlite.transaction(() => {
      insert.run('exam_date', '2027-05-02'); // expected NEET 2027 date
      insert.run('daily_hours', '14');
    });
    tx();
  }
}
