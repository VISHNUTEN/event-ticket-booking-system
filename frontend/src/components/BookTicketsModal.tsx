import { useState, type FormEvent } from 'react';
import { bookTickets } from '../api/bookings.api';
import { getErrorMessage } from '../api/client';
import type { BookingItem, EventItem } from '../types';
import { formatCurrency, formatDateTime } from '../utils/formatters';

interface BookTicketsModalProps {
  event: EventItem | null;
  onClose: () => void;
  onBooked: (booking: BookingItem) => void;
}

export function BookTicketsModal({ event, onClose, onBooked }: BookTicketsModalProps) {
  const [quantityInput, setQuantityInput] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(null);

  if (!event) return null;

  const parsedQty = Number(quantityInput);
  const isWholePositive = Number.isInteger(parsedQty) && parsedQty >= 1;
  const exceedsSeats = isWholePositive && parsedQty > event.seatsAvailable;
  const validQuantity = isWholePositive && !exceedsSeats;
  const totalPrice = validQuantity ? event.ticketPrice * parsedQty : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isWholePositive) {
      setError('Please enter a whole number of at least 1 ticket.');
      return;
    }
    if (exceedsSeats) {
      setError(`Only ${event.seatsAvailable} seats are available.`);
      return;
    }

    setSubmitting(true);
    try {
      const booking = await bookTickets(event.id, parsedQty);
      setConfirmedBooking(booking);
      onBooked(booking);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to complete booking. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-modal-title"
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="font-mono text-xs font-medium text-indigo-600">{event.eventCode}</span>
            <h2 id="book-modal-title" className="mt-1 text-xl font-semibold text-slate-900">
              {event.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          >
            ✕
          </button>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Venue</dt>
            <dd className="font-medium text-slate-900">{event.venue}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Category</dt>
            <dd className="font-medium capitalize text-slate-900">{event.category}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Date &amp; Time</dt>
            <dd className="font-medium text-slate-900">{formatDateTime(event.dateTime)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Seats Available</dt>
            <dd className="font-medium text-emerald-700">{event.seatsAvailable}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Price Per Ticket</dt>
            <dd className="font-semibold text-slate-900">
              {event.ticketPrice === 0 ? 'Free' : formatCurrency(event.ticketPrice)}
            </dd>
          </div>
        </dl>

        {confirmedBooking ? (
          <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="font-semibold">Booking Confirmed!</p>
            <p className="mt-1">
              Reserved {confirmedBooking.tickets} ticket(s) for{' '}
              <span className="font-semibold">{formatCurrency(confirmedBooking.totalPrice)}</span>.
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="booking-ticket-qty" className="block text-sm font-medium text-slate-700">
                Number of Tickets
              </label>
              <input
                id="booking-ticket-qty"
                type="number"
                min={1}
                max={Math.max(1, event.seatsAvailable)}
                step={1}
                value={quantityInput}
                onChange={(e) => {
                  setQuantityInput(e.target.value);
                  setError(null);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3">
              <span className="text-sm font-medium text-slate-600">Calculated Total Price</span>
              <span data-testid="calculated-total" className="text-lg font-bold text-slate-900">
                {formatCurrency(totalPrice)}
              </span>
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
                disabled={submitting || !validQuantity}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Booking...' : 'Confirm Booking'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
