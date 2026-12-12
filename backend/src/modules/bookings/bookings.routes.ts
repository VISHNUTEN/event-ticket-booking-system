import { Router, type RequestHandler } from 'express';
import { validateRequest } from '../../middleware/validate.middleware';
import type { BookingsController } from './bookings.controller';
import { bookTicketsSchema, bookingIdParamsSchema } from './bookings.schema';

export function createEventBookingRouter(
  bookingsController: BookingsController,
  authenticate: RequestHandler
): Router {
  const router = Router();

  router.post(
    '/:id/book',
    authenticate,
    validateRequest({ params: bookingIdParamsSchema, body: bookTicketsSchema }),
    bookingsController.book
  );

  return router;
}

export function createBookingsRouter(
  bookingsController: BookingsController,
  authenticate: RequestHandler
): Router {
  const router = Router();

  router.use(authenticate);

  router.get('/me', bookingsController.getMyBookings);
  router.post(
    '/:id/cancel',
    validateRequest({ params: bookingIdParamsSchema }),
    bookingsController.cancel
  );

  return router;
}
