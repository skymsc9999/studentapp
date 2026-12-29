import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { students } from '../database/schema.js';
import type { CreateStudentDto, Student } from './students.types.js';
import * as schema from '../database/schema.js';

type Db = BetterSQLite3Database<typeof schema>;

@Injectable()
export class StudentsService implements OnModuleInit {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  onModuleInit() {
    const count = this.db.select().from(students).all().length;
    if (count === 0) {
      this.db.insert(students).values([
        { name: 'Alice Johnson', email: 'alice@example.com', grade: 10 },
        { name: 'Bob Smith', email: 'bob@example.com', grade: 11 },
        { name: 'Carol White', email: 'carol@example.com', grade: 9 },
      ]).run();
    }
  }

  findAll(): Student[] {
    return this.db.select().from(students).all();
  }

  findOne(id: number): Student {
    const rows = this.db
      .select()
      .from(students)
      .where(eq(students.id, id))
      .all();
    if (!rows.length) {
      throw new NotFoundException(`Student ${id} not found`);
    }
    return rows[0];
  }

  create(dto: CreateStudentDto): Student {
    const [row] = this.db.insert(students).values(dto).returning().all();
    return row;
  }

  remove(id: number): void {
    const rows = this.db
      .delete(students)
      .where(eq(students.id, id))
      .returning({ id: students.id })
      .all();
    if (!rows.length) {
      throw new NotFoundException(`Student ${id} not found`);
    }
  }
}
