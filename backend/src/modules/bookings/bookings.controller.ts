import type { Request, Response } from 'express';
import { AppError } from '../../utils/appError';
import type { BookTicketsInput } from './bookings.schema';
import type { BookingService } from './bookings.service';

function requireUserId(req: Request): number {
  if (!req.user) {
    throw AppError.unauthorized('Authentication token is required');
  }
  return req.user.id;
}

export class BookingsController {
  constructor(private readonly bookingService: BookingService) {}

  book = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const eventId = Number(req.params.id);
    const { tickets } = req.body as BookTicketsInput;
    const result = await this.bookingService.bookTickets(userId, eventId, tickets);
    res.status(201).json(result);
  };

  getMyBookings = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const result = await this.bookingService.getMyBookings(userId);
    res.status(200).json(result);
  };

  cancel = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const bookingId = Number(req.params.id);
    const result = await this.bookingService.cancelBooking(userId, bookingId);
    res.status(200).json(result);
  };
}
