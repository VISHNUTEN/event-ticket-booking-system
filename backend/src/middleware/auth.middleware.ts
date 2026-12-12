import type { NextFunction, Request, Response } from 'express';
import { getJwtSecret } from '../config/env';
import { AppError } from '../utils/appError';
import { verifyAccessToken } from '../utils/jwt';

/**
 * Verifies the Bearer JWT in the Authorization header and attaches `req.user`.
 */
export function createAuthenticateMiddleware(secretProvider: () => string = () => getJwtSecret()) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(AppError.unauthorized('Authentication token is required'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      next(AppError.unauthorized('Authentication token is required'));
      return;
    }

    try {
      const payload = verifyAccessToken(token, secretProvider());
      req.user = {
        id: payload.userId,
        email: payload.email,
        role: payload.role
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}

export const authenticate = createAuthenticateMiddleware();
