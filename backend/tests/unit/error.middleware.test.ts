import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { errorHandler, notFoundHandler } from '../../src/middleware/error.middleware';
import { AppError } from '../../src/utils/appError';

function createMockResponse() {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  return { res: { status } as unknown as Response, status, json };
}

describe('error & notFound middleware', () => {
  it('notFoundHandler forwards a 404 AppError with route details', () => {
    const req = { method: 'GET', originalUrl: '/api/missing' } as Request;
    const res = {} as Response;
    const next = vi.fn() as unknown as NextFunction;

    notFoundHandler(req, res, next);

    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(404);
    expect(err.code).toBe('NOT_FOUND');
  });

  it('errorHandler serializes AppError without details cleanly', () => {
    const { res, status, json } = createMockResponse();
    const err = AppError.conflict('Event code already exists');

    errorHandler(err, {} as Request, res, vi.fn());

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: 'CONFLICT',
        message: 'Event code already exists'
      }
    });
  });

  it('errorHandler serializes ZodError as 400 VALIDATION_ERROR', () => {
    const { res, status, json } = createMockResponse();
    const result = z.object({ email: z.string().email('Invalid email') }).safeParse({ email: 'bad' });
    expect(result.success).toBe(false);
    if (result.success) return;

    errorHandler(result.error, {} as Request, res, vi.fn());

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: [{ field: 'email', message: 'Invalid email' }]
      }
    });
  });

  it('errorHandler handles malformed JSON SyntaxError as 400 INVALID_JSON', () => {
    const { res, status, json } = createMockResponse();
    const syntaxErr = Object.assign(new SyntaxError('Unexpected token'), {
      status: 400,
      type: 'entity.parse.failed'
    });

    errorHandler(syntaxErr, {} as Request, res, vi.fn());

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body'
      }
    });
  });

  it('errorHandler hides internal details for unexpected errors with 500', () => {
    const { res, status, json } = createMockResponse();
    const internalErr = new Error('Database connection string leaked');

    errorHandler(internalErr, {} as Request, res, vi.fn());

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred'
      }
    });
  });
});
