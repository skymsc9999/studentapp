import { describe, expect, it } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { StudentsService } from './students.service.js';
import { makeTestDb } from '../testing/test-db.js';

function makeService() {
  const service = new StudentsService(makeTestDb());
  service.onModuleInit();
  return service;
}

describe('StudentsService', () => {
  it('seeds and returns all students', () => {
    expect(makeService().findAll()).toHaveLength(3);
  });

  it('creates a student', () => {
    const service = makeService();
    const student = service.create({ name: 'Dan', email: 'dan@example.com', grade: 8 });
    expect(student.id).toBe(4);
    expect(service.findAll()).toHaveLength(4);
  });

  it('throws NotFoundException for unknown id', () => {
    expect(() => makeService().findOne(999)).toThrow(NotFoundException);
  });

  it('removes a student', () => {
    const service = makeService();
    service.remove(1);
    expect(service.findAll()).toHaveLength(2);
    expect(() => service.findOne(1)).toThrow(NotFoundException);
  });
});
