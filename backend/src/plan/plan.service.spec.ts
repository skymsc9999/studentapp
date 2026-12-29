import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { chapters, settings, subjects, timetableEntries } from '../database/schema.js';
import { makeTestDb } from '../testing/test-db.js';
import { PlanService } from './plan.service.js';

function makeService() {
  const db = makeTestDb();
  const names = ['Physics', 'Chemistry', 'Botany', 'Zoology'];
  names.forEach((name, i) =>
    db.insert(subjects).values({ name, orderIndex: i + 1 }).run(),
  );
  names.forEach((_, i) =>
    db
      .insert(chapters)
      .values(
        [1, 2, 3].map((n) => ({
          subjectId: i + 1,
          title: `${names[i]} Ch ${n}`,
          orderIndex: n,
          completed: 0,
        })),
      )
      .run(),
  );
  db.insert(settings).values({ key: 'exam_date', value: '2027-05-02' }).run();
  db.insert(settings).values({ key: 'daily_hours', value: '14' }).run();
  return { service: new PlanService(db), db };
}

const toISO = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
};

describe('PlanService', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-29T05:00:00Z')); });
  afterEach(() => { vi.useRealTimers(); });
  it('scales a fresh timetable to the personal goal without shortening a mock', () => {
    const { service, db } = makeService();
    db.insert(settings).values({key:'goal:1',value:'8.25'}).run();
    service.generatePlan(1);
    const totals = db.$client.prepare('SELECT sum(minutes) AS mins FROM timetable_entries GROUP BY date').all().map(row=>row.mins);
    expect(new Set(totals)).toEqual(new Set([495]));
    expect(db.$client.prepare("SELECT minutes FROM timetable_entries WHERE note='mock:full-length'").get()?.minutes).toBe(200);
  });
  it('returns config and summary', () => {
    const { service } = makeService();
    expect(service.getConfig()).toEqual({ examDate: '2027-05-02', dailyHours: 14 });
    const s = service.getSummary();
    expect(s.totalChapters).toBe(12);
    expect(s.pending).toBe(12);
    expect(s.daysLeft).toBeGreaterThan(0);
  });

  it('generates a 14h/day plan covering every chapter once until the exam', () => {
    const { service, db } = makeService();
    const res = service.generatePlan();
    expect(res.examDate).toBe('2027-05-02');
    expect(res.days).toBeGreaterThan(100);

    const today = toISO(new Date());
    const end = addDays('2027-05-02', -1);
    const entries = db.select().from(timetableEntries).all();

    // Every day in the range has entries and stays within the daily budget.
    const byDate = new Map<string, number>();
    for (const e of entries) {
      byDate.set(e.date, (byDate.get(e.date) ?? 0) + e.minutes);
      expect(e.minutes).toBeLessThanOrEqual(e.note==='mock:full-length'?200:180);
    }
    for (let d = today; d <= end; d = addDays(d, 1)) {
      expect(byDate.has(d), `missing plan for ${d}`).toBe(true);
      expect(byDate.get(d)!).toBeLessThanOrEqual(840);
    }

    // Each pending chapter is scheduled exactly once as new content.
    const contentNotes = new Set(['foundation', 'problem-solving']);
    const perChapter = new Map<number, number>();
    for (const e of entries) {
      if (e.chapterId && contentNotes.has(e.note)) {
        perChapter.set(e.chapterId, (perChapter.get(e.chapterId) ?? 0) + 1);
      }
    }
    expect(perChapter.size).toBe(12);
    for (const count of perChapter.values()) expect(count).toBe(1);

    // Sunday mocks exist in the final revision phase.
    const mocks = entries.filter((e) => e.note === 'mock:full-length');
    expect(mocks.length).toBeGreaterThanOrEqual(3);
  });

  it('skips completed chapters when regenerating', () => {
    const { service, db } = makeService();
    db.update(chapters).set({ completed: 1 }).where(eq(chapters.id, 1)).run();
    service.generatePlan();
    const entries = db.select().from(timetableEntries).all();
    const content = entries.filter(
      (e) => e.chapterId === 1 && ['foundation', 'problem-solving'].includes(e.note),
    );
    expect(content).toHaveLength(0);
  });

  it('logs and deletes study hours', () => {
    const { service } = makeService();
    const log = service.createStudyLog({
      date: '2026-12-29',
      subjectId: 1,
      chapterId: 2,
      minutes: 90,
      note: 'kinematics',
    });
    expect(log.minutes).toBe(90);
    expect(log.subjectName).toBe('Physics');

    const logs = service.getStudyLogs('2026-12-01', '2026-12-31');
    expect(logs).toHaveLength(1);

    const s = service.getSummary();
    expect(s.hoursAllTime).toBe(1.5);

    service.deleteStudyLog(log.id);
    expect(service.getStudyLogs('2026-12-01', '2026-12-31')).toHaveLength(0);
  });
});
