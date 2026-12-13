import { Prisma, type Event, type PrismaClient } from '@prisma/client';
import { AppError } from '../../utils/appError';
import type {
  CreateEventInput,
  SearchEventsFilters,
  UpdateEventInput
} from './events.schema';

export interface EventDto {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPrice: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

export class EventService {
  constructor(private readonly prisma: PrismaClient) {}

  private buildContainsFilter(value: string): Prisma.StringFilter<'Event'> {
    const filter: Record<string, unknown> = { contains: value };
    // Prisma PostgreSQL client exports QueryMode and requires mode: 'insensitive' for parity with SQLite LIKE
    if ('QueryMode' in Prisma) {
      filter.mode = 'insensitive';
    }
    return filter as Prisma.StringFilter<'Event'>;
  }

  async createEvent(input: CreateEventInput): Promise<{ event: EventDto }> {
    const eventCode = input.eventCode.trim().toUpperCase();

    const existing = await this.prisma.event.findUnique({
      where: { eventCode },
      select: { id: true }
    });
    if (existing) {
      throw AppError.conflict(`Event with code "${eventCode}" already exists`);
    }

    try {
      const event = await this.prisma.event.create({
        data: {
          eventCode,
          name: input.name,
          venue: input.venue,
          category: input.category,
          dateTime: input.dateTime,
          ticketPrice: input.ticketPrice,
          seatsAvailable: input.seatsAvailable
        }
      });

      return { event: this.toEventDto(event) };
    } catch (error) {
      this.rethrowIfDuplicateCode(error, eventCode);
      throw error;
    }
  }

  async listUpcomingEvents(now: Date = new Date()): Promise<{ events: EventDto[] }> {
    const events = await this.prisma.event.findMany({
      where: {
        dateTime: { gt: now }
      },
      orderBy: { dateTime: 'asc' }
    });

    return { events: events.map((event) => this.toEventDto(event)) };
  }

  async searchEvents(
    filters: SearchEventsFilters,
    now: Date = new Date()
  ): Promise<{ events: EventDto[] }> {
    const conditions: Prisma.EventWhereInput[] = [{ dateTime: { gt: now } }];

    if (filters.name) {
      conditions.push({ name: this.buildContainsFilter(filters.name) });
    }
    if (filters.venue) {
      conditions.push({ venue: this.buildContainsFilter(filters.venue) });
    }
    if (filters.category) {
      conditions.push({ category: this.buildContainsFilter(filters.category) });
    }
    if (filters.startDate) {
      conditions.push({ dateTime: { gte: filters.startDate } });
    }
    if (filters.endDate) {
      conditions.push({ dateTime: { lte: filters.endDate } });
    }
    if (filters.minPrice !== undefined) {
      conditions.push({ ticketPrice: { gte: filters.minPrice } });
    }
    if (filters.maxPrice !== undefined) {
      conditions.push({ ticketPrice: { lte: filters.maxPrice } });
    }

    const events = await this.prisma.event.findMany({
      where: { AND: conditions },
      orderBy: { dateTime: 'asc' }
    });

    return { events: events.map((event) => this.toEventDto(event)) };
  }

  async updateEvent(id: number, input: UpdateEventInput): Promise<{ event: EventDto }> {
    const existing = await this.findEventOrThrow(id);

    const nextCode = input.eventCode ? input.eventCode.trim().toUpperCase() : undefined;
    if (nextCode && nextCode !== existing.eventCode) {
      const codeOwner = await this.prisma.event.findUnique({
        where: { eventCode: nextCode },
        select: { id: true }
      });
      if (codeOwner && codeOwner.id !== id) {
        throw AppError.conflict(`Event with code "${nextCode}" already exists`);
      }
    }

    try {
      const updated = await this.prisma.event.update({
        where: { id },
        data: {
          ...(nextCode !== undefined ? { eventCode: nextCode } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.venue !== undefined ? { venue: input.venue } : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.dateTime !== undefined ? { dateTime: input.dateTime } : {}),
          ...(input.ticketPrice !== undefined ? { ticketPrice: input.ticketPrice } : {}),
          ...(input.seatsAvailable !== undefined ? { seatsAvailable: input.seatsAvailable } : {})
        }
      });

      return { event: this.toEventDto(updated) };
    } catch (error) {
      this.rethrowIfDuplicateCode(error, nextCode ?? existing.eventCode);
      throw error;
    }
  }

  async deleteEvent(id: number): Promise<{ message: string }> {
    await this.findEventOrThrow(id);

    const bookingCount = await this.prisma.booking.count({
      where: { eventId: id }
    });
    if (bookingCount > 0) {
      throw AppError.conflict('Cannot delete an event that has existing bookings');
    }

    try {
      await this.prisma.event.delete({ where: { id } });
      return { message: 'Event deleted successfully' };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw AppError.conflict('Cannot delete an event that has existing bookings');
      }
      throw error;
    }
  }

  async addSeats(id: number, seats: number): Promise<{ event: EventDto }> {
    await this.findEventOrThrow(id);

    const updated = await this.prisma.event.update({
      where: { id },
      data: {
        seatsAvailable: { increment: seats }
      }
    });

    return { event: this.toEventDto(updated) };
  }

  private async findEventOrThrow(id: number): Promise<Event> {
    const existing = await this.prisma.event.findUnique({ where: { id } });
    if (!existing) {
      throw AppError.notFound(`Event with id ${id} not found`);
    }
    return existing;
  }

  private rethrowIfDuplicateCode(error: unknown, eventCode: string): void {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw AppError.conflict(`Event with code "${eventCode}" already exists`);
    }
  }

  private toEventDto(event: Event): EventDto {
    return {
      id: event.id,
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      dateTime: event.dateTime,
      ticketPrice: Number(event.ticketPrice),
      seatsAvailable: event.seatsAvailable,
      createdAt: event.createdAt,
      updatedAt: event.updatedAt
    };
  }
}
