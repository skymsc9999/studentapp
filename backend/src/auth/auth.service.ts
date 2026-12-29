import { Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { randomUUID } from 'node:crypto';
import { users, sessions } from '../database/schema.js';
import * as schema from '../database/schema.js';
import { hashPassword, verifyPassword } from './password.js';
import { LoginDto, LoginResponse, User } from './auth.types.js';

type Db = BetterSQLite3Database<typeof schema>;

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  onModuleInit() {
    const count = this.db.select().from(users).all().length;
    if (count === 0) {
      this.db
        .insert(users)
        .values([
          {
            name: 'Admin User',
            email: 'admin@school.com',
            passwordHash: hashPassword('admin123'),
          },
          {
            name: 'Teacher User',
            email: 'teacher@school.com',
            passwordHash: hashPassword('teacher123'),
          },
        ])
        .run();
    }
  }

  login(dto: LoginDto): LoginResponse {
    const rows = this.db
      .select()
      .from(users)
      .where(eq(users.email, dto.email))
      .all();
    const user = rows[0];
    if (!user || !verifyPassword(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const accessToken = randomUUID();
    this.db
      .insert(sessions)
      .values({ token: accessToken, userId: user.id, createdAt: new Date().toISOString() })
      .run();
    const { id, name, email } = user;
    return { accessToken, user: { id, name, email } satisfies User };
  }

  validateToken(token: string): boolean {
    return this.sessionUser(token) !== undefined;
  }

  sessionUser(token: string) {
    return this.db.select({ id: sessions.userId }).from(sessions)
      .where(eq(sessions.token, token)).get()?.id;
  }
}
