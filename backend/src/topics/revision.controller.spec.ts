import { describe, expect, it } from 'vitest';
import { AuthService } from '../auth/auth.service.js';
import { makeTestDb } from '../testing/test-db.js';
import { RevisionController } from './revision.controller.js';

describe('revision sheets', () => {
  it('keeps review history and mistakes private to the signed-in account', () => {
    const db = makeTestDb();
    new AuthService(db).onModuleInit();
    const sheets = new RevisionController(db);
    const topic = 'keph-3-9';
    const owner = { userId: 1 };
    const sheet = {
      status: 'Learning',
      difficulty: 'Hard',
      priority: 'High',
      notes: 'Check height',
      mistakes: 'Forgot vertical component',
      minutes: 15,
      started: '2026-12-29',
      reviews: ['2026-12-30'],
      correct: 0,
      attempts: 1,
      wrong: [0],
    };
    sheets.save(owner, topic, { ...sheet, userId: 2 });
    expect(sheets.list({ userId: 2 })).toEqual({});
    expect(new RevisionController(db).list(owner)[topic]).toEqual(sheet);
    sheets.save(owner, topic, { ...sheet, correct: 1, attempts: 2, wrong: [] });
    expect(() =>
      sheets.save(owner, topic, { ...sheet, reviews: ['2027-02-30'] }),
    ).toThrow();
    expect(sheets.list(owner)[topic]).toMatchObject({
      correct: 1,
      attempts: 2,
      wrong: [],
    });
  });
});
