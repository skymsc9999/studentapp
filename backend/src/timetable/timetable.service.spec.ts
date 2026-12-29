import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { chapters, subjects } from '../database/schema.js';
import { makeTestDb } from '../testing/test-db.js';
import { TimetableService } from './timetable.service.js';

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
          title: `Ch ${i + 1}.${n}`,
          orderIndex: n,
          completed: 0,
        })),
      )
      .run(),
  );
  return { service: new TimetableService(db), db };
}

describe('TimetableService', () => {
  it('generates a weighted weekly plan', () => {
    const { service } = makeService();
    const { created } = service.generatePlan({ from: '2027-01-04', days: 10 });
    expect(created).toBe(10);
    const entries = service.getRange('2027-01-04', '2027-01-13');
    expect(entries).toHaveLength(10);
    const counts = entries.reduce<Record<string, number>>((acc, e) => {
      acc[e.subjectName] = (acc[e.subjectName] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts['Physics']).toBe(3);
    expect(counts['Chemistry']).toBe(3);
    expect(counts['Botany']).toBe(2);
    expect(counts['Zoology']).toBe(2);
  });

  it('updates entry status', () => {
    const { service } = makeService();
    service.generatePlan({ from: '2027-01-04', days: 1 });
    const [entry] = service.getRange('2027-01-04', '2027-01-04');
    const updated = service.updateEntry(entry.id, { status: 'done' });
    expect(updated.status).toBe('done');
  });

  it('skips completed chapters when regenerating', () => {
    const { service, db } = makeService();
    db.update(chapters).set({ completed: 1 }).where(eq(chapters.id, 1)).run();
    service.generatePlan({ from: '2027-01-04', days: 4 });
    const entries = service.getRange('2027-01-04', '2027-01-07');
    // Physics chapter 1 is done, so the 3rd Physics slot in the pattern
    // finds no pending chapter and falls through to the next subject.
    expect(entries.every((e) => e.chapterTitle !== 'Ch 1.1' || e.subjectName !== 'Physics')).toBe(true);
  });
});
