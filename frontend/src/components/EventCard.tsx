import type { EventItem } from '../types';
import { formatCurrency, formatDateTime, isEventInPast } from '../utils/formatters';

interface EventCardProps {
  event: EventItem;
  onSelectBook: (event: EventItem) => void;
}

export function EventCard({ event, onSelectBook }: EventCardProps) {
  const soldOut = event.seatsAvailable <= 0;
  const started = isEventInPast(event.dateTime);
  const disabled = soldOut || started;

  let buttonText = 'Book';
  if (started) buttonText = 'Started';
  else if (soldOut) buttonText = 'Sold Out';

  return (
    <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-indigo-700">
            {event.category}
          </span>
          <span className="font-mono text-xs text-slate-500">{event.eventCode}</span>
        </div>

        <h2 className="mt-3 text-lg font-semibold text-slate-900">{event.name}</h2>

        <dl className="mt-3 space-y-1.5 text-sm text-slate-600">
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Venue</dt>
            <dd className="text-right font-medium text-slate-800">{event.venue}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Date &amp; Time</dt>
            <dd className="text-right font-medium text-slate-800">{formatDateTime(event.dateTime)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Ticket Price</dt>
            <dd className="text-right font-semibold text-slate-900">
              {event.ticketPrice === 0 ? 'Free' : formatCurrency(event.ticketPrice)}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
            soldOut
              ? 'bg-rose-50 text-rose-700'
              : 'bg-emerald-50 text-emerald-700'
          }`}
        >
          {soldOut ? 'Sold out' : `${event.seatsAvailable} seats left`}
        </span>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onSelectBook(event)}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
        >
          {buttonText}
        </button>
      </div>
    </article>
  );
}
