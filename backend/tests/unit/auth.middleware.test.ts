import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { Role } from '@prisma/client';
import { createAuthenticateMiddleware } from '../../src/middleware/auth.middleware';
import { requireAdmin, requireRole } from '../../src/middleware/role.middleware';
import { signAccessToken } from '../../src/utils/jwt';
import { AppError } from '../../src/utils/appError';

describe('Auth & Role Middlewares', () => {
  const testSecret = 'middleware-test-only-signing-key';
  const authenticate = createAuthenticateMiddleware(() => testSecret);

  function createMockReqRes(authHeader?: string) {
    const req = {
      headers: authHeader !== undefined ? { authorization: authHeader } : {}
    } as Request;
    const res = {} as Response;
    const next = vi.fn() as unknown as NextFunction;
    return { req, res, next };
  }

  it('rejects requests without Authorization header with 401', () => {
    const { req, res, next } = createMockReqRes();
    authenticate(req, res, next);

    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(401);
  });

  it('rejects non-Bearer scheme and empty Bearer token with 401', () => {
    for (const header of ['Basic abc123', 'Bearer ', 'Bearer']) {
      const { req, res, next } = createMockReqRes(header);
      authenticate(req, res, next);

      const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(err).toBeInstanceOf(AppError);
      expect(err.statusCode).toBe(401);
    }
  });

  it('attaches req.user and calls next() for a valid JWT', () => {
    const token = signAccessToken(
      { userId: 12, email: 'admin@example.com', role: Role.ADMIN },
      testSecret,
      '1h'
    );
    const { req, res, next } = createMockReqRes(`Bearer ${token}`);

    authenticate(req, res, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.user).toEqual({
      id: 12,
      email: 'admin@example.com',
      role: Role.ADMIN
    });
  });

  it('requireRole / requireAdmin enforces role authorization', () => {
    const customerReq = { user: { id: 1, email: 'c@example.com', role: Role.CUSTOMER } } as Request;
    const adminReq = { user: { id: 2, email: 'a@example.com', role: Role.ADMIN } } as Request;
    const anonReq = {} as Request;

    const nextCustomer = vi.fn() as unknown as NextFunction;
    requireAdmin(customerReq, {} as Response, nextCustomer);
    const forbiddenErr = (nextCustomer as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(forbiddenErr).toBeInstanceOf(AppError);
    expect(forbiddenErr.statusCode).toBe(403);

    const nextAdmin = vi.fn() as unknown as NextFunction;
    requireAdmin(adminReq, {} as Response, nextAdmin);
    expect(nextAdmin).toHaveBeenCalledWith();

    const nextAnon = vi.fn() as unknown as NextFunction;
    requireRole(Role.CUSTOMER, Role.ADMIN)(anonReq, {} as Response, nextAnon);
    const unauthErr = (nextAnon as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(unauthErr).toBeInstanceOf(AppError);
    expect(unauthErr.statusCode).toBe(401);
  });
});
