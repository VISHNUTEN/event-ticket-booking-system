import { describe, expect, it, vi } from 'vitest';
import { Prisma, type PrismaClient } from '@prisma/client';
import { EventService } from '../../src/modules/events/events.service';
import { AppError } from '../../src/utils/appError';

describe('EventService (Unit)', () => {
  function createMockPrisma() {
    return {
      event: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn()
      },
      booking: {
        count: vi.fn()
      }
    } as unknown as PrismaClient;
  }

  it('creates an event and converts ticketPrice Decimal to number', async () => {
    const mockPrisma = createMockPrisma();
    const now = new Date('2026-12-12T10:00:00.000Z');
    const eventDate = new Date('2026-12-25T19:00:00.000Z');

    (mockPrisma.event.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    (mockPrisma.event.create as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 1,
      eventCode: 'CONC-2026-01',
      name: 'Indie Music Night',
      venue: 'Palace Grounds',
      category: 'concert',
      dateTime: eventDate,
      ticketPrice: new Prisma.Decimal(1200),
      seatsAvailable: 200,
      createdAt: now,
      updatedAt: now
    });

    const service = new EventService(mockPrisma);
    const result = await service.createEvent({
      eventCode: 'CONC-2026-01',
      name: 'Indie Music Night',
      venue: 'Palace Grounds',
      category: 'concert',
      dateTime: eventDate,
      ticketPrice: 1200,
      seatsAvailable: 200
    });

    expect(result.event.ticketPrice).toBe(1200);
    expect(typeof result.event.ticketPrice).toBe('number');
    expect(result.event.eventCode).toBe('CONC-2026-01');
  });

  it('rejects creating an event with an existing eventCode (409 CONFLICT)', async () => {
    const mockPrisma = createMockPrisma();
    (mockPrisma.event.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({ id: 99 });

    const service = new EventService(mockPrisma);
    await expect(
      service.createEvent({
        eventCode: 'CONC-2026-01',
        name: 'Duplicate Event',
        venue: 'Hall',
        category: 'concert',
        dateTime: new Date('2026-12-25T19:00:00.000Z'),
        ticketPrice: 500,
        seatsAvailable: 50
      })
    ).rejects.toMatchObject<Partial<AppError>>({
      statusCode: 409,
      code: 'CONFLICT'
    });
  });

  it('allows updating an event with its own eventCode while rejecting another event code conflict', async () => {
    const mockPrisma = createMockPrisma();
    const eventDate = new Date('2026-12-25T19:00:00.000Z');

    (mockPrisma.event.findUnique as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({
        id: 1,
        eventCode: 'EVT-1',
        name: 'Original',
        venue: 'V1',
        category: 'concert',
        dateTime: eventDate,
        ticketPrice: new Prisma.Decimal(500),
        seatsAvailable: 100
      })
      .mockResolvedValueOnce({
        id: 1,
        eventCode: 'EVT-1'
      })
      .mockResolvedValueOnce({
        id: 2,
        eventCode: 'EVT-2'
      });

    (mockPrisma.event.update as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 1,
      eventCode: 'EVT-1',
      name: 'Updated Name',
      venue: 'V1',
      category: 'concert',
      dateTime: eventDate,
      ticketPrice: new Prisma.Decimal(600),
      seatsAvailable: 100,
      createdAt: eventDate,
      updatedAt: eventDate
    });

    const service = new EventService(mockPrisma);

    const updated = await service.updateEvent(1, {
      eventCode: 'EVT-1',
      name: 'Updated Name',
      ticketPrice: 600
    });
    expect(updated.event.name).toBe('Updated Name');

    await expect(
      service.updateEvent(1, { eventCode: 'EVT-2' })
    ).rejects.toMatchObject<Partial<AppError>>({ statusCode: 409, code: 'CONFLICT' });
  });

  it('rejects deleting an event that has existing bookings (409 CONFLICT)', async () => {
    const mockPrisma = createMockPrisma();
    (mockPrisma.event.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({ id: 5 });
    (mockPrisma.booking.count as ReturnType<typeof vi.fn>).mockResolvedValue(2);

    const service = new EventService(mockPrisma);
    await expect(service.deleteEvent(5)).rejects.toMatchObject<Partial<AppError>>({
      statusCode: 409,
      code: 'CONFLICT'
    });
    expect(mockPrisma.event.delete).not.toHaveBeenCalled();
  });

  it('throws 404 NOT_FOUND when adding seats to a non-existent event', async () => {
    const mockPrisma = createMockPrisma();
    (mockPrisma.event.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    const service = new EventService(mockPrisma);
    await expect(service.addSeats(999, 50)).rejects.toMatchObject<Partial<AppError>>({
      statusCode: 404,
      code: 'NOT_FOUND'
    });
  });

  describe('Phase 7 Edge-Case Audit', () => {
    it('maps Prisma P2002 race on create/update to 409 and P2003 race on delete to 409', async () => {
      const mockPrisma = createMockPrisma();
      const p2002 = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: '6.19.3'
      });
      const p2003 = new Prisma.PrismaClientKnownRequestError('Foreign key constraint', {
        code: 'P2003',
        clientVersion: '6.19.3'
      });

      const service = new EventService(mockPrisma);

      (mockPrisma.event.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      (mockPrisma.event.create as ReturnType<typeof vi.fn>).mockRejectedValue(p2002);
      await expect(
        service.createEvent({
          eventCode: 'RACE-01',
          name: 'Race Event',
          venue: 'Hall',
          category: 'concert',
          dateTime: new Date('2027-01-01T10:00:00Z'),
          ticketPrice: 100,
          seatsAvailable: 10
        })
      ).rejects.toMatchObject<Partial<AppError>>({ statusCode: 409 });

      (mockPrisma.event.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 1,
        eventCode: 'RACE-01'
      });
      (mockPrisma.booking.count as ReturnType<typeof vi.fn>).mockResolvedValue(0);
      (mockPrisma.event.delete as ReturnType<typeof vi.fn>).mockRejectedValue(p2003);
      await expect(service.deleteEvent(1)).rejects.toMatchObject<Partial<AppError>>({
        statusCode: 409
      });
    });

    it('builds contains filters cleanly for active Prisma provider', async () => {
      const mockPrisma = createMockPrisma();
      (mockPrisma.event.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      const service = new EventService(mockPrisma);
      await service.searchEvents({
        name: 'jazz',
        venue: 'hall',
        category: 'concert'
      });

      const callArg = (mockPrisma.event.findMany as ReturnType<typeof vi.fn>).mock.calls[0][0];
      const expectedMode = 'QueryMode' in Prisma ? { mode: 'insensitive' } : {};

      expect(callArg.where.AND).toEqual(
        expect.arrayContaining([
          { name: { contains: 'jazz', ...expectedMode } },
          { venue: { contains: 'hall', ...expectedMode } },
          { category: { contains: 'concert', ...expectedMode } }
        ])
      );
    });
  });
});
