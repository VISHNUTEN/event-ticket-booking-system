import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import * as bookingsApi from '../api/bookings.api';
import type { BookingItem } from '../types';

vi.mock('../api/bookings.api');
vi.mock('../api/events.api');

function seedLoggedInCustomer() {
  const payload = btoa(
    JSON.stringify({
      userId: 1,
      email: 'cust@example.com',
      role: 'CUSTOMER',
      exp: Math.floor(Date.now() / 1000) + 3600
    })
  );
  localStorage.setItem(
    'etbs_auth',
    JSON.stringify({
      token: `h.${payload}.s`,
      user: { id: 1, name: 'Cust User', email: 'cust@example.com', role: 'CUSTOMER' }
    })
  );
}

describe('Frontend My Bookings & Cancellation Flow', () => {
  const futureIso = new Date(Date.now() + 7 * 86_400_000).toISOString();
  const pastIso = new Date(Date.now() - 86_400_000).toISOString();

  beforeEach(() => {
    vi.clearAllMocks();
    seedLoggedInCustomer();
  });

  it('renders bookings, hides cancel for cancelled/started events, and confirms cancellation', async () => {
    const initialBookings: BookingItem[] = [
      {
        id: 10,
        userId: 1,
        eventId: 1,
        tickets: 2,
        totalPrice: 2400,
        status: 'confirmed',
        bookedAt: new Date().toISOString(),
        cancelledAt: null,
        event: {
          id: 1,
          eventCode: 'CONC-01',
          name: 'Upcoming Concert',
          venue: 'Main Hall',
          category: 'concert',
          dateTime: futureIso,
          ticketPrice: 1200
        }
      },
      {
        id: 11,
        userId: 1,
        eventId: 2,
        tickets: 1,
        totalPrice: 500,
        status: 'cancelled',
        bookedAt: new Date().toISOString(),
        cancelledAt: new Date().toISOString(),
        event: {
          id: 2,
          eventCode: 'THTR-02',
          name: 'Already Cancelled Show',
          venue: 'Studio',
          category: 'theatre',
          dateTime: futureIso,
          ticketPrice: 500
        }
      },
      {
        id: 12,
        userId: 1,
        eventId: 3,
        tickets: 1,
        totalPrice: 700,
        status: 'confirmed',
        bookedAt: new Date().toISOString(),
        cancelledAt: null,
        event: {
          id: 3,
          eventCode: 'SPRT-03',
          name: 'Past Match',
          venue: 'Stadium',
          category: 'sports',
          dateTime: pastIso,
          ticketPrice: 700
        }
      }
    ];

    vi.mocked(bookingsApi.getMyBookings).mockResolvedValueOnce(initialBookings);
    vi.mocked(bookingsApi.cancelBooking).mockResolvedValueOnce({
      ...initialBookings[0],
      status: 'cancelled',
      cancelledAt: new Date().toISOString()
    });
    vi.mocked(bookingsApi.getMyBookings).mockResolvedValueOnce([
      { ...initialBookings[0], status: 'cancelled', cancelledAt: new Date().toISOString() },
      initialBookings[1],
      initialBookings[2]
    ]);

    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Upcoming Concert')).toBeInTheDocument();
    });

    // Only the first confirmed upcoming booking can be cancelled
    const cancelButtons = screen.getAllByRole('button', { name: /cancel booking/i });
    expect(cancelButtons).toHaveLength(1);

    fireEvent.click(cancelButtons[0]);
    expect(screen.getByRole('dialog')).toHaveTextContent(/cancel this booking/i);

    fireEvent.click(screen.getByRole('button', { name: /yes, cancel booking/i }));

    await waitFor(() => {
      expect(bookingsApi.cancelBooking).toHaveBeenCalledWith(10);
      expect(screen.getByText(/booking cancelled/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument();
  });

  it('shows empty state when user has no bookings', async () => {
    vi.mocked(bookingsApi.getMyBookings).mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/no bookings yet/i)).toBeInTheDocument();
    });
  });
});
