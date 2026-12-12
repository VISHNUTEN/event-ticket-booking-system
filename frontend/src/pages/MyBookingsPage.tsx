import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cancelBooking, getMyBookings } from '../api/bookings.api';
import { getErrorMessage } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { BookingItem } from '../types';
import { formatCurrency, formatDateTime, isEventInPast } from '../utils/formatters';

export function MyBookingsPage() {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pendingCancel, setPendingCancel] = useState<BookingItem | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getMyBookings();
      setBookings(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load your bookings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const handleConfirmCancel = async () => {
    if (!pendingCancel) return;
    setCancelling(true);
    setError(null);
    setStatusMessage(null);
    try {
      await cancelBooking(pendingCancel.id);
      setPendingCancel(null);
      setStatusMessage('Booking cancelled and seats returned to event availability.');
      await loadBookings();
    } catch (err) {
      setPendingCancel(null);
      setError(getErrorMessage(err, 'Failed to cancel booking.'));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Bookings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review your ticket reservations or cancel eligible upcoming bookings.
        </p>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          {statusMessage}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadBookings()}
            className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
          >
            Retry
          </button>
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          Loading your bookings...
        </div>
      )}

      {!loading && !error && bookings.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-base font-medium text-slate-800">No bookings yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Explore upcoming events and reserve your seats.
          </p>
          <Link
            to="/"
            className="mt-4 inline-flex rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Browse Events
          </Link>
        </div>
      )}

      {!loading && bookings.length > 0 && (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const eventStarted = booking.event ? isEventInPast(booking.event.dateTime) : true;
            const canCancel = booking.status === 'confirmed' && !eventStarted;

            return (
              <article
                key={booking.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                        booking.status === 'confirmed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {booking.status}
                    </span>
                    {booking.event && (
                      <span className="font-mono text-xs text-slate-500">
                        {booking.event.eventCode}
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-semibold text-slate-900">
                    {booking.event?.name ?? `Event #${booking.eventId}`}
                  </h2>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
                    {booking.event && <span>Venue: {booking.event.venue}</span>}
                    {booking.event && <span>Event Date: {formatDateTime(booking.event.dateTime)}</span>}
                    <span>Tickets: {booking.tickets}</span>
                    <span className="font-semibold text-slate-900">
                      Total: {formatCurrency(booking.totalPrice)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Booked on {formatDateTime(booking.bookedAt)}
                  </p>
                </div>

                {canCancel && (
                  <button
                    type="button"
                    onClick={() => setPendingCancel(booking)}
                    className="self-start rounded-lg border border-rose-300 px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 sm:self-center"
                  >
                    Cancel Booking
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingCancel)}
        title="Cancel this booking?"
        message={
          pendingCancel
            ? `This will cancel your reservation of ${pendingCancel.tickets} ticket(s) for ${pendingCancel.event?.name ?? 'this event'} and return the seats to availability.`
            : ''
        }
        confirmLabel="Yes, Cancel Booking"
        isBusy={cancelling}
        onConfirm={() => void handleConfirmCancel()}
        onCancel={() => setPendingCancel(null)}
      />
    </section>
  );
}
