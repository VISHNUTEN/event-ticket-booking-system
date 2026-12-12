import { describe, expect, it } from 'vitest';
import { Role } from '@prisma/client';
import { signAccessToken, verifyAccessToken } from '../../src/utils/jwt';
import { AppError } from '../../src/utils/appError';

describe('JWT utilities', () => {
  const testSecret = 'unit-test-only-signing-key-32-chars';

  it('signs and verifies a valid access token payload', () => {
    const token = signAccessToken(
      { userId: 7, email: 'user@example.com', role: Role.CUSTOMER },
      testSecret,
      '1h'
    );

    const decoded = verifyAccessToken(token, testSecret);
    expect(decoded).toEqual({
      userId: 7,
      email: 'user@example.com',
      role: Role.CUSTOMER
    });
  });

  it('rejects a token signed with a different secret', () => {
    const token = signAccessToken(
      { userId: 7, email: 'user@example.com', role: Role.CUSTOMER },
      testSecret,
      '1h'
    );

    expect(() => verifyAccessToken(token, 'wrong-secret')).toThrow(AppError);
    try {
      verifyAccessToken(token, 'wrong-secret');
    } catch (err) {
      expect((err as AppError).statusCode).toBe(401);
    }
  });

  it('rejects an expired token with 401 AppError', () => {
    const token = signAccessToken(
      { userId: 7, email: 'user@example.com', role: Role.ADMIN },
      testSecret,
      '-1s'
    );

    expect(() => verifyAccessToken(token, testSecret)).toThrow(AppError);
    try {
      verifyAccessToken(token, testSecret);
    } catch (err) {
      expect((err as AppError).statusCode).toBe(401);
    }
  });

  it('rejects malformed tokens with 401 AppError', () => {
    expect(() => verifyAccessToken('not.a.jwt', testSecret)).toThrow(AppError);
  });
});
