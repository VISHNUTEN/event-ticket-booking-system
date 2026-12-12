import type { User } from '../types';

export interface StoredAuthSession {
  token: string;
  user: User;
}

const AUTH_STORAGE_KEY = 'etbs_auth';

/**
 * Security trade-off:
 * Storing JWTs in localStorage simplifies SPA Bearer token calls across ports during
 * development, though localStorage is readable by any script if XSS occurs.
 * To mitigate risk, we never store passwords, keep storage access isolated here,
 * and clear expired or 401-rejected tokens immediately. Production deployments
 * can migrate to HttpOnly Secure SameSite cookies with minimal changes here.
 */

export function isTokenExpired(token: string, nowSeconds: number = Math.floor(Date.now() / 1000)): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64)) as { exp?: number };
    if (typeof payload.exp !== 'number') return false;
    return payload.exp <= nowSeconds;
  } catch {
    return true;
  }
}

export function readAuthSession(): StoredAuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (!parsed.token || !parsed.user) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    if (isTokenExpired(parsed.token)) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return { token: parsed.token, user: parsed.user };
  } catch {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  }
}

export function saveAuthSession(session: StoredAuthSession): void {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export function clearAuthSession(): void {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}
