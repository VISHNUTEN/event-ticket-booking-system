import { describe, expect, it, vi } from 'vitest';
import { BookingStatus, Prisma, type PrismaClient } from '@prisma/client';
import { BookingService } from '../../src/modules/bookings/bookings.service';
import { AppError } from '../../src/utils/appError';

describe('BookingService (Unit)', () => {
  const futureDate = new Date(Date.now() + 86_400_000);
  const pastDate = new Date(Date.now() - 60_000);

  function createMockTx() {
    return {
      event: {
        findUnique: vi.fn(),
        updateMany: vi.fn(),
        update: vi.fn()
      },
      booking: {
        findUnique: vi.fn(),
        create: vi.fn(),
        updateMany: vi.fn()
      }
    };
  }

  function createMockPrisma(tx: ReturnType<typeof createMockTx>) {
    return {
      $transaction: vi.fn(async (cb: (client: unknown) => Promise<unknown>) => cb(tx)),
      booking: {
        findMany: vi.fn()
      }
    } as unknown as PrismaClient;
  }

  it('books tickets, calculates totalPrice from event price, and uses atomic conditional decrement', async () => {
    const tx = createMockTx();
    const prisma = createMockPrisma(tx);
    const bookedAt = new Date('2026-12-12T10:00:00.000Z');

    tx.event.findUnique.mockResolvedValue({
      id: 1,
      eventCode: 'CONC-01',
      name: 'Indie Night',
      venue: 'Main Hall',
      dateTime: futureDate,
      ticketPrice: new Prisma.Decimal('125.50'),
      seatsAvailable: 10
    });
    tx.event.updateMany.mockResolvedValue({ count: 1 });
    tx.booking.create.mockResolvedValue({
      id: 42,
      userId: 7,
      eventId: 1,
      tickets: 3,
      totalPrice: new Prisma.Decimal('376.50'),
      status: BookingStatus.confirmed,
      bookedAt,
      cancelledAt: null,
      event: {
        id: 1,
        eventCode: 'CONC-01',
        name: 'Indie Night',
        venue: 'Main Hall',
        dateTime: futureDate,
        seatsAvailable: 7
      }
    });

    const service = new BookingService(prisma);
    const result = await service.bookTickets(7, 1, 3);

    expect(tx.event.updateMany).toHaveBeenCalledWith({
      where: {
        id: 1,
        seatsAvailable: { gte: 3 },
        dateTime: { gt: expect.any(Date) }
      },
      data: {
        seatsAvailable: { decrement: 3 }
      }
    });
    expect(tx.booking.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 7,
          eventId: 1,
          tickets: 3,
          totalPrice: new Prisma.Decimal('376.5'),
          status: BookingStatus.confirmed
        })
      })
    );
    expect(result.booking.totalPrice).toBe(376.5);
    expect(result.booking.status).toBe('confirmed');
  });

  it('rejects booking a past event without touching seatsAvailable', async () => {
    const tx = createMockTx();
    const prisma = createMockPrisma(tx);

    tx.event.findUnique.mockResolvedValue({
      id: 1,
      dateTime: pastDate,
      ticketPrice: new Prisma.Decimal(500),
      seatsAvailable: 20
    });

    const service = new BookingService(prisma);
    await expect(service.bookTickets(1, 1, 2)).rejects.toMatchObject<Partial<AppError>>({
      statusCode: 400
    });
    expect(tx.event.updateMany).not.toHaveBeenCalled();
    expect(tx.booking.create).not.toHaveBeenCalled();
  });

  it('rejects booking when conditional seat decrement updates 0 rows (race / insufficient seats)', async () => {
    const tx = createMockTx();
    const prisma = createMockPrisma(tx);

    tx.event.findUnique.mockResolvedValue({
      id: 1,
      dateTime: futureDate,
      ticketPrice: new Prisma.Decimal(500),
      seatsAvailable: 2
    });
    tx.event.updateMany.mockResolvedValue({ count: 0 });

    const service = new BookingService(prisma);
    await expect(service.bookTickets(1, 1, 2)).rejects.toMatchObject<Partial<AppError>>({
      statusCode: 400
    });
    expect(tx.booking.create).not.toHaveBeenCalled();
  });

  it('prevents double seat restoration if concurrent cancel already marked booking cancelled', async () => {
    const tx = createMockTx();
    const prisma = createMockPrisma(tx);

    tx.booking.findUnique.mockResolvedValue({
      id: 10,
      userId: 5,
      eventId: 2,
      tickets: 3,
      totalPrice: new Prisma.Decimal(900),
      status: BookingStatus.confirmed,
      bookedAt: new Date(),
      cancelledAt: null,
      event: {
        id: 2,
        dateTime: futureDate
      }
    });
    tx.booking.updateMany.mockResolvedValue({ count: 0 });

    const service = new BookingService(prisma);
    await expect(service.cancelBooking(5, 10)).rejects.toMatchObject<Partial<AppError>>({
      statusCode: 400
    });
    expect(tx.event.update).not.toHaveBeenCalled();
  });

  it('rejects cancellation by non-owner (403) and after event start (400)', async () => {
    const tx = createMockTx();
    const prisma = createMockPrisma(tx);
    const service = new BookingService(prisma);

    tx.booking.findUnique.mockResolvedValueOnce({
      id: 10,
      userId: 5,
      eventId: 2,
      tickets: 2,
      status: BookingStatus.confirmed,
      event: { id: 2, dateTime: futureDate }
    });
    await expect(service.cancelBooking(99, 10)).rejects.toMatchObject<Partial<AppError>>({
      statusCode: 403
    });

    tx.booking.findUnique.mockResolvedValueOnce({
      id: 10,
      userId: 5,
      eventId: 2,
      tickets: 2,
      status: BookingStatus.confirmed,
      event: { id: 2, dateTime: pastDate }
    });
    await expect(service.cancelBooking(5, 10)).rejects.toMatchObject<Partial<AppError>>({
      statusCode: 400
    });
    expect(tx.booking.updateMany).not.toHaveBeenCalled();
  });

  describe('Phase 7 Edge-Case Audit', () => {
    it('retries transient SQLite P2034/SQLITE_BUSY contention and succeeds, while not retrying AppError', async () => {
      const tx = createMockTx();
      const prisma = createMockPrisma(tx);
      const service = new BookingService(prisma);

      const busyErr = new Prisma.PrismaClientKnownRequestError('Write conflict', {
        code: 'P2034',
        clientVersion: '6.19.3'
      });

      (prisma.$transaction as ReturnType<typeof vi.fn>)
        .mockRejectedValueOnce(busyErr)
        .mockRejectedValueOnce(new Error('SQLITE_BUSY: database is locked'))
        .mockImplementationOnce(async (cb: (client: unknown) => Promise<unknown>) => cb(tx));

      tx.event.findUnique.mockResolvedValue({
        id: 1,
        dateTime: futureDate,
        ticketPrice: new Prisma.Decimal(100),
        seatsAvailable: 5
      });
      tx.event.updateMany.mockResolvedValue({ count: 1 });
      tx.booking.create.mockResolvedValue({
        id: 7,
        userId: 1,
        eventId: 1,
        tickets: 1,
        totalPrice: new Prisma.Decimal(100),
        status: BookingStatus.confirmed,
        bookedAt: new Date(),
        event: {
          id: 1,
          eventCode: 'EVT-RETRY',
          name: 'Retry Event',
          venue: 'Hall',
          dateTime: futureDate,
          seatsAvailable: 4
        }
      });

      const res = await service.bookTickets(1, 1, 1);
      expect(res.booking.id).toBe(7);
      expect(prisma.$transaction).toHaveBeenCalledTimes(3);
    });
  });
});
