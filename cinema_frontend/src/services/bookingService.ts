import api from './api';

const BOOKING_API = '/bookings';

export interface CreateBookingResponse {
  success: boolean;
  message: string;
  data?: {
    booking_id: string;
    showtime_id: string;
    seats: { seat_id: string; seat_type: string; price: number }[];
    total_amount: number;
    discount_amount?: number;
    final_amount?: number;
    status: string;
  };
}

export interface ConfirmBookingResponse {
  success: boolean;
  message: string;
  data?: {
    booking_id: string;
    status: string;
  };
}

export interface BookingTicket {
  id: string;
  seat_id: string;
  seat_row: string;
  seat_number: number;
  seat_type: string;
  price: number;
  qr_code_url?: string;
  is_used: boolean;
}

export interface BookingDetail {
  id: string;
  user_id: string;
  showtime_id: string;
  total_amount: number;
  discount_amount: number;
  final_amount: number;
  promotion_code?: string;
  promotion_title?: string;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'REFUNDED' | 'FAILED';
  payment_method?: string;
  transaction_reference?: string;
  created_at: string;
  updated_at: string;
  showtime: {
    id: string;
    start_time: string;
    end_time: string;
    price: number;
    movie: {
      id: string;
      title: string;
      poster_url: string;
      duration_minutes: number;
    };
    room: {
      id: string;
      name: string;
      cinema: {
        id: string;
        name: string;
        city: string;
      };
    };
  };
  tickets: BookingTicket[];
}

export interface GetBookingsResponse {
  success: boolean;
  data?: BookingDetail[];
}

export interface GetBookingResponse {
  success: boolean;
  data?: BookingDetail;
}

export async function createBooking(
  showtimeId: string,
  seatIds: string[],
  promotionCode?: string,
  paymentMethod?: string,
  autoConfirm: boolean = true
): Promise<CreateBookingResponse> {
  return api.post<CreateBookingResponse>(`${BOOKING_API}/`, {
    showtime_id: showtimeId,
    seat_ids: seatIds,
    promotion_code: promotionCode,
    payment_method: paymentMethod,
    auto_confirm: autoConfirm,
  });
}

export async function confirmBooking(
  bookingId: string,
  paymentMethod?: string,
  transactionReference?: string
): Promise<ConfirmBookingResponse> {
  return api.post<ConfirmBookingResponse>(`${BOOKING_API}/${bookingId}/confirm`, {
    payment_method: paymentMethod,
    transaction_reference: transactionReference,
  });
}

export async function cancelBooking(bookingId: string): Promise<{ success: boolean; message: string }> {
  return api.post<{ success: boolean; message: string }>(`${BOOKING_API}/${bookingId}/cancel`, {});
}

export async function getBooking(bookingId: string): Promise<GetBookingResponse> {
  return api.get<GetBookingResponse>(`${BOOKING_API}/${bookingId}`);
}

export async function getUserBookings(
  status?: 'PENDING' | 'CONFIRMED' | 'CANCELLED',
  limit: number = 20,
  offset: number = 0
): Promise<GetBookingsResponse> {
  let url = `${BOOKING_API}/?limit=${limit}&offset=${offset}`;
  if (status) {
    url += `&status=${status}`;
  }
  return api.get<GetBookingsResponse>(url);
}

export async function checkinBooking(
  bookingId: string,
  seatBookingId?: string
): Promise<{ success: boolean; message: string; data?: unknown }> {
  return api.post<{ success: boolean; message: string; data?: unknown }>(
    `${BOOKING_API}/${bookingId}/checkin`,
    { seat_booking_id: seatBookingId }
  );
}

export async function checkinSeatBooking(
  seatBookingIdOrQr: string
): Promise<{ success: boolean; message: string; data?: unknown }> {
  return api.post<{ success: boolean; message: string; data?: unknown }>(
    `${BOOKING_API}/seats/checkin`,
    { qr_data: seatBookingIdOrQr }
  );
}

export async function getTickets(
  page: number = 1,
  limit: number = 10,
  status?: string,
  movie?: string,
  search?: string,
  date?: string
): Promise<unknown> {
  const params = new URLSearchParams({
    page: page.toString(),
    limit: limit.toString(),
  });
  if (status && status !== 'all') params.append('status', status);
  if (movie && movie !== 'all') params.append('movie', movie);
  if (search) params.append('search', search);
  if (date && date !== 'all') params.append('date', date);

  return api.get(`${BOOKING_API}/tickets?${params.toString()}`);
}

export const bookingService = {
  createBooking,
  confirmBooking,
  cancelBooking,
  getBooking,
  getUserBookings,
  checkinBooking,
  checkinSeatBooking,
  getTickets,
};

export default bookingService;
