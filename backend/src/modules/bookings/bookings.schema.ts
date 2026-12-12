import { z } from 'zod';
import { positiveIntIdParamsSchema } from '../../utils/validation';

export const bookingIdParamsSchema = positiveIntIdParamsSchema('ID');

export const bookTicketsSchema = z.object({
  tickets: z
    .number({ invalid_type_error: 'tickets must be a whole number' })
    .int('tickets must be a whole number')
    .min(1, 'tickets must be at least 1')
});

export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;
