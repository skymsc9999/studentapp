import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import { istDay } from './study.service.js';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import {
  chapters,
  chapterStates,
  settings,
  studyLogs,
  subjects,
  timetableEntries,
} from '../database/schema.js';
import * as schema from '../database/schema.js';

type Db = BetterSQLite3Database<typeof schema>;

export interface PlanConfig {
  examDate: string;
  dailyHours: number;
}

export interface PlanSummary {
  examDate: string;
  dailyHours: number;
  daysLeft: number;
  totalChapters: number;
  done: number;
  learning: number;
  needsRevision: number;
  pending: number;
  hoursAllTime: number;
  hoursToday: number;
  hoursLast7: { date: string; minutes: number }[];
  plannedTodayMinutes: number;
}

export interface StudyLog {
  id: number;
  date: string;
  subjectId: number;
  subjectName: string;
  chapterId: number | null;
  chapterTitle: string | null;
  minutes: number;
  note: string | null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86400000;

function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}

function daysBetween(from: string, to: string): number {
  return Math.round(
    (new Date(to + 'T00:00:00Z').getTime() -
      new Date(from + 'T00:00:00Z').getTime()) /
      DAY_MS,
  );
}

const REVISION_MINUTES = 120;
const PYQ_MINUTES = 120;

@Injectable()
export class PlanService {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  private getSetting(key: string, fallback: string): string {
    const row = this.db
      .select()
      .from(settings)
      .where(eq(settings.key, key))
      .all()[0];
    return row?.value ?? fallback;
  }

  getConfig(): PlanConfig {
    return {
      examDate: this.getSetting('exam_date', '2027-05-02'),
      dailyHours: Number(this.getSetting('daily_hours', '14')),
    };
  }

  setConfig(dto: { examDate?: string; dailyHours?: number }): PlanConfig {
    if (dto.examDate !== undefined) {
      if (!DATE_RE.test(dto.examDate)) {
        throw new NotFoundException('examDate must be YYYY-MM-DD');
      }
      this.db
        .insert(settings)
        .values({ key: 'exam_date', value: dto.examDate })
        .onConflictDoUpdate({ target: settings.key, set: { value: dto.examDate } })
        .run();
    }
    if (dto.dailyHours !== undefined) {
      const h = Math.min(Math.max(dto.dailyHours, 4), 16);
      this.db
        .insert(settings)
        .values({ key: 'daily_hours', value: String(h) })
        .onConflictDoUpdate({ target: settings.key, set: { value: String(h) } })
        .run();
    }
    return this.getConfig();
  }

  private chapterRowsWithState() {
    return this.db
      .select({
        id: chapters.id,
        subjectId: chapters.subjectId,
        subjectName: subjects.name,
        title: chapters.title,
        orderIndex: chapters.orderIndex,
        completed: chapters.completed,
        status: chapterStates.status,
        notes: chapterStates.notes,
        revisionCount: chapterStates.revisionCount,
        lastStudiedAt: chapterStates.lastStudiedAt,
      })
      .from(chapters)
      .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
      .leftJoin(chapterStates, eq(chapterStates.chapterId, chapters.id));
  }

  getSummary(): PlanSummary {
    const cfg = this.getConfig();
    const today = istDay();
    const daysLeft = Math.max(0, daysBetween(today, cfg.examDate));

    const rows = this.chapterRowsWithState().all();
    const count = (fn: (r: (typeof rows)[number]) => boolean) =>
      rows.filter(fn).length;

    const logs = this.db.select().from(studyLogs).all();
    const hoursOf = (pred: (l: (typeof logs)[number]) => boolean) =>
      Math.round(
        (logs.filter(pred).reduce((a, l) => a + l.minutes, 0) / 60) * 10,
      ) / 10;

    const plannedToday = this.db
      .select({ m: timetableEntries.minutes })
      .from(timetableEntries)
      .where(eq(timetableEntries.date, today))
      .all()
      .reduce((a, r) => a + r.m, 0);

    const last7: { date: string; minutes: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(today, -i);
      last7.push({
        date: d,
        minutes: logs.filter((l) => l.date === d).reduce((a, l) => a + l.minutes, 0),
      });
    }

    return {
      examDate: cfg.examDate,
      dailyHours: cfg.dailyHours,
      daysLeft,
      totalChapters: rows.length,
      done: count((r) => r.status === 'done' || r.completed === 1),
      learning: count((r) => r.status === 'learning'),
      needsRevision: count((r) => r.status === 'needs_revision'),
      pending: count(
        (r) => r.status !== 'done' && r.status !== 'needs_revision' && r.completed !== 1,
      ),
      hoursAllTime: hoursOf(() => true),
      hoursToday: hoursOf((l) => l.date === today),
      hoursLast7: last7,
      plannedTodayMinutes: plannedToday,
    };
  }

