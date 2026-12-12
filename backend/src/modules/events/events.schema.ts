import { z } from 'zod';
import { positiveIntIdParamsSchema } from '../../utils/validation';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function parseSearchDate(value: string, bound: 'start' | 'end'): Date {
  if (DATE_ONLY_REGEX.test(value)) {
    return new Date(bound === 'start' ? `${value}T00:00:00.000Z` : `${value}T23:59:59.999Z`);
  }
  return new Date(value);
}

export const eventIdParamsSchema = positiveIntIdParamsSchema('Event ID');

export const createEventSchema = z.object({
  eventCode: z
    .string()
    .trim()
    .min(1, 'Event code is required')
    .max(50, 'Event code must be at most 50 characters')
    .transform((val) => val.toUpperCase()),
  name: z
    .string()
    .trim()
    .min(1, 'Event name is required')
    .max(150, 'Event name must be at most 150 characters'),
  venue: z
    .string()
    .trim()
    .min(1, 'Venue is required')
    .max(150, 'Venue must be at most 150 characters'),
  category: z
    .string()
    .trim()
    .min(1, 'Category is required')
    .max(60, 'Category must be at most 60 characters'),
  dateTime: z
    .string()
    .datetime({ offset: true, message: 'dateTime must be a valid ISO-8601 datetime' })
    .transform((val) => new Date(val)),
  ticketPrice: z
    .number({ invalid_type_error: 'ticketPrice must be a number' })
    .finite('ticketPrice must be a valid number')
    .min(0, 'ticketPrice must be >= 0'),
  seatsAvailable: z
    .number({ invalid_type_error: 'seatsAvailable must be a whole number' })
    .int('seatsAvailable must be a whole number')
    .min(0, 'seatsAvailable must be >= 0')
});

export const updateEventSchema = createEventSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update'
  });

export const addSeatsSchema = z.object({
  seats: z
    .number({ invalid_type_error: 'seats must be a whole number' })
    .int('seats must be a whole number')
    .min(1, 'seats must be at least 1')
});

function emptyToUndefined(value: unknown): unknown {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
}

export const searchEventsQuerySchema = z
  .object({
    name: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
    venue: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
    category: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
    startDate: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid startDate')
        .transform((val) => parseSearchDate(val, 'start'))
        .optional()
    ),
    endDate: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid endDate')
        .transform((val) => parseSearchDate(val, 'end'))
        .optional()
    ),
    minPrice: z.preprocess(
      emptyToUndefined,
      z.coerce
        .number({ invalid_type_error: 'minPrice must be a number' })
        .finite()
        .min(0, 'minPrice must be >= 0')
        .optional()
    ),
    maxPrice: z.preprocess(
      emptyToUndefined,
      z.coerce
        .number({ invalid_type_error: 'maxPrice must be a number' })
        .finite()
        .min(0, 'maxPrice must be >= 0')
        .optional()
    )
  })
  .superRefine((data, ctx) => {
    if (
      data.minPrice !== undefined &&
      data.maxPrice !== undefined &&
      data.minPrice > data.maxPrice
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['minPrice'],
        message: 'minPrice cannot exceed maxPrice'
      });
    }
    if (
      data.startDate !== undefined &&
      data.endDate !== undefined &&
      data.startDate > data.endDate
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['startDate'],
        message: 'startDate cannot be after endDate'
      });
    }
  });

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type AddSeatsInput = z.infer<typeof addSeatsSchema>;
export type SearchEventsFilters = z.infer<typeof searchEventsQuerySchema>;
