import type { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env, getJwtSecret } from './config/env';
import { prisma as defaultPrisma } from './config/prisma';
import { createAuthenticateMiddleware } from './middleware/auth.middleware';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import { AuthController } from './modules/auth/auth.controller';
import { createAuthRouter } from './modules/auth/auth.routes';
import { AuthService } from './modules/auth/auth.service';
import { BookingsController } from './modules/bookings/bookings.controller';
import {
  createBookingsRouter,
  createEventBookingRouter
} from './modules/bookings/bookings.routes';
import { BookingService } from './modules/bookings/bookings.service';
import { EventsController } from './modules/events/events.controller';
import { createEventsRouter } from './modules/events/events.routes';
import { EventService } from './modules/events/events.service';

export interface CreateAppOptions {
  corsOrigin?: string;
  prisma?: PrismaClient;
  jwtSecret?: string;
  jwtExpiresIn?: string;
  configureRoutes?: (app: Express) => void;
}

function parseCorsOrigin(rawOrigin: string): string | string[] {
  const origins = rawOrigin
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (origins.length <= 1) {
    return origins[0] ?? 'http://localhost:5173';
  }

  return origins;
}

/**
 * Builds and configures the Express application without binding a network port.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const db = options.prisma ?? defaultPrisma;
  const secretProvider = () => getJwtSecret(options.jwtSecret);
  const authenticate = createAuthenticateMiddleware(secretProvider);

  app.use(helmet());
  app.use(
    cors({
      origin: parseCorsOrigin(options.corsOrigin ?? env.CORS_ORIGIN)
    })
  );
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  const authService = new AuthService(
    db,
    secretProvider,
    options.jwtExpiresIn ?? env.JWT_EXPIRES_IN
  );
  const authController = new AuthController(authService);
  app.use('/api/auth', createAuthRouter(authController));

  const bookingService = new BookingService(db);
  const bookingsController = new BookingsController(bookingService);

  const eventService = new EventService(db);
  const eventsController = new EventsController(eventService);
  app.use('/api/events', createEventBookingRouter(bookingsController, authenticate));
  app.use('/api/events', createEventsRouter(eventsController, authenticate));
  app.use('/api/bookings', createBookingsRouter(bookingsController, authenticate));

  if (options.configureRoutes) {
    options.configureRoutes(app);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
