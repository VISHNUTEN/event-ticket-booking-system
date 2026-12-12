import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError, formatZodIssues } from '../utils/appError';

interface JsonSyntaxError extends SyntaxError {
  status?: number;
  type?: string;
}

function isMalformedJsonError(error: unknown): error is JsonSyntaxError {
  return (
    error instanceof SyntaxError &&
    ((error as JsonSyntaxError).status === 400 ||
      (error as JsonSyntaxError).type === 'entity.parse.failed')
  );
}

function sendErrorResponse(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: { field: string; message: string }[]
): void {
  res.status(statusCode).json({
    error: {
      code,
      message,
      ...(details ? { details } : {})
    }
  });
}

/**
 * Handles requests that do not match any registered route.
 */
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

/**
 * Centralized error-handling middleware returning standardized API error responses.
 */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (error instanceof AppError) {
    sendErrorResponse(res, error.statusCode, error.code, error.message, error.details);
    return;
  }

  if (error instanceof ZodError) {
    sendErrorResponse(res, 400, 'VALIDATION_ERROR', 'Validation failed', formatZodIssues(error));
    return;
  }

  if (isMalformedJsonError(error)) {
    sendErrorResponse(res, 400, 'INVALID_JSON', 'Malformed JSON request body');
    return;
  }

  sendErrorResponse(res, 500, 'INTERNAL_SERVER_ERROR', 'An unexpected error occurred');
}
