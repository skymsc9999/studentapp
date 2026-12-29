import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, eq } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { chapters, chapterStates, subjects } from '../database/schema.js';
import * as schema from '../database/schema.js';

type Db = BetterSQLite3Database<typeof schema>;

export interface SyllabusChapter {
  id: number;
  title: string;
  orderIndex: number;
  completed: boolean;
  status: string;
  notes: string | null;
  revisionCount: number;
}

export interface SyllabusSubject {
  id: number;
  name: string;
  orderIndex: number;
  total: number;
  completed: number;
  chapters: SyllabusChapter[];
}

const VALID_STATUSES = ['pending', 'learning', 'done', 'needs_revision'];

@Injectable()
export class SyllabusService {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  getSyllabus(): SyllabusSubject[] {
    const subs = this.db
      .select()
      .from(subjects)
      .orderBy(asc(subjects.orderIndex))
      .all();
    return subs.map((s) => {
      const chs = this.db
        .select({
          id: chapters.id,
          title: chapters.title,
          orderIndex: chapters.orderIndex,
          completed: chapters.completed,
          status: chapterStates.status,
          notes: chapterStates.notes,
          revisionCount: chapterStates.revisionCount,
        })
        .from(chapters)
        .leftJoin(chapterStates, eq(chapterStates.chapterId, chapters.id))
        .where(eq(chapters.subjectId, s.id))
        .orderBy(asc(chapters.orderIndex))
        .all();
      const done = chs.filter((c) => c.completed === 1).length;
      return {
        id: s.id,
        name: s.name,
        orderIndex: s.orderIndex,
        total: chs.length,
        completed: done,
        chapters: chs.map((c) => ({
          id: c.id,
          title: c.title,
          orderIndex: c.orderIndex,
          completed: c.completed === 1,
          status: c.status ?? 'pending',
          notes: c.notes ?? null,
          revisionCount: c.revisionCount ?? 0,
        })),
      };
    });
  }

  private toChapter(row: {
    id: number;
    title: string;
    orderIndex: number;
    completed: number;
    status: string | null;
    notes: string | null;
    revisionCount: number | null;
  }): SyllabusChapter {
    return {
      id: row.id,
      title: row.title,
      orderIndex: row.orderIndex,
      completed: row.completed === 1,
      status: row.status ?? 'pending',
      notes: row.notes ?? null,
      revisionCount: row.revisionCount ?? 0,
    };
  }

  private findChapterRow(id: number) {
    const rows = this.db
      .select({
        id: chapters.id,
        title: chapters.title,
        orderIndex: chapters.orderIndex,
        completed: chapters.completed,
        subjectId: chapters.subjectId,
        status: chapterStates.status,
        notes: chapterStates.notes,
        revisionCount: chapterStates.revisionCount,
      })
      .from(chapters)
      .leftJoin(chapterStates, eq(chapterStates.chapterId, chapters.id))
      .where(eq(chapters.id, id))
      .all();
    return rows[0];
  }

  private upsertState(
    chapterId: number,
    patch: { status?: string; notes?: string | null; bumpRevision?: boolean },
  ) {
    const existing = this.db
      .select()
      .from(chapterStates)
      .where(eq(chapterStates.chapterId, chapterId))
      .all()[0];
    const now = new Date().toISOString();
    if (existing) {
      this.db
        .update(chapterStates)
        .set({
          status: patch.status ?? existing.status,
          notes: patch.notes !== undefined ? patch.notes : existing.notes,
          revisionCount:
            (existing.revisionCount ?? 0) + (patch.bumpRevision ? 1 : 0),
          lastStudiedAt: patch.bumpRevision ? now : existing.lastStudiedAt,
        })
        .where(eq(chapterStates.chapterId, chapterId))
        .run();
    } else {
      this.db
        .insert(chapterStates)
        .values({
          chapterId,
          status: patch.status ?? 'pending',
          notes: patch.notes ?? null,
          revisionCount: patch.bumpRevision ? 1 : 0,
          lastStudiedAt: patch.bumpRevision ? now : null,
        })
        .run();
    }
  }

  setChapterCompleted(id: number, completed: boolean): SyllabusChapter {
    const rows = this.db
      .update(chapters)
      .set({
        completed: completed ? 1 : 0,
        completedAt: completed ? new Date().toISOString() : null,
      })
      .where(eq(chapters.id, id))
      .returning()
      .all();
    const row = rows[0];
    if (!row) throw new NotFoundException(`Chapter ${id} not found`);
    this.upsertState(id, { status: completed ? 'done' : 'pending' });
    return this.toChapter({ ...row, status: completed ? 'done' : 'pending', notes: null, revisionCount: 0 });
  }

  setChapterState(
    id: number,
    patch: { status?: string; notes?: string | null; revise?: boolean },
  ): SyllabusChapter {
    const row = this.findChapterRow(id);
    if (!row) throw new NotFoundException(`Chapter ${id} not found`);

    if (patch.status !== undefined) {
      if (!VALID_STATUSES.includes(patch.status)) {
        throw new NotFoundException(`Invalid status "${patch.status}"`);
      }
      this.upsertState(id, { status: patch.status, notes: patch.notes, bumpRevision: patch.revise });
      // Keep chapters.completed in sync for the simple tracker views.
      const done = patch.status === 'done' ? 1 : patch.status === 'pending' ? 0 : row.completed;
      if (done !== row.completed) {
        this.db
          .update(chapters)
          .set({ completed: done, completedAt: done ? new Date().toISOString() : null })
          .where(eq(chapters.id, id))
          .run();
      }
    } else {
      this.upsertState(id, { notes: patch.notes, bumpRevision: patch.revise });
    }

    const fresh = this.findChapterRow(id);
    return this.toChapter(fresh!);
  }
}
