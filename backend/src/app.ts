import type { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env, getJwtSecret } from './config/env';
import { prisma as defaultPrisma } from './config/prisma';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import { AuthController } from './modules/auth/auth.controller';
import { createAuthRouter } from './modules/auth/auth.routes';
import { AuthService } from './modules/auth/auth.service';

export interface CreateAppOptions {
  corsOrigin?: string;
  prisma?: PrismaClient;
  jwtSecret?: string;
  jwtExpiresIn?: string;
  configureRoutes?: (app: Express) => void;
}

/**
 * Builds and configures the Express application without binding a network port.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const db = options.prisma ?? defaultPrisma;
  const secretProvider = () => getJwtSecret(options.jwtSecret);

  app.use(helmet());
  app.use(
    cors({
      origin: options.corsOrigin ?? env.CORS_ORIGIN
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

  if (options.configureRoutes) {
    options.configureRoutes(app);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
