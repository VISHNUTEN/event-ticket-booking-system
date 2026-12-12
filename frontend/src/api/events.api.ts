import type { EventFormPayload, EventItem, EventSearchFilters } from '../types';
import { apiRequest } from './client';

export async function getUpcomingEvents(): Promise<EventItem[]> {
  const res = await apiRequest<{ events: EventItem[] }>('/events');
  return res.events;
}

export async function searchEvents(filters: EventSearchFilters): Promise<EventItem[]> {
  const params = new URLSearchParams();
  if (filters.name.trim()) params.set('name', filters.name.trim());
  if (filters.venue.trim()) params.set('venue', filters.venue.trim());
  if (filters.category.trim()) params.set('category', filters.category.trim());
  if (filters.startDate.trim()) params.set('startDate', filters.startDate.trim());
  if (filters.endDate.trim()) params.set('endDate', filters.endDate.trim());
  if (filters.minPrice.trim()) params.set('minPrice', filters.minPrice.trim());
  if (filters.maxPrice.trim()) params.set('maxPrice', filters.maxPrice.trim());

  const query = params.toString();
  const res = await apiRequest<{ events: EventItem[] }>(
    query ? `/events/search?${query}` : '/events/search'
  );
  return res.events;
}

export async function createEvent(payload: EventFormPayload): Promise<EventItem> {
  const res = await apiRequest<{ event: EventItem }>('/events', {
    method: 'POST',
    body: payload
  });
  return res.event;
}

export async function updateEvent(
  eventId: number,
  payload: Partial<EventFormPayload>
): Promise<EventItem> {
  const res = await apiRequest<{ event: EventItem }>(`/events/${eventId}`, {
    method: 'PUT',
    body: payload
  });
  return res.event;
}

export async function deleteEvent(eventId: number): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(`/events/${eventId}`, {
    method: 'DELETE'
  });
}

export async function addEventSeats(eventId: number, seats: number): Promise<EventItem> {
  const res = await apiRequest<{ event: EventItem }>(`/events/${eventId}/add-seats`, {
    method: 'POST',
    body: { seats }
  });
  return res.event;
}
