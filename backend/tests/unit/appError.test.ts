import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/utils/appError';

describe('AppError', () => {
  it('stores statusCode, code, message, and optional details', () => {
    const details = [{ field: 'email', message: 'Invalid email address' }];
    const err = new AppError(400, 'VALIDATION_ERROR', 'Validation failed', details);

    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.message).toBe('Validation failed');
    expect(err.details).toEqual(details);
  });

  it('provides clean helper factories for common HTTP errors', () => {
    expect(AppError.badRequest('Bad input')).toMatchObject({
      statusCode: 400,
      code: 'BAD_REQUEST',
      message: 'Bad input'
    });
    expect(AppError.unauthorized('Auth required')).toMatchObject({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Auth required'
    });
    expect(AppError.forbidden('Access denied')).toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
      message: 'Access denied'
    });
    expect(AppError.notFound('Missing resource')).toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Missing resource'
    });
    expect(AppError.conflict('Duplicate entry')).toMatchObject({
      statusCode: 409,
      code: 'CONFLICT',
      message: 'Duplicate entry'
    });
  });
});
