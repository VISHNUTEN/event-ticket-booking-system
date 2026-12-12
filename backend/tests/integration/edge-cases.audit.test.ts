import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/utils/jwt';
import { createTestPrismaClient, resetDatabase } from '../setup';

describe('Phase 7 Edge-Case & Boundary Audit (Integration)', () => {
  const testJwtSecret = 'phase7-edge-case-audit-jwt-signing-key';
  let prisma: PrismaClient;
  let adminToken: string;
  let customerToken: string;

  function buildApp() {
    return createApp({
      prisma,
      jwtSecret: testJwtSecret
    });
  }

  beforeAll(() => {
    prisma = createTestPrismaClient();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const app = buildApp();

    const adminHash = await bcrypt.hash('admin-audit-pass', 10);
    await prisma.user.create({
      data: {
        name: 'Audit Admin',
        email: 'admin@audit.test',
        passwordHash: adminHash,
        role: Role.ADMIN
      }
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@audit.test',
      password: 'admin-audit-pass'
    });
    adminToken = adminLogin.body.token;

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Audit Customer',
      email: 'customer@audit.test',
      password: 'customer-audit-pass'
    });
    customerToken = reg.body.token;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('returns empty array when no upcoming events exist (empty DB or only past events)', async () => {
    const app = buildApp();

    const emptyRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body).toEqual({ events: [] });

    await prisma.event.create({
      data: {
        eventCode: 'PAST-ONLY',
        name: 'Yesterday Show',
        venue: 'Old Venue',
        category: 'concert',
        dateTime: new Date(Date.now() - 1000),
        ticketPrice: 500,
        seatsAvailable: 50
      }
    });

    const pastOnlyRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(pastOnlyRes.status).toBe(200);
    expect(pastOnlyRes.body).toEqual({ events: [] });
  });

  it('supports date-only search bounds, inclusive price boundaries, and empty optional search params', async () => {
    const app = buildApp();

    await prisma.event.createMany({
      data: [
        {
          eventCode: 'FREE-01',
          name: 'Community Meetup',
          venue: 'Open Hub',
          category: 'conference',
          dateTime: new Date('2027-03-10T10:00:00.000Z'),
          ticketPrice: 0,
          seatsAvailable: 25
        },
        {
          eventCode: 'BOUND-02',
          name: 'Evening Concert',
          venue: 'Grand Hall',
          category: 'concert',
          dateTime: new Date('2027-03-15T18:30:00.000Z'),
          ticketPrice: 1200,
          seatsAvailable: 40
        }
      ]
    });

    // Empty optional search query parameters (common from frontend filter forms) should be ignored cleanly
    const emptyFiltersRes = await request(app)
      .get('/api/events/search?name=&venue=&category=concert&minPrice=&maxPrice=&startDate=&endDate=')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(emptyFiltersRes.status).toBe(200);
    expect(emptyFiltersRes.body.events).toHaveLength(1);
    expect(emptyFiltersRes.body.events[0].eventCode).toBe('BOUND-02');

    // Date-only endDate=2027-03-15 must include 2027-03-15T18:30:00Z, and minPrice/maxPrice bounds are inclusive
    const boundaryRes = await request(app)
      .get('/api/events/search?startDate=2027-03-10&endDate=2027-03-15&minPrice=0&maxPrice=1200')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(boundaryRes.status).toBe(200);
    expect(boundaryRes.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'FREE-01',
      'BOUND-02'
    ]);

    // No-match search returns empty array cleanly
    const noMatchRes = await request(app)
      .get('/api/events/search?name=nonexistent-keyword')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(noMatchRes.status).toBe(200);
    expect(noMatchRes.body).toEqual({ events: [] });
  });

  it('allows booking exact remaining seats (0 left) and free events (totalPrice = 0), then blocks further booking until seats are added', async () => {
    const app = buildApp();
    const freeEvent = await prisma.event.create({
      data: {
        eventCode: 'EXACT-FREE',
        name: 'Free Workshop',
        venue: 'Studio 1',
        category: 'conference',
        dateTime: new Date(Date.now() + 5 * 86_400_000),
        ticketPrice: 0,
        seatsAvailable: 3
      }
    });

    const exactBook = await request(app)
      .post(`/api/events/${freeEvent.id}/book`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ tickets: 3 });

    expect(exactBook.status).toBe(201);
    expect(exactBook.body.booking.totalPrice).toBe(0);
    expect(exactBook.body.booking.event.seatsAvailable).toBe(0);

    const soldOutBook = await request(app)
      .post(`/api/events/${freeEvent.id}/book`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ tickets: 1 });
    expect(soldOutBook.status).toBe(400);

    const restock = await request(app)
      .post(`/api/events/${freeEvent.id}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 5 });
    expect(restock.status).toBe(200);
    expect(restock.body.event.seatsAvailable).toBe(5);

    const afterRestock = await request(app)
      .post(`/api/events/${freeEvent.id}/book`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ tickets: 2 });
    expect(afterRestock.status).toBe(201);
    expect(afterRestock.body.booking.event.seatsAvailable).toBe(3);
  });

  it('rejects expired JWTs, malformed IDs, and malformed JSON bodies across protected endpoints', async () => {
    const app = buildApp();
    const expiredToken = signAccessToken(
      { userId: 1, email: 'customer@audit.test', role: Role.CUSTOMER },
      testJwtSecret,
      '-10s'
    );

    expect(
      (await request(app).get('/api/events').set('Authorization', `Bearer ${expiredToken}`)).status
    ).toBe(401);
    expect(
      (await request(app).get('/api/bookings/me').set('Authorization', `Bearer ${expiredToken}`)).status
    ).toBe(401);

    expect(
      (await request(app).delete('/api/events/abc').set('Authorization', `Bearer ${adminToken}`)).status
    ).toBe(400);
    expect(
      (
        await request(app)
          .post('/api/events/0/add-seats')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ seats: 5 })
      ).status
    ).toBe(400);

    const badJsonBook = await request(app)
      .post('/api/events/1/book')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Content-Type', 'application/json')
      .send('{"tickets":');
    expect(badJsonBook.status).toBe(400);
    expect(badJsonBook.body.error.code).toBe('INVALID_JSON');
  });
});
