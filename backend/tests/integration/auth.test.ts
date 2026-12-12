import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { createTestPrismaClient, resetDatabase } from '../setup';
import { createAuthenticateMiddleware } from '../../src/middleware/auth.middleware';
import { requireAdmin, requireRole } from '../../src/middleware/role.middleware';

describe('Phase 4: Authentication & Authorization Integration', () => {
  const testJwtSecret = 'integration-test-only-jwt-signing-key';
  let prisma: PrismaClient;

  function buildTestApp() {
    const authenticate = createAuthenticateMiddleware(() => testJwtSecret);

    return createApp({
      prisma,
      jwtSecret: testJwtSecret,
      configureRoutes: (app) => {
        app.get('/api/protected/any', authenticate, (req, res) => {
          res.status(200).json({ user: req.user });
        });

        app.get(
          '/api/protected/customer-or-admin',
          authenticate,
          requireRole(Role.CUSTOMER, Role.ADMIN),
          (req, res) => {
            res.status(200).json({ ok: true, role: req.user?.role });
          }
        );

        app.get('/api/protected/admin-only', authenticate, requireAdmin, (_req, res) => {
          res.status(200).json({ ok: true });
        });
      }
    });
  }

  beforeAll(() => {
    prisma = createTestPrismaClient();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('POST /api/auth/register', () => {
    it('registers a customer, returns 201 + JWT, forces CUSTOMER role, and hides passwordHash', async () => {
      const app = buildTestApp();
      const res = await request(app).post('/api/auth/register').send({
        name: 'Aarav Sharma',
        email: 'Aarav@Example.com',
        password: 'test-register-pass',
        role: 'ADMIN'
      });

      expect(res.status).toBe(201);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user).toMatchObject({
        name: 'Aarav Sharma',
        email: 'aarav@example.com',
        role: 'CUSTOMER'
      });
      expect(res.body.user.passwordHash).toBeUndefined();
      expect(res.body.user.password).toBeUndefined();

      const saved = await prisma.user.findUnique({ where: { email: 'aarav@example.com' } });
      expect(saved).not.toBeNull();
      expect(saved!.role).toBe(Role.CUSTOMER);
      expect(saved!.passwordHash).not.toBe('test-register-pass');
    });

    it('rejects duplicate email registration with 409 CONFLICT', async () => {
      const app = buildTestApp();
      await request(app).post('/api/auth/register').send({
        name: 'First User',
        email: 'dup@example.com',
        password: 'test-register-pass'
      });

      const dupRes = await request(app).post('/api/auth/register').send({
        name: 'Second User',
        email: 'DUP@example.com',
        password: 'test-register-pass'
      });

      expect(dupRes.status).toBe(409);
      expect(dupRes.body.error.code).toBe('CONFLICT');
    });

    it('rejects invalid registration payloads with 400 VALIDATION_ERROR', async () => {
      const app = buildTestApp();
      const res = await request(app).post('/api/auth/register').send({
        name: '',
        email: 'not-an-email',
        password: '123'
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in a registered user, returns 200 + JWT, and omits passwordHash', async () => {
      const app = buildTestApp();
      await request(app).post('/api/auth/register').send({
        name: 'Login User',
        email: 'login@example.com',
        password: 'test-login-pass'
      });

      const res = await request(app).post('/api/auth/login').send({
        email: 'LOGIN@example.com',
        password: 'test-login-pass'
      });

      expect(res.status).toBe(200);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user).toEqual({
        id: expect.any(Number),
        name: 'Login User',
        email: 'login@example.com',
        role: 'CUSTOMER'
      });
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it('returns 401 UNAUTHORIZED for invalid password or unknown email', async () => {
      const app = buildTestApp();
      await request(app).post('/api/auth/register').send({
        name: 'Login User',
        email: 'login@example.com',
        password: 'test-login-pass'
      });

      const wrongPass = await request(app).post('/api/auth/login').send({
        email: 'login@example.com',
        password: 'wrong-password'
      });
      expect(wrongPass.status).toBe(401);
      expect(wrongPass.body.error.code).toBe('UNAUTHORIZED');

      const unknownEmail = await request(app).post('/api/auth/login').send({
        email: 'nobody@example.com',
        password: 'test-login-pass'
      });
      expect(unknownEmail.status).toBe(401);
      expect(unknownEmail.body.error.code).toBe('UNAUTHORIZED');
    });

    it('returns 400 VALIDATION_ERROR for missing login fields', async () => {
      const app = buildTestApp();
      const res = await request(app).post('/api/auth/login').send({
        email: 'bad',
        password: ''
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Protected Routes & Role-Based Access Control', () => {
    it('rejects unauthenticated and invalid-token requests with 401', async () => {
      const app = buildTestApp();

      const missing = await request(app).get('/api/protected/any');
      expect(missing.status).toBe(401);

      const badToken = await request(app)
        .get('/api/protected/any')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(badToken.status).toBe(401);
    });

    it('allows CUSTOMER on customer routes and blocks CUSTOMER from ADMIN routes with 403', async () => {
      const app = buildTestApp();
      const regRes = await request(app).post('/api/auth/register').send({
        name: 'Customer',
        email: 'cust@example.com',
        password: 'test-customer-pass'
      });
      const token = regRes.body.token as string;

      const anyRes = await request(app)
        .get('/api/protected/any')
        .set('Authorization', `Bearer ${token}`);
      expect(anyRes.status).toBe(200);
      expect(anyRes.body.user.role).toBe('CUSTOMER');

      const customerRoute = await request(app)
        .get('/api/protected/customer-or-admin')
        .set('Authorization', `Bearer ${token}`);
      expect(customerRoute.status).toBe(200);

      const adminRoute = await request(app)
        .get('/api/protected/admin-only')
        .set('Authorization', `Bearer ${token}`);
      expect(adminRoute.status).toBe(403);
      expect(adminRoute.body.error.code).toBe('FORBIDDEN');
    });

    it('allows ADMIN on ADMIN-only routes', async () => {
      const app = buildTestApp();
      const passwordHash = await bcrypt.hash('test-admin-pass', 10);
      await prisma.user.create({
        data: {
          name: 'Admin User',
          email: 'admin@example.com',
          passwordHash,
          role: Role.ADMIN
        }
      });

      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'admin@example.com',
        password: 'test-admin-pass'
      });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.user.role).toBe('ADMIN');

      const adminRoute = await request(app)
        .get('/api/protected/admin-only')
        .set('Authorization', `Bearer ${loginRes.body.token}`);
      expect(adminRoute.status).toBe(200);
      expect(adminRoute.body).toEqual({ ok: true });
    });
  });
});
