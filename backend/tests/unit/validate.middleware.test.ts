import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { validateRequest } from '../../src/middleware/validate.middleware';
import { AppError } from '../../src/utils/appError';

function createMockReqRes(overrides: Partial<Request> = {}) {
  const req = {
    body: {},
    query: {},
    params: {},
    ...overrides
  } as Request;
  const res = { locals: {} } as Response;
  const next = vi.fn() as unknown as NextFunction;
  return { req, res, next };
}

describe('validateRequest middleware', () => {
  it('calls next() with parsed body, params, and query on valid input', () => {
    const schema = {
      body: z.object({ name: z.string().trim().min(1), tickets: z.number().int().min(1) }),
      params: z.object({ id: z.coerce.number().int().positive() }),
      query: z.object({ minPrice: z.coerce.number().min(0).optional() })
    };

    const { req, res, next } = createMockReqRes({
      body: { name: '  Indie Night  ', tickets: 2 },
      params: { id: '42' },
      query: { minPrice: '100' }
    });

    validateRequest(schema)(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
    expect(req.body).toEqual({ name: 'Indie Night', tickets: 2 });
    expect(req.params).toEqual({ id: 42 });
    expect(res.locals.validatedQuery).toEqual({ minPrice: 100 });
  });

  it('forwards structured AppError to next() when validation fails', () => {
    const schema = {
      body: z.object({
        tickets: z.number().int().min(1, 'Must be a whole number of at least 1')
      })
    };

    const { req, res, next } = createMockReqRes({
      body: { tickets: 0 }
    });

    validateRequest(schema)(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const passedError = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(passedError).toBeInstanceOf(AppError);
    expect(passedError.statusCode).toBe(400);
    expect(passedError.code).toBe('VALIDATION_ERROR');
    expect(passedError.details).toEqual([
      { field: 'tickets', message: 'Must be a whole number of at least 1' }
    ]);
  });

  it('validates route params and query parameters and reports field errors', () => {
    const schema = {
      params: z.object({ id: z.string().regex(/^\d+$/, 'Invalid ID').transform(Number) }),
      query: z.object({ minPrice: z.coerce.number().min(0, 'minPrice must be >= 0') })
    };

    const badParams = createMockReqRes({ params: { id: 'abc' }, query: { minPrice: '10' } });
    validateRequest(schema)(badParams.req, badParams.res, badParams.next);
    const paramErr = (badParams.next as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(paramErr).toBeInstanceOf(AppError);
    expect(paramErr.details).toEqual([{ field: 'id', message: 'Invalid ID' }]);

    const badQuery = createMockReqRes({ params: { id: '5' }, query: { minPrice: '-5' } });
    validateRequest(schema)(badQuery.req, badQuery.res, badQuery.next);
    const queryErr = (badQuery.next as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(queryErr).toBeInstanceOf(AppError);
    expect(queryErr.details).toEqual([{ field: 'minPrice', message: 'minPrice must be >= 0' }]);
  });
});
