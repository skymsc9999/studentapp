import { describe, expect, it } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { makeTestDb } from '../testing/test-db.js';

function makeService() {
  const service = new AuthService(makeTestDb());
  service.onModuleInit();
  return service;
}

describe('AuthService', () => {
  it('logs in with valid credentials', () => {
    const res = makeService().login({
      email: 'admin@school.com',
      password: 'admin123',
    });
    expect(res.accessToken).toBeTruthy();
    expect(res.user.email).toBe('admin@school.com');
  });

  it('rejects invalid credentials', () => {
    expect(() =>
      makeService().login({ email: 'admin@school.com', password: 'wrong' }),
    ).toThrow(UnauthorizedException);
  });

  it('validates issued tokens', () => {
    const service = makeService();
    const { accessToken } = service.login({
      email: 'teacher@school.com',
      password: 'teacher123',
    });
    expect(service.validateToken(accessToken)).toBe(true);
    expect(service.validateToken('bogus')).toBe(false);
  });
});
