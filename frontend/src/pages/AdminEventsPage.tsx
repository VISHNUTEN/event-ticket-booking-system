import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '../api/client';
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  getUpcomingEvents,
  updateEvent
} from '../api/events.api';
import { AddSeatsModal } from '../components/AddSeatsModal';
import { AdminEventFormModal } from '../components/AdminEventFormModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { EventFormPayload, EventItem } from '../types';
import { formatCurrency, formatDateTime } from '../utils/formatters';

function sortByDateAsc(list: EventItem[]): EventItem[] {
  return [...list].sort(
    (a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime()
  );
}

export function AdminEventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [addSeatsTarget, setAddSeatsTarget] = useState<EventItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getUpcomingEvents();
      setEvents(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load events.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const handleSaveEvent = async (payload: EventFormPayload) => {
    setNotice(null);
    if (editingEvent) {
      const updated = await updateEvent(editingEvent.id, payload);
      setEvents((prev) => sortByDateAsc(prev.map((e) => (e.id === updated.id ? updated : e))));
      setNotice(`Updated event "${updated.name}".`);
    } else {
      const created = await createEvent(payload);
      setEvents((prev) => sortByDateAsc([...prev, created]));
      setNotice(`Created event "${created.name}".`);
    }
    setFormOpen(false);
    setEditingEvent(null);
  };

  const handleAddSeats = async (eventId: number, seats: number) => {
    setNotice(null);
    const updated = await addEventSeats(eventId, seats);
    setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
    setAddSeatsTarget(null);
    setNotice(`Added ${seats} seats to "${updated.name}".`);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setNotice(null);
    try {
      await deleteEvent(deleteTarget.id);
      setEvents((prev) => prev.filter((e) => e.id !== deleteTarget.id));
      setNotice(`Deleted event "${deleteTarget.name}".`);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to delete event.'));
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Admin Event Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create, edit, delete upcoming events and add available seats.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingEvent(null);
            setFormOpen(true);
          }}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          + Create Event
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          Loading events...
        </div>
      )}

      {!loading && events.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
          No upcoming events yet. Click &ldquo;+ Create Event&rdquo; to publish one.
        </div>
      )}

      {!loading && events.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Seats</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {events.map((event) => (
                  <tr key={event.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">
                      {event.eventCode}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{event.name}</p>
                      <p className="text-xs text-slate-500">
                        {event.venue} · <span className="capitalize">{event.category}</span>
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDateTime(event.dateTime)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      {event.ticketPrice === 0 ? 'Free' : formatCurrency(event.ticketPrice)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {event.seatsAvailable} seats
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => setAddSeatsTarget(event)}
                          className="rounded-md border border-indigo-200 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                        >
                          Add Seats
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEvent(event);
                            setFormOpen(true);
                          }}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(event)}
                          className="rounded-md border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AdminEventFormModal
        open={formOpen}
        editingEvent={editingEvent}
        onClose={() => {
          setFormOpen(false);
          setEditingEvent(null);
        }}
        onSubmit={handleSaveEvent}
      />

      <AddSeatsModal
        key={addSeatsTarget?.id ?? 'closed'}
        event={addSeatsTarget}
        onClose={() => setAddSeatsTarget(null)}
        onConfirm={handleAddSeats}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this event?"
        message={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.name}" (${deleteTarget.eventCode})?`
            : ''
        }
        confirmLabel="Yes, Delete"
        isBusy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
