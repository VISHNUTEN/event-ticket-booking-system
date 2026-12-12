import { Router, type RequestHandler } from 'express';
import { requireAdmin } from '../../middleware/role.middleware';
import { validateRequest } from '../../middleware/validate.middleware';
import type { EventsController } from './events.controller';
import {
  addSeatsSchema,
  createEventSchema,
  eventIdParamsSchema,
  searchEventsQuerySchema,
  updateEventSchema
} from './events.schema';

export function createEventsRouter(
  eventsController: EventsController,
  authenticate: RequestHandler
): Router {
  const router = Router();

  router.use(authenticate);

  router.get('/', eventsController.listUpcoming);
  router.get(
    '/search',
    validateRequest({ query: searchEventsQuerySchema }),
    eventsController.search
  );

  router.post(
    '/',
    requireAdmin,
    validateRequest({ body: createEventSchema }),
    eventsController.create
  );
  router.put(
    '/:id',
    requireAdmin,
    validateRequest({ params: eventIdParamsSchema, body: updateEventSchema }),
    eventsController.update
  );
  router.delete(
    '/:id',
    requireAdmin,
    validateRequest({ params: eventIdParamsSchema }),
    eventsController.remove
  );
  router.post(
    '/:id/add-seats',
    requireAdmin,
    validateRequest({ params: eventIdParamsSchema, body: addSeatsSchema }),
    eventsController.addSeats
  );

  return router;
}
