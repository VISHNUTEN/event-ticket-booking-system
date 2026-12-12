import { useEffect, useState, type FormEvent } from 'react';
import { getErrorMessage } from '../api/client';
import type { EventFormPayload, EventItem } from '../types';
import { toDateTimeLocalInputValue } from '../utils/formatters';

interface AdminEventFormModalProps {
  open: boolean;
  editingEvent: EventItem | null;
  onClose: () => void;
  onSubmit: (payload: EventFormPayload) => Promise<void>;
}

const DEFAULT_CATEGORY = 'concert';

export function AdminEventFormModal({
  open,
  editingEvent,
  onClose,
  onSubmit
}: AdminEventFormModalProps) {
  const [eventCode, setEventCode] = useState('');
  const [name, setName] = useState('');
  const [venue, setVenue] = useState('');
  const [category, setCategory] = useState(DEFAULT_CATEGORY);
  const [dateTimeLocal, setDateTimeLocal] = useState('');
  const [ticketPrice, setTicketPrice] = useState('0');
  const [seatsAvailable, setSeatsAvailable] = useState('50');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingEvent) {
      setEventCode(editingEvent.eventCode);
      setName(editingEvent.name);
      setVenue(editingEvent.venue);
      setCategory(editingEvent.category);
      setDateTimeLocal(toDateTimeLocalInputValue(editingEvent.dateTime));
      setTicketPrice(String(editingEvent.ticketPrice));
      setSeatsAvailable(String(editingEvent.seatsAvailable));
    } else {
      setEventCode('');
      setName('');
      setVenue('');
      setCategory(DEFAULT_CATEGORY);
      setDateTimeLocal('');
      setTicketPrice('0');
      setSeatsAvailable('50');
    }
  }, [open, editingEvent]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!eventCode.trim() || !name.trim() || !venue.trim() || !category.trim() || !dateTimeLocal) {
      setError('Please fill in all required event fields.');
      return;
    }

    const parsedDate = new Date(dateTimeLocal);
    if (Number.isNaN(parsedDate.getTime())) {
      setError('Please enter a valid event date and time.');
      return;
    }

    const parsedPrice = Number(ticketPrice);
    const parsedSeats = Number(seatsAvailable);

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Ticket price must be 0 or greater.');
      return;
    }
    if (!Number.isInteger(parsedSeats) || parsedSeats < 0) {
      setError('Available seats must be a whole number of 0 or more.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        eventCode: eventCode.trim().toUpperCase(),
        name: name.trim(),
        venue: venue.trim(),
        category: category.trim(),
        dateTime: parsedDate.toISOString(),
        ticketPrice: parsedPrice,
        seatsAvailable: parsedSeats
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save event. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-event-modal-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="admin-event-modal-title" className="text-lg font-semibold text-slate-900">
            {editingEvent ? 'Edit Event' : 'Create Event'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close event form"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-event-code" className="block text-sm font-medium text-slate-700">
                Event Code
              </label>
              <input
                id="admin-event-code"
                type="text"
                value={eventCode}
                onChange={(e) => setEventCode(e.target.value)}
                placeholder="CONC-2026-01"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="admin-event-category" className="block text-sm font-medium text-slate-700">
                Category
              </label>
              <select
                id="admin-event-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="concert">Concert</option>
                <option value="conference">Conference</option>
                <option value="sports">Sports</option>
                <option value="theatre">Theatre</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="admin-event-name" className="block text-sm font-medium text-slate-700">
              Event Name
            </label>
            <input
              id="admin-event-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="admin-event-venue" className="block text-sm font-medium text-slate-700">
              Venue
            </label>
            <input
              id="admin-event-venue"
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="admin-event-datetime" className="block text-sm font-medium text-slate-700">
              Date &amp; Time
            </label>
            <input
              id="admin-event-datetime"
              type="datetime-local"
              value={dateTimeLocal}
              onChange={(e) => setDateTimeLocal(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="admin-event-price" className="block text-sm font-medium text-slate-700">
                Ticket Price
              </label>
              <input
                id="admin-event-price"
                type="number"
                min="0"
                step="0.01"
                value={ticketPrice}
                onChange={(e) => setTicketPrice(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="admin-event-seats" className="block text-sm font-medium text-slate-700">
                Available Seats
              </label>
              <input
                id="admin-event-seats"
                type="number"
                min="0"
                step="1"
                value={seatsAvailable}
                onChange={(e) => setSeatsAvailable(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
