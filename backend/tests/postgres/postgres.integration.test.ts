import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PrismaClient, Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { seedDatabase } from '../../prisma/seed';
import { createPostgresTestPrismaClient, resetPostgresDatabase } from '../setup.postgres';

const TEST_JWT_SECRET = 'postgres-integration-test-jwt-secret-only';

describe('PostgreSQL Production Schema & Workflow Integration', () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createPostgresTestPrismaClient();
  });

  beforeEach(async () => {
    await resetPostgresDatabase(prisma);
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.$disconnect();
    }
  });

  it('registers users, prevents duplicate emails, logs in, and enforces admin authorization', async () => {
    const app = createApp({ prisma, jwtSecret: TEST_JWT_SECRET });

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Alice Postgres',
      email: 'alice@example.com',
      password: 'Password123!'
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe(Role.CUSTOMER);

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Alice Duplicate',
      email: 'ALICE@example.com',
      password: 'Password123!'
    });
    expect(dupRes.status).toBe(409);

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'Password123!'
    });
    expect(loginRes.status).toBe(200);
    const customerToken = loginRes.body.token as string;

    const forbiddenCreate = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        eventCode: 'PG-UNAUTH-01',
        name: 'Blocked Event',
        venue: 'Main Hall',
        category: 'conference',
        dateTime: new Date(Date.now() + 86_400_000).toISOString(),
        ticketPrice: 500,
        seatsAvailable: 50
      });
    expect(forbiddenCreate.status).toBe(403);
  });

  it('creates events, performs case-insensitive search on PostgreSQL, and enforces concurrency-safe bookings and cancellations', async () => {
    const app = createApp({ prisma, jwtSecret: TEST_JWT_SECRET });

    await seedDatabase(prisma, {
      adminEmail: 'pg-admin@example.com',
      adminPassword: 'AdminSeedPassword123!',
      customerEmail: 'pg-customer@example.com',
      customerPassword: 'CustomerSeedPassword123!'
    });
    // Verify idempotent re-run does not create duplicate users
    await seedDatabase(prisma, {
      adminEmail: 'pg-admin@example.com',
      adminPassword: 'AdminSeedPassword123!',
      customerEmail: 'pg-customer@example.com',
      customerPassword: 'CustomerSeedPassword123!'
    });

    const users = await prisma.user.findMany();
    expect(users).toHaveLength(2);

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'pg-admin@example.com',
      password: 'AdminSeedPassword123!'
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.token as string;

    const customerLogin = await request(app).post('/api/auth/login').send({
      email: 'pg-customer@example.com',
      password: 'CustomerSeedPassword123!'
    });
    expect(customerLogin.status).toBe(200);
    const customerToken = customerLogin.body.token as string;

    const futureIso = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'PG-JAZZ-01',
        name: 'Indie Jazz Night',
        venue: 'Blue Note Auditorium',
        category: 'Concert',
        dateTime: futureIso,
        ticketPrice: 1000,
        seatsAvailable: 3
      });
    expect(createRes.status).toBe(201);
    const eventId = createRes.body.event.id as number;

    const searchRes = await request(app)
      .get('/api/events/search?name=jazz&venue=auditorium&category=concert')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.events.map((e: { eventCode: string }) => e.eventCode)).toContain(
      'PG-JAZZ-01'
    );

    // Concurrent overbooking protection: two requests for 2 seats each when only 3 remain
    const [bookA, bookB] = await Promise.all([
      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ tickets: 2 }),
      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ tickets: 2 })
    ]);

    const statuses = [bookA.status, bookB.status].sort();
    expect(statuses).toEqual([201, 400]);

    const winningBooking = bookA.status === 201 ? bookA.body.booking : bookB.body.booking;
    expect(winningBooking.totalPrice).toBe(2000);

    // Concurrent duplicate cancellation protection
    const [cancelA, cancelB] = await Promise.all([
      request(app)
        .post(`/api/bookings/${winningBooking.id}/cancel`)
        .set('Authorization', `Bearer ${customerToken}`),
      request(app)
        .post(`/api/bookings/${winningBooking.id}/cancel`)
        .set('Authorization', `Bearer ${customerToken}`)
    ]);

    expect([cancelA.status, cancelB.status].sort()).toEqual([200, 400]);

    const refreshedEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(refreshedEvent?.seatsAvailable).toBe(3);
  });
});
