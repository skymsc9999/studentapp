import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
});

export const students = sqliteTable('students', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  email: text('email').notNull(),
  grade: integer('grade').notNull(),
});

export const subjects = sqliteTable('subjects', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  orderIndex: integer('order_index').notNull(),
});

export const chapters = sqliteTable('chapters', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  subjectId: integer('subject_id')
    .notNull()
    .references(() => subjects.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  orderIndex: integer('order_index').notNull(),
  completed: integer('completed').notNull().default(0),
  completedAt: text('completed_at'),
});

export const timetableEntries = sqliteTable('timetable_entries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull(),
  subjectId: integer('subject_id')
    .notNull()
    .references(() => subjects.id, { onDelete: 'cascade' }),
  chapterId: integer('chapter_id').references(() => chapters.id, {
    onDelete: 'set null',
  }),
  minutes: integer('minutes').notNull().default(120),
  status: text('status').notNull().default('planned'), // planned | done | missed
  note: text('note'),
});

export const chapterStates = sqliteTable('chapter_states', {
  chapterId: integer('chapter_id')
    .primaryKey()
    .references(() => chapters.id, { onDelete: 'cascade' }),
  status: text('status').notNull().default('pending'), // pending | learning | done | needs_revision
  notes: text('notes'),
  revisionCount: integer('revision_count').notNull().default(0),
  lastStudiedAt: text('last_studied_at'),
});

export const studyLogs = sqliteTable('study_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull(), // YYYY-MM-DD
  subjectId: integer('subject_id')
    .notNull()
    .references(() => subjects.id, { onDelete: 'cascade' }),
  chapterId: integer('chapter_id').references(() => chapters.id, {
    onDelete: 'set null',
  }),
  minutes: integer('minutes').notNull(),
  note: text('note'),
});

export const sessions = sqliteTable('sessions', {
  token: text('token').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  createdAt: text('created_at').notNull(),
});

export const revisionSheets = sqliteTable('revision_sheets', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  topic: text('topic').notNull(),
  progress: text('progress', { mode: 'json' }).notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.topic] })]);

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export type UserRow = typeof users.$inferSelect;
export type StudentRow = typeof students.$inferSelect;
export type SubjectRow = typeof subjects.$inferSelect;
export type ChapterRow = typeof chapters.$inferSelect;
export type TimetableEntryRow = typeof timetableEntries.$inferSelect;
