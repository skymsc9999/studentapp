import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { chapters, subjects, timetableEntries } from '../database/schema.js';
import * as schema from '../database/schema.js';

type Db = BetterSQLite3Database<typeof schema>;

export interface TimetableEntry {
  id: number;
  date: string;
  subjectId: number;
  subjectName: string;
  chapterId: number | null;
  chapterTitle: string | null;
  minutes: number;
  status: string;
  note: string | null;
}

export interface GeneratePlanDto {
  from: string; // YYYY-MM-DD
  days?: number;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Weighted rotation: Physics 30%, Chemistry 30%, Botany 20%, Zoology 20%.
const PLAN_PATTERN = [
  'Physics',
  'Chemistry',
  'Botany',
  'Zoology',
  'Physics',
  'Chemistry',
  'Botany',
  'Zoology',
  'Physics',
  'Chemistry',
];

@Injectable()
export class TimetableService {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  private toEntry(row: {
    id: number;
    date: string;
    subjectId: number;
    chapterId: number | null;
    minutes: number;
    status: string;
    note: string | null;
    subjectName: string;
    chapterTitle: string | null;
  }): TimetableEntry {
    return {
      id: row.id,
      date: row.date,
      subjectId: row.subjectId,
      subjectName: row.subjectName,
      chapterId: row.chapterId,
      chapterTitle: row.chapterTitle,
      minutes: row.minutes,
      status: row.status,
      note: row.note,
    };
  }

  private joinedRows() {
    return this.db
      .select({
        id: timetableEntries.id,
        date: timetableEntries.date,
        subjectId: timetableEntries.subjectId,
        subjectName: subjects.name,
        chapterId: timetableEntries.chapterId,
        chapterTitle: chapters.title,
        minutes: timetableEntries.minutes,
        status: timetableEntries.status,
        note: timetableEntries.note,
      })
      .from(timetableEntries)
      .innerJoin(subjects, eq(timetableEntries.subjectId, subjects.id))
      .leftJoin(chapters, eq(timetableEntries.chapterId, chapters.id));
  }

  getRange(from: string, to: string): TimetableEntry[] {
    if (!DATE_RE.test(from) || !DATE_RE.test(to)) {
      throw new NotFoundException('Dates must be YYYY-MM-DD');
    }
    return this.joinedRows()
      .where(and(gte(timetableEntries.date, from), lte(timetableEntries.date, to)))
      .orderBy(asc(timetableEntries.date), asc(timetableEntries.id))
      .all()
      .map((r) => this.toEntry(r));
  }

  generatePlan(dto: GeneratePlanDto,userId=0): { created: number } {
    if (!DATE_RE.test(dto.from)) {
      throw new NotFoundException('`from` must be YYYY-MM-DD');
    }
    const days = Math.min(Math.max(dto.days ?? 7, 1), 90);

    // Pending chapters per subject, in syllabus order.
    const pending = new Map<number, typeof chapters.$inferSelect[]>();
    const allSubjects = this.db.select().from(subjects).all();
    for (const s of allSubjects) {
      const rows = this.db
        .select()
        .from(chapters)
        .where(and(eq(chapters.subjectId, s.id),sql`${chapters.id} IN (SELECT id FROM study_catalog WHERE canonical_id=id)
          AND ${chapters.id} NOT IN (SELECT chapter_id FROM chapter_progress WHERE user_id=${userId} AND initial_date IS NOT NULL)`))
        .orderBy(asc(chapters.orderIndex))
        .all()
        .filter((c) => c.completed !== 1);
      pending.set(s.id, rows);
    }
    const subjectByName = new Map(allSubjects.map((s) => [s.name, s.id]));
    const nameById = new Map(allSubjects.map((s) => [s.id, s.name]));

    const end = new Date(dto.from + 'T00:00:00Z');
    end.setUTCDate(end.getUTCDate() + days - 1);
    const to = end.toISOString().slice(0, 10);

    // Clear only 'planned' entries in the range; keep done/missed history.
    this.db
      .delete(timetableEntries)
      .where(
        and(
          eq(timetableEntries.status, 'planned'),
          gte(timetableEntries.date, dto.from),
          lte(timetableEntries.date, to),
        ),
      )
      .run();

    const cursors = new Map<number, number>();
    let created = 0;
    for (let d = 0; d < days; d++) {
      const date = new Date(dto.from + 'T00:00:00Z');
      date.setUTCDate(date.getUTCDate() + d);
      const dateStr = date.toISOString().slice(0, 10);

      // Walk the weighted pattern until a subject with pending chapters is found.
      for (let k = 0; k < PLAN_PATTERN.length; k++) {
        const subjectName = PLAN_PATTERN[(d + k) % PLAN_PATTERN.length];
        const subjectId = subjectByName.get(subjectName);
        if (!subjectId) continue;
        const list = pending.get(subjectId) ?? [];
        const cursor = cursors.get(subjectId) ?? 0;
        const chapter = list[cursor];
        if (!chapter) continue;
        cursors.set(subjectId, cursor + 1);
        this.db
          .insert(timetableEntries)
          .values({
            date: dateStr,
            subjectId,
            chapterId: chapter.id,
            minutes: 120,
            status: 'planned',
          })
          .run();
        created++;
        break;
      }
    }
    return { created };
  }

  updateEntry(
    id: number,
    patch: { status?: string; minutes?: number; note?: string },
  ): TimetableEntry {
    const allowed = ['planned', 'done', 'missed'];
    if (patch.status && !allowed.includes(patch.status)) {
      throw new NotFoundException(`Invalid status "${patch.status}"`);
    }
    const rows = this.db
      .update(timetableEntries)
      .set({
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.minutes !== undefined ? { minutes: patch.minutes } : {}),
        ...(patch.note !== undefined ? { note: patch.note } : {}),
      })
      .where(eq(timetableEntries.id, id))
      .returning()
      .all();
    const row = rows[0];
    if (!row) throw new NotFoundException(`Timetable entry ${id} not found`);
    return this.toEntry({
      ...row,
      subjectName: nameByIdSafe(this.db, row.subjectId),
      chapterTitle: row.chapterId
        ? chapterTitleSafe(this.db, row.chapterId)
        : null,
    });
  }
}

function nameByIdSafe(db: BetterSQLite3Database<typeof schema>, id: number) {
  return db.select().from(subjects).where(eq(subjects.id, id)).all()[0]?.name ?? '';
}

function chapterTitleSafe(db: BetterSQLite3Database<typeof schema>, id: number) {
  return db.select().from(chapters).where(eq(chapters.id, id)).all()[0]?.title ?? null;
}
