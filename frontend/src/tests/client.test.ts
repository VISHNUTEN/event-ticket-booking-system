import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiClientError,
  apiRequest,
  getErrorMessage,
  resolveApiBaseUrl,
  setUnauthorizedListener
} from '../api/client';
import { saveAuthSession } from '../utils/authStorage';

describe('API Client & HTTP Error Handling', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setUnauthorizedListener(null);
    vi.restoreAllMocks();
  });

  it('attaches Bearer token for protected requests and omits it for public requests', async () => {
    const payload = btoa(JSON.stringify({ userId: 1, exp: Math.floor(Date.now() / 1000) + 3600 }));
    const validJwt = `header.${payload}.sig`;
    saveAuthSession({
      token: validJwt,
      user: { id: 1, name: 'Test', email: 'test@example.com', role: 'CUSTOMER' }
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ token: validJwt, user: { id: 1 } }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      );
    globalThis.fetch = fetchMock as typeof fetch;

    await apiRequest('/events');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      Authorization: `Bearer ${validJwt}`
    });

    await apiRequest('/auth/login', { method: 'POST', body: { email: 'a@b.c' }, auth: false });
    expect((fetchMock.mock.calls[1][1]?.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('handles 401 by triggering unauthorizedListener and handles 403/404/409/network errors cleanly', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedListener(onUnauthorized);

    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } }),
          { status: 401, headers: { 'content-type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 'CONFLICT', message: 'Duplicate event code' } }),
          { status: 409, headers: { 'content-type': 'application/json' } }
        )
      )
      .mockRejectedValueOnce(new TypeError('Failed to fetch')) as typeof fetch;

    await expect(apiRequest('/events')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Invalid or expired token'
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    await expect(apiRequest('/events', { method: 'POST', body: {} })).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
      message: 'Duplicate event code'
    });

    await expect(apiRequest('/events')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR'
    });

    expect(getErrorMessage(new ApiClientError(403, 'FORBIDDEN', 'Denied'), 'Fallback')).toBe('Denied');
    expect(getErrorMessage(new Error('raw'), 'Fallback')).toBe('Fallback');
  });

  it('resolves VITE_API_BASE_URL safely and prevents silent localhost fallback in non-local hosts', () => {
    expect(resolveApiBaseUrl('https://api.example.com/api/', 'app.vercel.app')).toBe(
      'https://api.example.com/api'
    );
    expect(resolveApiBaseUrl(undefined, 'localhost')).toBe('http://localhost:4000/api');
    expect(resolveApiBaseUrl(undefined, '127.0.0.1')).toBe('http://localhost:4000/api');
    expect(() => resolveApiBaseUrl('', 'app.vercel.app')).toThrow(
      /Missing VITE_API_BASE_URL/i
    );
  });
});
