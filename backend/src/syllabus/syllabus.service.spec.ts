import { describe, expect, it } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { chapters, subjects } from '../database/schema.js';
import { makeTestDb } from '../testing/test-db.js';
import { SyllabusService } from './syllabus.service.js';

function makeService() {
  const db = makeTestDb();
  db.insert(subjects).values({ name: 'Physics', orderIndex: 1 }).run();
  db.insert(chapters)
    .values([
      { subjectId: 1, title: 'Laws of Motion', orderIndex: 1, completed: 0 },
      { subjectId: 1, title: 'Waves', orderIndex: 2, completed: 1 },
    ])
    .run();
  return { service: new SyllabusService(db), db };
}

describe('SyllabusService', () => {
  it('returns subjects with chapters and progress', () => {
    const { service } = makeService();
    const result = service.getSyllabus();
    expect(result).toHaveLength(1);
    expect(result[0].total).toBe(2);
    expect(result[0].completed).toBe(1);
    expect(result[0].chapters[1].completed).toBe(true);
  });

  it('toggles chapter completion', () => {
    const { service } = makeService();
    const updated = service.setChapterCompleted(1, true);
    expect(updated.completed).toBe(true);
    expect(service.getSyllabus()[0].completed).toBe(2);
  });

  it('throws for unknown chapter', () => {
    const { service } = makeService();
    expect(() => service.setChapterCompleted(99, true)).toThrow(NotFoundException);
  });
});
