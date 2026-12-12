import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import * as eventsApi from '../api/events.api';
import { ApiClientError } from '../api/client';
import type { EventItem } from '../types';

vi.mock('../api/events.api');
vi.mock('../api/bookings.api');

function seedLoggedInAdmin() {
  const payload = btoa(
    JSON.stringify({
      userId: 99,
      email: 'admin@example.com',
      role: 'ADMIN',
      exp: Math.floor(Date.now() / 1000) + 3600
    })
  );
  localStorage.setItem(
    'etbs_auth',
    JSON.stringify({
      token: `h.${payload}.s`,
      user: { id: 99, name: 'Admin User', email: 'admin@example.com', role: 'ADMIN' }
    })
  );
}

describe('Frontend Admin Event Management', () => {
  const futureIso = new Date(Date.now() + 10 * 86_400_000).toISOString();
  const baseEvent: EventItem = {
    id: 1,
    eventCode: 'CONF-01',
    name: 'Craft Conf',
    venue: 'Tech Hub',
    category: 'conference',
    dateTime: futureIso,
    ticketPrice: 1500,
    seatsAvailable: 100
  };

  beforeEach(() => {
    vi.clearAllMocks();
    seedLoggedInAdmin();
  });

  it('supports creating an event, adding seats, editing, and deleting with confirmation', async () => {
    vi.mocked(eventsApi.getUpcomingEvents).mockResolvedValue([baseEvent]);
    vi.mocked(eventsApi.createEvent).mockResolvedValue({
      ...baseEvent,
      id: 2,
      eventCode: 'NEW-02',
      name: 'New Concert'
    });
    vi.mocked(eventsApi.addEventSeats).mockResolvedValue({
      ...baseEvent,
      seatsAvailable: 150
    });
    vi.mocked(eventsApi.updateEvent).mockResolvedValue({
      ...baseEvent,
      name: 'Craft Conf Updated'
    });
    vi.mocked(eventsApi.deleteEvent).mockRejectedValueOnce(
      new ApiClientError(409, 'CONFLICT', 'Cannot delete an event that has existing bookings')
    );

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Craft Conf')).toBeInTheDocument();
    });

    // Create Event
    fireEvent.click(screen.getByRole('button', { name: /\+ create event/i }));
    fireEvent.change(screen.getByLabelText(/event code/i), { target: { value: 'NEW-02' } });
    fireEvent.change(screen.getByLabelText(/event name/i), { target: { value: 'New Concert' } });
    fireEvent.change(screen.getByLabelText(/^venue/i), { target: { value: 'City Arena' } });
    fireEvent.change(screen.getByLabelText(/date & time/i), { target: { value: '2026-12-28T19:00' } });
    fireEvent.change(screen.getByLabelText(/ticket price/i), { target: { value: '900' } });
    fireEvent.change(screen.getByLabelText(/available seats/i), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: /save event/i }));

    await waitFor(() => {
      expect(eventsApi.createEvent).toHaveBeenCalledTimes(1);
      expect(screen.getByText('New Concert')).toBeInTheDocument();
    });

    // Add Seats
    fireEvent.click(screen.getAllByRole('button', { name: /add seats/i })[0]);
    fireEvent.change(screen.getByLabelText(/seats to add/i), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: /confirm add seats/i }));

    await waitFor(() => {
      expect(eventsApi.addEventSeats).toHaveBeenCalledWith(1, 50);
      expect(screen.getByText(/150 seats/i)).toBeInTheDocument();
    });

    // Edit Event
    fireEvent.click(screen.getAllByRole('button', { name: /^edit$/i })[0]);
    fireEvent.change(screen.getByLabelText(/event name/i), { target: { value: 'Craft Conf Updated' } });
    fireEvent.click(screen.getByRole('button', { name: /save event/i }));

    await waitFor(() => {
      expect(eventsApi.updateEvent).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Craft Conf Updated')).toBeInTheDocument();
    });

    // Delete Event (with confirmation & conflict feedback)
    fireEvent.click(screen.getAllByRole('button', { name: /^delete$/i })[0]);
    expect(screen.getByRole('dialog')).toHaveTextContent(/delete this event/i);
    fireEvent.click(screen.getByRole('button', { name: /yes, delete/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Cannot delete an event that has existing bookings'
      );
    });
  });
});
