import type { ApiErrorDetail, ApiErrorPayload } from '../types';
import { readAuthSession } from '../utils/authStorage';

const DEFAULT_DEV_API_BASE_URL = 'http://localhost:4000/api';

export function resolveApiBaseUrl(
  rawUrl: string | undefined = import.meta.env.VITE_API_BASE_URL,
  hostname: string | undefined =
    typeof window !== 'undefined' ? window.location.hostname : undefined
): string {
  const configured = rawUrl?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }

  if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1') {
    throw new Error(
      'Missing VITE_API_BASE_URL environment variable for non-localhost deployment'
    );
  }

  return DEFAULT_DEV_API_BASE_URL;
}

export const API_BASE_URL = resolveApiBaseUrl();

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];

  constructor(
    status: number,
    code: string,
    message: string,
    details?: ApiErrorDetail[]
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return fallback;
}

type UnauthorizedListener = () => void;
let unauthorizedListener: UnauthorizedListener | null = null;

export function setUnauthorizedListener(listener: UnauthorizedListener | null): void {
  unauthorizedListener = listener;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true } = options;
  const headers: Record<string, string> = {};

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (auth) {
    const session = readAuthSession();
    if (session?.token) {
      headers.Authorization = `Bearer ${session.token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the server. Check that the backend API is running.'
    );
  }

  let payload: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    payload = await response.json().catch(() => null);
  }

  if (!response.ok) {
    const errorData = (payload as ApiErrorPayload | null)?.error;
    const message = errorData?.message ?? `Request failed with status ${response.status}`;
    const code = errorData?.code ?? 'API_ERROR';
    const details = errorData?.details;

    if (response.status === 401 && auth && unauthorizedListener) {
      unauthorizedListener();
    }

    throw new ApiClientError(response.status, code, message, details);
  }

  return payload as T;
}