  generatePlan(userId=0): { created: number; days: number; examDate: string } {
    const cfg = this.getConfig();
    const today = istDay();
    const end = addDays(cfg.examDate, -1);
    if (end < today) {
      throw new NotFoundException('Exam date has already passed');
    }
    const totalDays = daysBetween(today, end) + 1;

    // Clear only 'planned' entries in the range; keep history.
    this.db
      .delete(timetableEntries)
      .where(
        and(
          eq(timetableEntries.status, 'planned'),
          gte(timetableEntries.date, today),
          lte(timetableEntries.date, end),
        ),
      )
      .run();

    const allSubjects = this.db.select().from(subjects).orderBy(asc(subjects.orderIndex)).all();
    const subjectIdByName = new Map(allSubjects.map((s) => [s.name, s.id]));

    const rows = this.chapterRowsWithState().where(sql`${chapters.id} IN (SELECT id FROM study_catalog WHERE canonical_id=id)`).all();
    const studied = new Set(this.db.all<{chapter_id:number}>(sql`SELECT chapter_id FROM chapter_progress WHERE user_id=${userId} AND initial_date IS NOT NULL`).map(row=>row.chapter_id));
    const isDone = (r: (typeof rows)[number]) =>
      r.status === 'done' || r.completed === 1 || studied.has(r.id);

    // New chapters are spread evenly across the first ~5-6 weeks; the
    // remaining ~12 weeks go to problem-solving, revision and mocks.
    const contentDays = Math.max(21, Math.floor(totalDays * 0.36));
    const chaptersByDay = new Map<number, Map<number, typeof rows>>(); // subjectId -> dayOffset -> chapters
    for (const s of allSubjects) {
      const pending = rows
        .filter((r) => r.subjectId === s.id && !isDone(r))
        .sort((a, b) => a.orderIndex - b.orderIndex);
      const byDay = new Map<number, typeof rows>();
      pending.forEach((ch, i) => {
        const offset = Math.min(
          contentDays - 1,
          Math.floor((i * contentDays) / Math.max(pending.length, 1)),
        );
        const list = byDay.get(offset) ?? [];
        list.push(ch);
        byDay.set(offset, list);
      });
      chaptersByDay.set(s.id, byDay);
    }

    // Revision queues per subject: needs_revision first, then done, then
    // least-recently studied. A global fallback covers subjects that run dry.
    const revRank = (s?: string | null) =>
      s === 'needs_revision' ? 0 : s === 'done' ? 1 : s === 'learning' ? 2 : 3;
    const bySubjectRev = new Map<number, typeof rows>();
    for (const s of allSubjects) {
      bySubjectRev.set(
        s.id,
        rows
          .filter(
            (r) =>
              r.subjectId === s.id &&
              (isDone(r) || r.status === 'needs_revision' || r.status === 'learning'),
          )
          .sort(
            (a, b) =>
              revRank(a.status) - revRank(b.status) ||
              (a.lastStudiedAt ?? '').localeCompare(b.lastStudiedAt ?? ''),
          ),
      );
    }
    const globalRev = [...rows]
      .filter((r) => isDone(r) || r.status === 'needs_revision' || r.status === 'learning')
      .sort(
        (a, b) =>
          revRank(a.status) - revRank(b.status) ||
          (a.lastStudiedAt ?? '').localeCompare(b.lastStudiedAt ?? ''),
      );
    const revCursors = new Map<number, number>();
    let globalCursor = 0;

    const nextRevision = (subjectId?: number) => {
      if (subjectId !== undefined) {
        const q = bySubjectRev.get(subjectId) ?? [];
        const c = revCursors.get(subjectId) ?? 0;
        if (c < q.length) {
          revCursors.set(subjectId, c + 1);
          return q[c];
        }
      }
      if (globalRev.length) {
        const ch = globalRev[globalCursor % globalRev.length];
        globalCursor++;
        return ch;
      }
      return undefined;
    };

    const dailyMinutes = Number(this.getSetting(`goal:${userId}`, String(cfg.dailyHours))) * 60;
    const retained = new Map(this.db.all<{date:string; minutes:number}>(sql`
      SELECT date, sum(minutes) AS minutes FROM timetable_entries
      WHERE date BETWEEN ${today} AND ${end} AND status != 'planned' GROUP BY date
    `).map(r=>[r.date,r.minutes]));
    const SUBJECT_BLOCK: Record<string, number> = {
      Physics: 180,
      Chemistry: 180,
      Botany: 120,
      Zoology: 120,
    };

    let created = 0;
    for (let d = 0; d < totalDays; d++) {
      const date = addDays(today, d);
      const phase =
        d < contentDays * 0.5
          ? 'foundation'
          : d < contentDays || d < Math.floor(totalDays * 0.8)
            ? 'problem-solving'
            : 'revision';
      const dow = new Date(date + 'T00:00:00Z').getUTCDay();
      const available = dailyMinutes - (retained.get(date) ?? 0);
      if (available <= 0) continue;
      const isMockDay = phase === 'revision' && dow === 0 && available >= 200;
      const isContent = d < contentDays;

      let used = 0;
      const entries: { subjectId: number; chapterId: number | null; minutes: number; note: string }[] = [];
      const add = (
        subjectName: string,
        chapterId: number | null,
        minutes: number,
        note: string,
      ) => {
        const subjectId = subjectIdByName.get(subjectName);
        if (!subjectId || minutes <= 0) return;
        entries.push({ subjectId, chapterId, minutes, note });
        used += minutes;
      };

      if (isMockDay) {
        add('Physics', null, 200, 'mock:full-length');
      }

      for (const s of allSubjects) {
        const budget = SUBJECT_BLOCK[s.name] ?? 120;
        if (isContent) {
          const todays = chaptersByDay.get(s.id)?.get(d) ?? [];
          if (todays.length > 0) {
            const per = Math.max(30, Math.floor(budget / todays.length));
            for (const ch of todays) {
              add(s.name, ch.id, per, phase);
            }
          } else {
            const rev = nextRevision(s.id);
            if (rev) add(s.name, rev.id, budget, 'revision');
          }
        } else {
          const rev = nextRevision(s.id);
          if (rev) add(s.name, rev.id, budget, 'revision');
        }
      }

      // Fixed daily slots: spaced revision + PYQ practice.
      const revSubject = allSubjects[d % allSubjects.length].name;
      const revCh = nextRevision(subjectIdByName.get(revSubject));
      if (!isMockDay) {
        add(revSubject, revCh?.id ?? null, REVISION_MINUTES, 'daily-revision');
        add(revSubject, null, PYQ_MINUTES, 'pyq-practice');
      }

      // Top up to the daily target: extra revision first, then guided
      // self-study blocks, PYQ only as a last resort.
      let guard = 0;
      const template = Math.max(840, available);
      while (template > used && guard++ < 14) {
        const fill = Math.min(120, template - used);
        const ch = nextRevision();
        if (ch) {
          add(ch.subjectName, ch.id, fill, 'revision');
        } else {
          const subj = allSubjects[(d + guard) % allSubjects.length];
          add(subj.name, null, fill, 'self-study');
        }
      }

      // Scale the template, not a full-length mock. Round cumulative boundaries
      // so even a fractional-hour goal adds up to the exact minute.
      const fixed = isMockDay ? 200 : 0;
      let planned = 0;
      let allocated = 0;
      for (const e of entries) {
        if (e.note !== 'mock:full-length') {
          planned += e.minutes;
          const until = Math.round(planned * (available - fixed) / (used - fixed));
          e.minutes = until - allocated;
          allocated = until;
          if (!e.minutes) continue;
        }
        this.db
          .insert(timetableEntries)
          .values({
            date,
            subjectId: e.subjectId,
            chapterId: e.chapterId,
            minutes: e.minutes,
            status: 'planned',
            note: e.note,
          })
          .run();
        created++;
      }
    }

    return { created, days: totalDays, examDate: cfg.examDate };
  }

