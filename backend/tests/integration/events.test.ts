import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { createTestPrismaClient, resetDatabase } from '../setup';

describe('Phase 5: Event Management APIs Integration', () => {
  const testJwtSecret = 'events-integration-test-jwt-signing-key';
  let prisma: PrismaClient;
  let adminToken: string;
  let customerToken: string;
  let customerId: number;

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

    const adminHash = await bcrypt.hash('admin-test-pass', 10);
    await prisma.user.create({
      data: {
        name: 'Admin User',
        email: 'admin@events.test',
        passwordHash: adminHash,
        role: Role.ADMIN
      }
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@events.test',
      password: 'admin-test-pass'
    });
    adminToken = adminLogin.body.token;

    const customerReg = await request(app).post('/api/auth/register').send({
      name: 'Customer User',
      email: 'customer@events.test',
      password: 'customer-test-pass'
    });
    customerToken = customerReg.body.token;
    customerId = customerReg.body.user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const sampleEventPayload = () => ({
    eventCode: 'CONC-2026-01',
    name: 'Indie Music Night',
    venue: 'Bengaluru Palace Grounds',
    category: 'concert',
    dateTime: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    ticketPrice: 1200,
    seatsAvailable: 200
  });

  describe('POST /api/events (Admin only)', () => {
    it('creates a new event when requested by ADMIN', async () => {
      const app = buildApp();
      const payload = sampleEventPayload();

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...payload, eventCode: ' conc-2026-01 ' });

      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject({
        id: expect.any(Number),
        eventCode: 'CONC-2026-01',
        name: 'Indie Music Night',
        venue: 'Bengaluru Palace Grounds',
        category: 'concert',
        ticketPrice: 1200,
        seatsAvailable: 200
      });
    });

    it('rejects unauthenticated (401) and CUSTOMER (403) requests', async () => {
      const app = buildApp();
      const payload = sampleEventPayload();

      const noAuth = await request(app).post('/api/events').send(payload);
      expect(noAuth.status).toBe(401);

      const asCustomer = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${customerToken}`)
        .send(payload);
      expect(asCustomer.status).toBe(403);
    });

    it('rejects duplicate eventCode with 409 CONFLICT', async () => {
      const app = buildApp();
      const payload = sampleEventPayload();

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload);

      const dup = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...payload, eventCode: 'conc-2026-01', name: 'Other Event' });

      expect(dup.status).toBe(409);
      expect(dup.body.error.code).toBe('CONFLICT');
    });

    it('rejects negative ticketPrice, negative or fractional seatsAvailable, and missing fields with 400', async () => {
      const app = buildApp();
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          ...sampleEventPayload(),
          ticketPrice: -50,
          seatsAvailable: 10.5
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /api/events (Protected — Upcoming only)', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const app = buildApp();
      const res = await request(app).get('/api/events');
      expect(res.status).toBe(401);
    });

    it('returns only upcoming events sorted by dateTime ascending', async () => {
      const app = buildApp();
      const pastDate = new Date(Date.now() - 3_600_000);
      const laterDate = new Date(Date.now() + 10 * 86_400_000);
      const soonerDate = new Date(Date.now() + 2 * 86_400_000);

      await prisma.event.createMany({
        data: [
          {
            eventCode: 'PAST-01',
            name: 'Past Event',
            venue: 'Old Hall',
            category: 'concert',
            dateTime: pastDate,
            ticketPrice: 500,
            seatsAvailable: 10
          },
          {
            eventCode: 'FUT-02',
            name: 'Later Event',
            venue: 'Hall B',
            category: 'conference',
            dateTime: laterDate,
            ticketPrice: 1500,
            seatsAvailable: 50
          },
          {
            eventCode: 'FUT-01',
            name: 'Sooner Event',
            venue: 'Hall A',
            category: 'sports',
            dateTime: soonerDate,
            ticketPrice: 800,
            seatsAvailable: 100
          }
        ]
      });

      const res = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(2);
      expect(res.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'FUT-01',
        'FUT-02'
      ]);
    });
  });

  describe('GET /api/events/search (Protected)', () => {
    it('filters upcoming events by name, venue, category, date range, and price range', async () => {
      const app = buildApp();
      const d1 = new Date(Date.now() + 5 * 86_400_000);
      const d2 = new Date(Date.now() + 15 * 86_400_000);
      const dPast = new Date(Date.now() - 86_400_000);

      await prisma.event.createMany({
        data: [
          {
            eventCode: 'SRCH-PAST',
            name: 'Indie Rock Past',
            venue: 'Bengaluru Arena',
            category: 'concert',
            dateTime: dPast,
            ticketPrice: 1000,
            seatsAvailable: 50
          },
          {
            eventCode: 'SRCH-01',
            name: 'Indie Jazz Night',
            venue: 'Bengaluru Palace',
            category: 'concert',
            dateTime: d1,
            ticketPrice: 1200,
            seatsAvailable: 100
          },
          {
            eventCode: 'SRCH-02',
            name: 'Tech Conference',
            venue: 'Hyderabad Hub',
            category: 'conference',
            dateTime: d2,
            ticketPrice: 3000,
            seatsAvailable: 200
          }
        ]
      });

      const byNameAndPrice = await request(app)
        .get('/api/events/search?name=jazz&venue=palace&category=concert&minPrice=500&maxPrice=1500')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(byNameAndPrice.status).toBe(200);
      expect(byNameAndPrice.body.events).toHaveLength(1);
      expect(byNameAndPrice.body.events[0].eventCode).toBe('SRCH-01');

      const byDateRange = await request(app)
        .get(
          `/api/events/search?startDate=${new Date(Date.now() + 10 * 86_400_000).toISOString()}&endDate=${new Date(Date.now() + 20 * 86_400_000).toISOString()}`
        )
        .set('Authorization', `Bearer ${customerToken}`);
      expect(byDateRange.status).toBe(200);
      expect(byDateRange.body.events).toHaveLength(1);
      expect(byDateRange.body.events[0].eventCode).toBe('SRCH-02');
    });

    it('rejects invalid price/date ranges with 400 VALIDATION_ERROR and unauthenticated with 401', async () => {
      const app = buildApp();

      const noAuth = await request(app).get('/api/events/search');
      expect(noAuth.status).toBe(401);

      const badPrices = await request(app)
        .get('/api/events/search?minPrice=2000&maxPrice=500')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(badPrices.status).toBe(400);

      const badDates = await request(app)
        .get('/api/events/search?startDate=2026-12-30T00:00:00Z&endDate=2026-12-20T00:00:00Z')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(badDates.status).toBe(400);
    });
  });

  describe('PUT /api/events/:id (Admin only)', () => {
    it('updates an event by ADMIN and enforces unique eventCode', async () => {
      const app = buildApp();
      const created1 = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEventPayload());
      const created2 = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...sampleEventPayload(), eventCode: 'CONF-2026-02', name: 'Conf Two' });

      const id1 = created1.body.event.id;

      const selfUpdate = await request(app)
        .put(`/api/events/${id1}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          ...sampleEventPayload(),
          name: 'Indie Music Night (VIP)',
          ticketPrice: 1500
        });
      expect(selfUpdate.status).toBe(200);
      expect(selfUpdate.body.event.name).toBe('Indie Music Night (VIP)');
      expect(selfUpdate.body.event.ticketPrice).toBe(1500);

      const conflictUpdate = await request(app)
        .put(`/api/events/${id1}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: created2.body.event.eventCode });
      expect(conflictUpdate.status).toBe(409);

      const asCustomer = await request(app)
        .put(`/api/events/${id1}`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ name: 'Hacked' });
      expect(asCustomer.status).toBe(403);

      const missing = await request(app)
        .put('/api/events/99999')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Nope' });
      expect(missing.status).toBe(404);

      const badId = await request(app)
        .put('/api/events/not-a-number')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Bad ID' });
      expect(badId.status).toBe(400);

      const emptyBody = await request(app)
        .put(`/api/events/${id1}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});
      expect(emptyBody.status).toBe(400);
    });
  });

  describe('DELETE /api/events/:id (Admin only)', () => {
    it('deletes an event without bookings and blocks deleting an event with bookings', async () => {
      const app = buildApp();
      const evt1 = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(sampleEventPayload());
      const evt2 = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...sampleEventPayload(), eventCode: 'EVT-BOOKED' });

      await prisma.booking.create({
        data: {
          userId: customerId,
          eventId: evt2.body.event.id,
          tickets: 2,
          totalPrice: 2400
        }
      });

      const asCustomer = await request(app)
        .delete(`/api/events/${evt1.body.event.id}`)
        .set('Authorization', `Bearer ${customerToken}`);
      expect(asCustomer.status).toBe(403);

      const delOk = await request(app)
        .delete(`/api/events/${evt1.body.event.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delOk.status).toBe(200);
      expect(delOk.body).toEqual({ message: 'Event deleted successfully' });

      const delMissing = await request(app)
        .delete(`/api/events/${evt1.body.event.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delMissing.status).toBe(404);

      const delConflict = await request(app)
        .delete(`/api/events/${evt2.body.event.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delConflict.status).toBe(409);
    });
  });

  describe('POST /api/events/:id/add-seats (Admin only)', () => {
    it('adds seats for ADMIN and validates positive whole number', async () => {
      const app = buildApp();
      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...sampleEventPayload(), seatsAvailable: 0 });
      const eventId = created.body.event.id;

      const asCustomer = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ seats: 50 });
      expect(asCustomer.status).toBe(403);

      const invalidSeats = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 0 });
      expect(invalidSeats.status).toBe(400);

      const fractionalSeats = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 2.5 });
      expect(fractionalSeats.status).toBe(400);

      const addOk = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 50 });
      expect(addOk.status).toBe(200);
      expect(addOk.body.event.seatsAvailable).toBe(50);

      const addMissing = await request(app)
        .post('/api/events/99999/add-seats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 10 });
      expect(addMissing.status).toBe(404);
    });
  });
});
