import { BookingStatus, Prisma, type PrismaClient } from '@prisma/client';
import { AppError } from '../../utils/appError';

export interface BookingEventSummaryDto {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  dateTime: Date;
  seatsAvailable?: number;
  category?: string;
  ticketPrice?: number;
}

export interface BookingDto {
  id: number;
  userId: number;
  eventId: number;
  tickets: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: Date;
  cancelledAt?: Date | null;
  event?: BookingEventSummaryDto;
}

const MAX_TX_RETRIES = 6;

function isRetryableTransactionError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
    return true;
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes('sqlite_busy') ||
      msg.includes('database is locked') ||
      msg.includes('could not serialize access') ||
      msg.includes('deadlock detected')
    );
  }
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTransactionRetry<T>(fn: () => Promise<T>): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (error) {
      if (!isRetryableTransactionError(error) || attempt >= MAX_TX_RETRIES) {
        throw error;
      }
      attempt += 1;
      await sleep(10 * attempt + Math.floor(Math.random() * 15));
    }
  }
}

export class BookingService {
  constructor(private readonly prisma: PrismaClient) {}

  async bookTickets(
    userId: number,
    eventId: number,
    tickets: number,
    now: Date = new Date()
  ): Promise<{ booking: BookingDto }> {
    return withTransactionRetry(() =>
      this.prisma.$transaction(async (tx) => {
        const event = await tx.event.findUnique({ where: { id: eventId } });
        if (!event) {
          throw AppError.notFound(`Event with id ${eventId} not found`);
        }

        if (event.dateTime <= now) {
          throw AppError.badRequest('Cannot book tickets for a past or started event');
        }

        const decremented = await tx.event.updateMany({
          where: {
            id: eventId,
            seatsAvailable: { gte: tickets },
            dateTime: { gt: now }
          },
          data: {
            seatsAvailable: { decrement: tickets }
          }
        });

        if (decremented.count === 0) {
          throw AppError.badRequest('Not enough seats available');
        }

        const totalPrice = new Prisma.Decimal(event.ticketPrice).mul(tickets);

        const booking = await tx.booking.create({
          data: {
            userId,
            eventId,
            tickets,
            totalPrice,
            status: BookingStatus.confirmed
          },
          include: {
            event: {
              select: {
                id: true,
                eventCode: true,
                name: true,
                venue: true,
                dateTime: true,
                seatsAvailable: true
              }
            }
          }
        });

        return {
          booking: {
            id: booking.id,
            userId: booking.userId,
            eventId: booking.eventId,
            tickets: booking.tickets,
            totalPrice: Number(booking.totalPrice),
            status: booking.status,
            bookedAt: booking.bookedAt,
            event: booking.event
          }
        };
      })
    );
  }

  async getMyBookings(userId: number): Promise<{ bookings: BookingDto[] }> {
    const bookings = await this.prisma.booking.findMany({
      where: { userId },
      orderBy: [{ bookedAt: 'desc' }, { id: 'desc' }],
      include: {
        event: {
          select: {
            id: true,
            eventCode: true,
            name: true,
            venue: true,
            category: true,
            dateTime: true,
            ticketPrice: true
          }
        }
      }
    });

    return {
      bookings: bookings.map((booking) => ({
        id: booking.id,
        userId: booking.userId,
        eventId: booking.eventId,
        tickets: booking.tickets,
        totalPrice: Number(booking.totalPrice),
        status: booking.status,
        bookedAt: booking.bookedAt,
        cancelledAt: booking.cancelledAt,
        event: {
          id: booking.event.id,
          eventCode: booking.event.eventCode,
          name: booking.event.name,
          venue: booking.event.venue,
          category: booking.event.category,
          dateTime: booking.event.dateTime,
          ticketPrice: Number(booking.event.ticketPrice)
        }
      }))
    };
  }

  async cancelBooking(
    userId: number,
    bookingId: number,
    now: Date = new Date()
  ): Promise<{ booking: BookingDto }> {
    return withTransactionRetry(() =>
      this.prisma.$transaction(async (tx) => {
        const booking = await tx.booking.findUnique({
          where: { id: bookingId },
          include: {
            event: {
              select: {
                id: true,
                dateTime: true
              }
            }
          }
        });

        if (!booking) {
          throw AppError.notFound(`Booking with id ${bookingId} not found`);
        }

        if (booking.userId !== userId) {
          throw AppError.forbidden('You can only cancel your own bookings');
        }

        if (booking.status === BookingStatus.cancelled) {
          throw AppError.badRequest('Booking has already been cancelled');
        }

        if (booking.event.dateTime <= now) {
          throw AppError.badRequest('Cannot cancel a booking after the event has started');
        }

        const cancelledAt = now;
        const updated = await tx.booking.updateMany({
          where: {
            id: bookingId,
            userId,
            status: BookingStatus.confirmed
          },
          data: {
            status: BookingStatus.cancelled,
            cancelledAt
          }
        });

        if (updated.count === 0) {
          throw AppError.badRequest('Booking has already been cancelled');
        }

        await tx.event.update({
          where: { id: booking.eventId },
          data: {
            seatsAvailable: { increment: booking.tickets }
          }
        });

        return {
          booking: {
            id: booking.id,
            userId: booking.userId,
            eventId: booking.eventId,
            tickets: booking.tickets,
            totalPrice: Number(booking.totalPrice),
            status: BookingStatus.cancelled,
            bookedAt: booking.bookedAt,
            cancelledAt
          }
        };
      })
    );
  }
}
