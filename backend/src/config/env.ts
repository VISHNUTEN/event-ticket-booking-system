import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.string().trim().min(1).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  JWT_SECRET: z.string().trim().min(1).optional(),
  JWT_EXPIRES_IN: z.string().trim().min(1).default('24h')
});

export type EnvConfig = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): EnvConfig {
  return envSchema.parse(source);
}

export const env = loadEnv();

export function getJwtSecret(override?: string): string {
  const secret = (override ?? process.env.JWT_SECRET)?.trim();
  if (!secret) {
    throw new Error('Missing required JWT_SECRET environment variable');
  }
  return secret;
}