  // ---- Study logs ----

  private logRows() {
    return this.db
      .select({
        id: studyLogs.id,
        date: studyLogs.date,
        subjectId: studyLogs.subjectId,
        subjectName: subjects.name,
        chapterId: studyLogs.chapterId,
        chapterTitle: chapters.title,
        minutes: studyLogs.minutes,
        note: studyLogs.note,
      })
      .from(studyLogs)
      .innerJoin(subjects, eq(studyLogs.subjectId, subjects.id))
      .leftJoin(chapters, eq(studyLogs.chapterId, chapters.id));
  }

  getStudyLogs(from: string, to: string): StudyLog[] {
    if (!DATE_RE.test(from) || !DATE_RE.test(to)) {
      throw new NotFoundException('Dates must be YYYY-MM-DD');
    }
    return this.logRows()
      .where(and(gte(studyLogs.date, from), lte(studyLogs.date, to)))
      .orderBy(asc(studyLogs.date), asc(studyLogs.id))
      .all();
  }

  createStudyLog(dto: {
    date: string;
    subjectId: number;
    chapterId?: number | null;
    minutes: number;
    note?: string;
  }): StudyLog {
    if (!DATE_RE.test(dto.date)) {
      throw new NotFoundException('date must be YYYY-MM-DD');
    }
    if (!dto.minutes || dto.minutes <= 0 || dto.minutes > 1440) {
      throw new NotFoundException('minutes must be between 1 and 1440');
    }
    const subject = this.db
      .select()
      .from(subjects)
      .where(eq(subjects.id, dto.subjectId))
      .all()[0];
    if (!subject) throw new NotFoundException(`Subject ${dto.subjectId} not found`);

    const id = Number(
      this.db
        .insert(studyLogs)
        .values({
          date: dto.date,
          subjectId: dto.subjectId,
          chapterId: dto.chapterId ?? null,
          minutes: dto.minutes,
          note: dto.note ?? null,
        })
        .run().lastInsertRowid,
    );
    return this.logRows().where(eq(studyLogs.id, id)).all()[0]!;
  }

  deleteStudyLog(id: number): void {
    const res = this.db.delete(studyLogs).where(eq(studyLogs.id, id)).run();
    if (res.changes === 0) {
      throw new NotFoundException(`Study log ${id} not found`);
    }
  }
}
