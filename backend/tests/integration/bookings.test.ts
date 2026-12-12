import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { createTestPrismaClient, resetDatabase } from '../setup';
import { BookingService } from '../../src/modules/bookings/bookings.service';

describe('Phase 6: Booking & Cancellation APIs Integration', () => {
  const testJwtSecret = 'bookings-integration-test-jwt-signing-key';
  let prisma: PrismaClient;
  let adminToken: string;
  let customerAToken: string;
  let customerAId: number;
  let customerBToken: string;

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
        email: 'admin@bookings.test',
        passwordHash: adminHash,
        role: Role.ADMIN
      }
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@bookings.test',
      password: 'admin-test-pass'
    });
    adminToken = adminLogin.body.token;

    const regA = await request(app).post('/api/auth/register').send({
      name: 'Customer A',
      email: 'customera@bookings.test',
      password: 'customer-a-pass'
    });
    customerAToken = regA.body.token;
    customerAId = regA.body.user.id;

    const regB = await request(app).post('/api/auth/register').send({
      name: 'Customer B',
      email: 'customerb@bookings.test',
      password: 'customer-b-pass'
    });
    customerBToken = regB.body.token;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function createUpcomingEvent(overrides: Partial<{
    eventCode: string;
    ticketPrice: number;
    seatsAvailable: number;
    dateTime: Date;
  }> = {}) {
    return prisma.event.create({
      data: {
        eventCode: overrides.eventCode ?? 'BOOK-2026-01',
        name: 'Indie Music Night',
        venue: 'Bengaluru Palace Grounds',
        category: 'concert',
        dateTime: overrides.dateTime ?? new Date(Date.now() + 7 * 86_400_000),
        ticketPrice: overrides.ticketPrice ?? 1200,
        seatsAvailable: overrides.seatsAvailable ?? 10
      }
    });
  }

  describe('POST /api/events/:id/book', () => {
    it('books tickets, deducts seats, snapshots totalPrice, and ignores forged userId/price fields', async () => {
      const app = buildApp();
      const event = await createUpcomingEvent({ ticketPrice: 1200, seatsAvailable: 10 });

      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({ tickets: 2, totalPrice: 1, userId: 9999 });

      expect(res.status).toBe(201);
      expect(res.body.booking).toMatchObject({
        id: expect.any(Number),
        userId: customerAId,
        eventId: event.id,
        tickets: 2,
        totalPrice: 2400,
        status: 'confirmed',
        event: {
          id: event.id,
          eventCode: 'BOOK-2026-01',
          seatsAvailable: 8
        }
      });
      expect(res.body.booking.bookedAt).toEqual(expect.any(String));

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(8);
    });

    it('rejects invalid ticket counts without modifying seatsAvailable', async () => {
      const app = buildApp();
      const event = await createUpcomingEvent({ seatsAvailable: 10 });

      for (const badPayload of [{ tickets: 0 }, { tickets: -2 }, { tickets: 1.5 }, { tickets: '2' }, {}]) {
        const res = await request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${customerAToken}`)
          .send(badPayload);

        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(10);
      expect(await prisma.booking.count()).toBe(0);
    });

    it('rejects booking when tickets exceed seatsAvailable without mutating seats', async () => {
      const app = buildApp();
      const event = await createUpcomingEvent({ seatsAvailable: 3 });

      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({ tickets: 4 });

      expect(res.status).toBe(400);
      expect((await prisma.event.findUnique({ where: { id: event.id } }))?.seatsAvailable).toBe(3);
      expect(await prisma.booking.count()).toBe(0);
    });

    it('rejects booking a past event without mutating seats', async () => {
      const app = buildApp();
      const pastEvent = await createUpcomingEvent({
        eventCode: 'PAST-BOOK-01',
        dateTime: new Date(Date.now() - 60_000),
        seatsAvailable: 15
      });

      const res = await request(app)
        .post(`/api/events/${pastEvent.id}/book`)
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({ tickets: 2 });

      expect(res.status).toBe(400);
      expect((await prisma.event.findUnique({ where: { id: pastEvent.id } }))?.seatsAvailable).toBe(15);
      expect(await prisma.booking.count()).toBe(0);
    });

    it('rejects unauthenticated booking (401) and non-existent event (404)', async () => {
      const app = buildApp();
      const event = await createUpcomingEvent();

      const unauth = await request(app)
        .post(`/api/events/${event.id}/book`)
        .send({ tickets: 1 });
      expect(unauth.status).toBe(401);

      const missing = await request(app)
        .post('/api/events/99999/book')
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({ tickets: 1 });
      expect(missing.status).toBe(404);

      const badEventId = await request(app)
        .post('/api/events/abc/book')
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({ tickets: 1 });
      expect(badEventId.status).toBe(400);
    });

    it('preserves booking totalPrice snapshot even after admin updates event ticketPrice', async () => {
      const app = buildApp();
      const event = await createUpcomingEvent({ ticketPrice: 500, seatsAvailable: 10 });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({ tickets: 2 });
      expect(bookRes.status).toBe(201);
      expect(bookRes.body.booking.totalPrice).toBe(1000);

      const updateRes = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ticketPrice: 900 });
      expect(updateRes.status).toBe(200);

      const meRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${customerAToken}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.bookings[0].totalPrice).toBe(1000);
    });
  });

  describe('GET /api/bookings/me', () => {
    it('rejects unauthenticated access (401) and returns only the logged-in user bookings without sensitive user fields', async () => {
      const app = buildApp();
      const event = await createUpcomingEvent({ seatsAvailable: 20 });

      const noAuth = await request(app).get('/api/bookings/me');
      expect(noAuth.status).toBe(401);

      await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({ tickets: 2 });

      await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${customerBToken}`)
        .send({ tickets: 3 });

      const resA = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${customerAToken}`);

      expect(resA.status).toBe(200);
      expect(resA.body.bookings).toHaveLength(1);
      expect(resA.body.bookings[0]).toMatchObject({
        userId: customerAId,
        tickets: 2,
        status: 'confirmed',
        event: {
          id: event.id,
          eventCode: 'BOOK-2026-01',
          name: 'Indie Music Night'
        }
      });
      expect(resA.body.bookings[0].user).toBeUndefined();

      const adminBookings = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminBookings.status).toBe(200);
      expect(adminBookings.body.bookings).toEqual([]);
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('cancels own booking before event start, restores seats, and allows sold-out event to be booked again', async () => {
      const app = buildApp();
      const event = await createUpcomingEvent({ seatsAvailable: 2 });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({ tickets: 2 });
      const bookingId = bookRes.body.booking.id;

      expect((await prisma.event.findUnique({ where: { id: event.id } }))?.seatsAvailable).toBe(0);

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${customerAToken}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.booking).toMatchObject({
        id: bookingId,
        status: 'cancelled'
      });
      expect(cancelRes.body.booking.cancelledAt).toEqual(expect.any(String));
      expect((await prisma.event.findUnique({ where: { id: event.id } }))?.seatsAvailable).toBe(2);

      const rebookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${customerBToken}`)
        .send({ tickets: 1 });
      expect(rebookRes.status).toBe(201);
    });

    it('prevents repeated cancellation, cancellation after event start, and cancellation by another user (including admin)', async () => {
      const app = buildApp();
      const futureEvent = await createUpcomingEvent({ eventCode: 'CANC-01', seatsAvailable: 10 });

      const bookRes = await request(app)
        .post(`/api/events/${futureEvent.id}/book`)
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({ tickets: 2 });
      const bookingId = bookRes.body.booking.id;

      // Unauthenticated
      expect((await request(app).post(`/api/bookings/${bookingId}/cancel`)).status).toBe(401);

      // Customer B cannot cancel Customer A's booking
      const byOtherCustomer = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${customerBToken}`);
      expect(byOtherCustomer.status).toBe(403);

      // Even Admin who did not own the booking cannot cancel it
      const byAdmin = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(byAdmin.status).toBe(403);
      expect((await prisma.event.findUnique({ where: { id: futureEvent.id } }))?.seatsAvailable).toBe(8);

      // Owner cancels once
      const firstCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${customerAToken}`);
      expect(firstCancel.status).toBe(200);
      expect((await prisma.event.findUnique({ where: { id: futureEvent.id } }))?.seatsAvailable).toBe(10);

      // Repeated cancellation rejected without double-restoring seats
      const secondCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${customerAToken}`);
      expect(secondCancel.status).toBe(400);
      expect((await prisma.event.findUnique({ where: { id: futureEvent.id } }))?.seatsAvailable).toBe(10);

      // Cancellation after event starts rejected
      const startedEvent = await createUpcomingEvent({
        eventCode: 'STARTED-01',
        dateTime: new Date(Date.now() + 60_000),
        seatsAvailable: 5
      });
      const startedBooking = await prisma.booking.create({
        data: {
          userId: customerAId,
          eventId: startedEvent.id,
          tickets: 2,
          totalPrice: 2400
        }
      });
      await prisma.event.update({
        where: { id: startedEvent.id },
        data: { dateTime: new Date(Date.now() - 10_000) }
      });

      const afterStartCancel = await request(app)
        .post(`/api/bookings/${startedBooking.id}/cancel`)
        .set('Authorization', `Bearer ${customerAToken}`);
      expect(afterStartCancel.status).toBe(400);
      expect((await prisma.booking.findUnique({ where: { id: startedBooking.id } }))?.status).toBe('confirmed');

      const missingBooking = await request(app)
        .post('/api/bookings/99999/cancel')
        .set('Authorization', `Bearer ${customerAToken}`);
      expect(missingBooking.status).toBe(404);

      const badBookingId = await request(app)
        .post('/api/bookings/invalid-id/cancel')
        .set('Authorization', `Bearer ${customerAToken}`);
      expect(badBookingId.status).toBe(400);
    });
  });

  describe('Concurrency & Transaction Atomicity', () => {
    it('prevents overbooking when competing concurrent booking requests arrive simultaneously', async () => {
      const app = buildApp();
      const event = await createUpcomingEvent({ eventCode: 'RACE-BOOK', seatsAvailable: 4 });

      const responses = await Promise.all([
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${customerAToken}`)
          .send({ tickets: 3 }),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${customerBToken}`)
          .send({ tickets: 3 })
      ]);

      const statuses = responses.map((r) => r.status).sort((a, b) => a - b);
      expect(statuses).toEqual([201, 400]);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(1);
      expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(1);
    });

    it('handles 5 simultaneous 1-ticket bookings for 2 remaining seats without overselling', async () => {
      const app = buildApp();
      const event = await createUpcomingEvent({ eventCode: 'RACE-5X1', seatsAvailable: 2 });

      const tokens = [customerAToken, customerBToken, customerAToken, customerBToken, customerAToken];
      const responses = await Promise.all(
        tokens.map((token) =>
          request(app)
            .post(`/api/events/${event.id}/book`)
            .set('Authorization', `Bearer ${token}`)
            .send({ tickets: 1 })
        )
      );

      const createdCount = responses.filter((r) => r.status === 201).length;
      const failedCount = responses.filter((r) => r.status === 400).length;

      expect(createdCount).toBe(2);
      expect(failedCount).toBe(3);
      expect((await prisma.event.findUnique({ where: { id: event.id } }))?.seatsAvailable).toBe(0);
      expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(2);
    });

    it('prevents double seat restoration when concurrent cancellation requests arrive simultaneously', async () => {
      const app = buildApp();
      const event = await createUpcomingEvent({ eventCode: 'RACE-CANCEL', seatsAvailable: 10 });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({ tickets: 4 });
      const bookingId = bookRes.body.booking.id;

      const responses = await Promise.all([
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${customerAToken}`),
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${customerAToken}`)
      ]);

      const statuses = responses.map((r) => r.status).sort((a, b) => a - b);
      expect(statuses).toEqual([200, 400]);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(10);
    });

    it('rolls back seat deduction in SQLite when booking insertion fails inside the transaction', async () => {
      const event = await createUpcomingEvent({ eventCode: 'ROLLBACK-01', seatsAvailable: 5 });

      const failingPrisma = prisma.$extends({
        query: {
          booking: {
            async create() {
              throw new Error('Simulated mid-transaction failure');
            }
          }
        }
      }) as unknown as PrismaClient;

      const service = new BookingService(failingPrisma);
      await expect(service.bookTickets(customerAId, event.id, 3)).rejects.toThrow(
        'Simulated mid-transaction failure'
      );

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.seatsAvailable).toBe(5);
      expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(0);
    });
  });
});
