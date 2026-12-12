import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import * as eventsApi from '../api/events.api';
import * as bookingsApi from '../api/bookings.api';
import { ApiClientError } from '../api/client';
import type { EventItem } from '../types';

vi.mock('../api/events.api');
vi.mock('../api/bookings.api');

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

const futureIso = new Date(Date.now() + 7 * 86_400_000).toISOString();
const pastIso = new Date(Date.now() - 60_000).toISOString();

const sampleEvents: EventItem[] = [
  {
    id: 1,
    eventCode: 'CONC-01',
    name: 'Indie Music Night',
    venue: 'Palace Grounds',
    category: 'concert',
    dateTime: futureIso,
    ticketPrice: 1200,
    seatsAvailable: 10
  },
  {
    id: 2,
    eventCode: 'SOLD-02',
    name: 'Sold Out Show',
    venue: 'City Hall',
    category: 'theatre',
    dateTime: futureIso,
    ticketPrice: 800,
    seatsAvailable: 0
  },
  {
    id: 3,
    eventCode: 'PAST-03',
    name: 'Started Event',
    venue: 'Arena',
    category: 'sports',
    dateTime: pastIso,
    ticketPrice: 500,
    seatsAvailable: 25
  }
];

describe('Frontend Event Discovery, Search & Booking Flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seedLoggedInCustomer();
  });

  it('shows loading state, renders upcoming events, and disables Book for sold-out or started events', async () => {
    let resolveEvents!: (val: EventItem[]) => void;
    vi.mocked(eventsApi.getUpcomingEvents).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveEvents = resolve;
        })
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByText(/loading events/i)).toBeInTheDocument();
    resolveEvents(sampleEvents);

    await waitFor(() => {
      expect(screen.getByText('Indie Music Night')).toBeInTheDocument();
    });

    const bookButtons = screen.getAllByRole('button', { name: /book|sold out|started/i });
    expect(bookButtons[0]).toBeEnabled();
    expect(bookButtons[1]).toBeDisabled();
    expect(bookButtons[2]).toBeDisabled();
  });

  it('renders empty and error states cleanly', async () => {
    vi.mocked(eventsApi.getUpcomingEvents).mockRejectedValueOnce(
      new ApiClientError(500, 'INTERNAL_SERVER_ERROR', 'Failed to load events')
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Failed to load events');
    });

    vi.mocked(eventsApi.getUpcomingEvents).mockResolvedValueOnce([]);
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    await waitFor(() => {
      expect(screen.getByText(/no upcoming events found/i)).toBeInTheDocument();
    });
  });

  it('searches and filters events by name, venue, category, date range, and price range', async () => {
    vi.mocked(eventsApi.getUpcomingEvents).mockResolvedValue(sampleEvents);
    vi.mocked(eventsApi.searchEvents).mockResolvedValue([sampleEvents[0]]);

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Indie Music Night')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/event name/i), { target: { value: 'Indie' } });
    fireEvent.change(screen.getByLabelText(/venue/i), { target: { value: 'Palace' } });
    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: 'concert' } });
    fireEvent.change(screen.getByLabelText(/min price/i), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText(/max price/i), { target: { value: '2000' } });
    fireEvent.click(screen.getByRole('button', { name: /search events/i }));

    await waitFor(() => {
      expect(eventsApi.searchEvents).toHaveBeenCalledWith({
        name: 'Indie',
        venue: 'Palace',
        category: 'concert',
        startDate: '',
        endDate: '',
        minPrice: '500',
        maxPrice: '2000'
      });
    });
  });

  it('opens booking modal, calculates total price, handles booking success & seat refresh, and shows booking errors', async () => {
    vi.mocked(eventsApi.getUpcomingEvents).mockResolvedValue([sampleEvents[0]]);
    vi.mocked(bookingsApi.bookTickets)
      .mockRejectedValueOnce(new ApiClientError(400, 'BAD_REQUEST', 'Not enough seats available'))
      .mockResolvedValueOnce({
        id: 55,
        userId: 1,
        eventId: 1,
        tickets: 3,
        totalPrice: 3600,
        status: 'confirmed',
        bookedAt: new Date().toISOString(),
        event: {
          id: 1,
          eventCode: 'CONC-01',
          name: 'Indie Music Night',
          venue: 'Palace Grounds',
          dateTime: futureIso,
          seatsAvailable: 7
        }
      });

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Indie Music Night')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^book$/i }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('CONC-01')).toBeInTheDocument();
    expect(within(dialog).getByText('Palace Grounds')).toBeInTheDocument();

    const qtyInput = within(dialog).getByLabelText(/number of tickets/i);
    fireEvent.change(qtyInput, { target: { value: '0' } });
    expect(within(dialog).getByRole('button', { name: /confirm booking/i })).toBeDisabled();

    fireEvent.change(qtyInput, { target: { value: '3' } });

    expect(within(dialog).getByTestId('calculated-total')).toHaveTextContent('3,600');

    // First submit -> API error
    fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Not enough seats available');
    });

    // Second submit -> success and available seats refreshed from 10 -> 7
    fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }));
    await waitFor(() => {
      expect(screen.getByText(/booking confirmed/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/7 seats left/i)).toBeInTheDocument();
  });
});
