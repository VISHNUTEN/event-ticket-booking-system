import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { z } from 'zod';
import { createApp } from '../../src/app';
import { validateRequest } from '../../src/middleware/validate.middleware';
import { AppError } from '../../src/utils/appError';

describe('Phase 3: Backend Foundation Integration', () => {
  it('GET /api/health returns 200 { status: "ok" } with security and CORS headers', async () => {
    const app = createApp();
    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('returns standardized 404 NOT_FOUND for unknown routes', async () => {
    const app = createApp();
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /api/does-not-exist not found'
      }
    });
  });

  it('returns 400 INVALID_JSON for malformed JSON payloads', async () => {
    const app = createApp({
      configureRoutes: (instance) => {
        instance.post('/api/test-json', (req, res) => {
          res.json({ received: req.body });
        });
      }
    });

    const res = await request(app)
      .post('/api/test-json')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body'
      }
    });
  });

  it('validates body and query via Zod middleware and forwards AppError to centralized handler', async () => {
    const app = createApp({
      configureRoutes: (instance) => {
        instance.post(
          '/api/test-validate',
          validateRequest({
            body: z.object({
              tickets: z.number().int().min(1, 'Must be at least 1')
            }),
            query: z.object({
              dryRun: z.enum(['true', 'false']).optional()
            })
          }),
          (req, res) => {
            res.status(200).json({
              body: req.body,
              query: res.locals.validatedQuery
            });
          }
        );

        instance.get('/api/test-domain-error', () => {
          throw AppError.forbidden('Forbidden action');
        });
      }
    });

    const badRes = await request(app)
      .post('/api/test-validate?dryRun=true')
      .send({ tickets: 0 });

    expect(badRes.status).toBe(400);
    expect(badRes.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: [{ field: 'tickets', message: 'Must be at least 1' }]
      }
    });

    const okRes = await request(app)
      .post('/api/test-validate?dryRun=true')
      .send({ tickets: 3 });

    expect(okRes.status).toBe(200);
    expect(okRes.body).toEqual({
      body: { tickets: 3 },
      query: { dryRun: 'true' }
    });

    const errRes = await request(app).get('/api/test-domain-error');
    expect(errRes.status).toBe(403);
    expect(errRes.body).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: 'Forbidden action'
      }
    });
  });

  it('maps unexpected thrown errors to 500 INTERNAL_SERVER_ERROR without leaking details', async () => {
    const app = createApp({
      configureRoutes: (instance) => {
        instance.get('/api/test-crash', () => {
          throw new Error('Sensitive internal failure');
        });
      }
    });

    const res = await request(app).get('/api/test-crash');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred'
      }
    });
  });
});
