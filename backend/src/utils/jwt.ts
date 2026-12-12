import { Role } from '@prisma/client';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { AppError } from './appError';

export interface AccessTokenPayload {
  userId: number;
  email: string;
  role: Role;
}

function isValidAccessTokenPayload(decoded: unknown): decoded is AccessTokenPayload {
  if (typeof decoded !== 'object' || decoded === null) return false;
  const candidate = decoded as Record<string, unknown>;
  return (
    typeof candidate.userId === 'number' &&
    Number.isInteger(candidate.userId) &&
    typeof candidate.email === 'string' &&
    (candidate.role === Role.CUSTOMER || candidate.role === Role.ADMIN)
  );
}

export function signAccessToken(
  payload: AccessTokenPayload,
  secret: string,
  expiresIn = '24h'
): string {
  return jwt.sign(payload, secret, {
    expiresIn: expiresIn as SignOptions['expiresIn']
  });
}

export function verifyAccessToken(token: string, secret: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, secret);
    if (!isValidAccessTokenPayload(decoded)) {
      throw AppError.unauthorized('Invalid or expired token');
    }
    return {
      userId: decoded.userId,
      email: decoded.email,
      role: decoded.role
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw AppError.unauthorized('Invalid or expired token');
  }
}
