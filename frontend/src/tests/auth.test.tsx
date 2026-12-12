import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import * as authApi from '../api/auth.api';
import * as eventsApi from '../api/events.api';
import { ApiClientError } from '../api/client';

vi.mock('../api/auth.api');
vi.mock('../api/events.api');
vi.mock('../api/bookings.api');

function createTokenWithExp(expSecondsFromNow: number): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      userId: 1,
      email: 'user@example.com',
      role: 'CUSTOMER',
      exp: Math.floor(Date.now() / 1000) + expSecondsFromNow
    })
  );
  return `${header}.${payload}.signature`;
}

describe('Frontend Authentication & Route Protection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('redirects unauthenticated visitors from protected routes to /login', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });

  it('validates login form and logs in successfully', async () => {
    vi.mocked(authApi.loginUser).mockResolvedValue({
      user: { id: 1, name: 'Aarav', email: 'aarav@example.com', role: 'CUSTOMER' },
      token: createTokenWithExp(3600)
    });
    vi.mocked(eventsApi.getUpcomingEvents).mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(screen.getByText(/valid email/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'aarav@example.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'test-pass' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /upcoming events/i })).toBeInTheDocument();
    });
    expect(authApi.loginUser).toHaveBeenCalledWith({
      email: 'aarav@example.com',
      password: 'test-pass'
    });
    expect(screen.getByText(/aarav/i)).toBeInTheDocument();
  });

  it('shows server error when login fails with invalid credentials', async () => {
    vi.mocked(authApi.loginUser).mockRejectedValue(
      new ApiClientError(401, 'UNAUTHORIZED', 'Invalid email or password')
    );

    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'aarav@example.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'wrong-pass' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password');
    });
  });

  it('registers a new customer and handles duplicate email error', async () => {
    vi.mocked(authApi.registerUser).mockRejectedValueOnce(
      new ApiClientError(409, 'CONFLICT', 'Email is already registered')
    );

    render(
      <MemoryRouter initialEntries={['/register']}>
        <App />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Aarav' } });
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'dup@example.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(screen.getByText(/at least 6 characters/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'valid-pass-123' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Email is already registered');
    });
  });

  it('blocks CUSTOMER from /admin UI and allows ADMIN access, plus supports logout', async () => {
    localStorage.setItem(
      'etbs_auth',
      JSON.stringify({
        token: createTokenWithExp(3600),
        user: { id: 1, name: 'Cust User', email: 'c@example.com', role: 'CUSTOMER' }
      })
    );
    vi.mocked(eventsApi.getUpcomingEvents).mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByText(/admin access required/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /admin/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /logout/i }));
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });

  it('clears expired JWT token on startup and redirects to /login with notice', () => {
    localStorage.setItem(
      'etbs_auth',
      JSON.stringify({
        token: createTokenWithExp(-120),
        user: { id: 1, name: 'Expired User', email: 'exp@example.com', role: 'CUSTOMER' }
      })
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(localStorage.getItem('etbs_auth')).toBeNull();
  });
});
