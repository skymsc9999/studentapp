import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeTestDb } from '../testing/test-db.js';
import { CHAPTER_SEEDS, SUBJECT_SEEDS } from '../database/seeds.js';
import { examWindow, StudyService } from './study.service.js';

function setup() {
  const db = makeTestDb();
  db.$client.exec(
    "INSERT INTO users(name,email,password_hash) VALUES('a','a','x'),('b','b','x')",
  );
  for (const s of SUBJECT_SEEDS) {
    const id = db.$client
      .prepare('INSERT INTO subjects(name,order_index) VALUES(?,?)')
      .run(s.name, s.orderIndex).lastInsertRowid;
    CHAPTER_SEEDS[s.name].forEach((name, i) =>
      db.$client
        .prepare(
          'INSERT INTO chapters(subject_id,title,order_index) VALUES(?,?,?)',
        )
        .run(id, name, i + 1),
    );
  }
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-01T20:00:00Z'));
  return new StudyService(db);
}
afterEach(() => {
  vi.useRealTimers();
});
describe('study portal', () => {
  it('maps biology once, preserves different subjects and seeds ten high-weightage rows', () => {
    const study = setup();
    const list = study.overview(1).chapters as {
      name: string;
      weightage: string;
    }[];
    expect(
      list.filter((c) => c.name === 'Principles of Inheritance and Variation'),
    ).toHaveLength(1);
    expect(list.filter((c) => c.name === 'Thermodynamics')).toHaveLength(2);
    expect(list.filter((c) => c.weightage === 'High')).toHaveLength(10);
  });
  it('uses IST boundaries', () => {
    expect(
      ['08:29', '08:30', '11:50', '11:51'].map((t) =>
        examWindow(new Date(`2027-01-01T${t}:00Z`)),
      ),
    ).toEqual([false, true, true, false]);
  });
  it('counts a retried session once, keeps dates across midnight and credits only due reviews once', () => {
    const study = setup();
    const session = {
      chapterId: 1,
      activity: 'Passive',
      start: '2027-01-01T18:10:00Z',
      minutes: 50,
      complete: true,
    };
    study.session(1, session);
    study.session(1, session);
    study.update(1, 1, { complete: true });
    expect(study.overview(1).queue).toMatchObject(
      [3, 5, 9, 23].map((day) => ({
        due_date: `2027-01-${String(day).padStart(2, '0')}`,
      })),
    );
    expect(() => study.review(1, 1)).toThrow();
    vi.setSystemTime(new Date('2027-01-04T05:00:00Z'));
    expect(study.overview(1).queue[0]).toMatchObject({ status: 'Overdue' });
    expect(() => study.review(2, 1)).toThrow();
    study.review(1, 1);
    expect(() => study.review(1, 1)).toThrow();
    expect(study.overview(1).chapters[0]).toMatchObject({
      total_minutes_logged: 80,
    });
    expect(study.overview(1).activity).toContainEqual({
      type: 'Active',
      count: 1,
      week: 30,
      ready: 0,
    });
    expect(study.overview(2).queue).toHaveLength(0);
  });
  it('keeps ratings, PYQs, error cards, goals and mock performance personal', () => {
    const study = setup();
    study.update(1, 1, { confidence: 4 });
    study.update(1, 1, { increment: true });
    study.goal(1, 8);
    study.mistake(1, {
      chapterId: 1,
      type: 'NCERT_Line',
      summary: 'units',
      correction: 'SI',
    });
    expect(() => study.reviewed(2, 1)).toThrow();
    study.reviewed(1, 1);
    const mock = {
      start: '2027-01-01T08:30:00Z',
      laps: [2700, 3000, 5100, 1200],
      questions: 180,
    };
    study.mock(1, mock);
    study.mock(1, mock);
    expect(() => study.mock(1, { ...mock, laps: [1, 2, 3, 12000] })).toThrow();
    const result = study.overview(1);
    expect(result.chapters[0]).toMatchObject({
      confidence_rating: 4,
      pyqs_solved: 1,
    });
    expect(result.activity).toEqual([
      { type: 'Active', count: 1, ready: 1, week: 200 },
    ]);
    expect(result.errors[0]).toMatchObject({ reviewed: 1 });
    expect(study.overview(2)).toMatchObject({
      goal: 14,
      mocks: [],
      errors: [],
    });
  });
});
