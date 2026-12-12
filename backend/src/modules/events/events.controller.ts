import type { Request, Response } from 'express';
import type {
  AddSeatsInput,
  CreateEventInput,
  SearchEventsFilters,
  UpdateEventInput
} from './events.schema';
import type { EventService } from './events.service';

export class EventsController {
  constructor(private readonly eventService: EventService) {}

  create = async (req: Request, res: Response): Promise<void> => {
    const result = await this.eventService.createEvent(req.body as CreateEventInput);
    res.status(201).json(result);
  };

  listUpcoming = async (_req: Request, res: Response): Promise<void> => {
    const result = await this.eventService.listUpcomingEvents();
    res.status(200).json(result);
  };

  search = async (_req: Request, res: Response): Promise<void> => {
    const filters = (res.locals.validatedQuery ?? {}) as SearchEventsFilters;
    const result = await this.eventService.searchEvents(filters);
    res.status(200).json(result);
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const id = Number(req.params.id);
    const result = await this.eventService.updateEvent(id, req.body as UpdateEventInput);
    res.status(200).json(result);
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const id = Number(req.params.id);
    const result = await this.eventService.deleteEvent(id);
    res.status(200).json(result);
  };

  addSeats = async (req: Request, res: Response): Promise<void> => {
    const id = Number(req.params.id);
    const { seats } = req.body as AddSeatsInput;
    const result = await this.eventService.addSeats(id, seats);
    res.status(200).json(result);
  };
}
