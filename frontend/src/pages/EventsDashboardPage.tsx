import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '../api/client';
import { getUpcomingEvents, searchEvents } from '../api/events.api';
import { BookTicketsModal } from '../components/BookTicketsModal';
import { EventCard } from '../components/EventCard';
import { EventSearchBar } from '../components/EventSearchBar';
import type { BookingItem, EventItem, EventSearchFilters } from '../types';

const EMPTY_FILTERS: EventSearchFilters = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: ''
};

export function EventsDashboardPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [filters, setFilters] = useState<EventSearchFilters>(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);

  const loadUpcoming = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getUpcomingEvents();
      setEvents(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load upcoming events.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUpcoming();
  }, [loadUpcoming]);

  const handleSearch = async () => {
    setFilterError(null);
    if (
      filters.minPrice.trim() &&
      filters.maxPrice.trim() &&
      Number(filters.minPrice) > Number(filters.maxPrice)
    ) {
      setFilterError('Minimum price cannot exceed maximum price.');
      return;
    }
    if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
      setFilterError('Start date cannot be after end date.');
      return;
    }

    setSearching(true);
    setError(null);
    try {
      const data = await searchEvents(filters);
      setEvents(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to search events.'));
    } finally {
      setSearching(false);
    }
  };

  const handleReset = () => {
    setFilters(EMPTY_FILTERS);
    setFilterError(null);
    void loadUpcoming();
  };

  const handleBooked = (booking: BookingItem) => {
    const updatedSeats = booking.event?.seatsAvailable;
    setEvents((prev) =>
      prev.map((evt) =>
        evt.id === booking.eventId
          ? {
              ...evt,
              seatsAvailable:
                updatedSeats !== undefined ? updatedSeats : Math.max(0, evt.seatsAvailable - booking.tickets)
            }
          : evt
      )
    );
    setSelectedEvent((prev) =>
      prev && prev.id === booking.eventId
        ? {
            ...prev,
            seatsAvailable:
              updatedSeats !== undefined ? updatedSeats : Math.max(0, prev.seatsAvailable - booking.tickets)
          }
        : prev
    );
  };

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Upcoming Events</h1>
        <p className="mt-1 text-sm text-slate-600">
          Browse upcoming concerts, conferences, sports, and theatre shows.
        </p>
      </div>

      <EventSearchBar
        filters={filters}
        isSearching={searching}
        validationError={filterError}
        onChange={setFilters}
        onSearch={() => void handleSearch()}
        onReset={handleReset}
      />

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          Loading events...
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 sm:flex-row sm:items-center"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadUpcoming()}
            className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
          >
            Try Again
          </button>
        </div>
      )}

      {!loading && !error && events.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-base font-medium text-slate-800">No upcoming events found</p>
          <p className="mt-1 text-sm text-slate-500">
            Try clearing your search filters or check back later for new listings.
          </p>
        </div>
      )}

      {!loading && !error && events.length > 0 && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <EventCard key={event.id} event={event} onSelectBook={setSelectedEvent} />
          ))}
        </div>
      )}

      <BookTicketsModal
        key={selectedEvent?.id ?? 'closed'}
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onBooked={handleBooked}
      />
    </section>
  );
}
