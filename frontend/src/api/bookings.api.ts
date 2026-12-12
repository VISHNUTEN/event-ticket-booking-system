import type { BookingItem } from '../types';
import { apiRequest } from './client';

export async function bookTickets(eventId: number, tickets: number): Promise<BookingItem> {
  const res = await apiRequest<{ booking: BookingItem }>(`/events/${eventId}/book`, {
    method: 'POST',
    body: { tickets }
  });
  return res.booking;
}

export async function getMyBookings(): Promise<BookingItem[]> {
  const res = await apiRequest<{ bookings: BookingItem[] }>('/bookings/me');
  return res.bookings;
}

export async function cancelBooking(bookingId: number): Promise<BookingItem> {
  const res = await apiRequest<{ booking: BookingItem }>(`/bookings/${bookingId}/cancel`, {
    method: 'POST'
  });
  return res.booking;
}
