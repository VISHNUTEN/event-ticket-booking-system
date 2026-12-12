import { z } from 'zod';

/**
 * Validates route `:id` parameters as strictly positive whole integers.
 */
export function positiveIntIdParamsSchema(label = 'ID') {
  return z.object({
    id: z
      .string()
      .regex(/^\d+$/, `${label} must be a positive integer`)
      .transform(Number)
      .refine((val) => val > 0, `${label} must be a positive integer`)
  });
}
