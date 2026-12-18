import api from './api';
import type { SeatWithStatus } from '../types/cinema';

export interface ShowtimeMovie {
  id: string;
  title: string;
  poster_url?: string;
  duration_minutes: number;
}

export interface ShowtimeCinema {
  id: string;
  name: string;
  city: string;
}

export interface ShowtimeRoom {
  id: string;
  name: string;
  cinema?: ShowtimeCinema;
}

export interface Showtime {
  id: string;
  movie_id: string;
  room_id: string;
  start_time: string;
  end_time: string;
  price: number;
  movie?: ShowtimeMovie;
  room?: ShowtimeRoom;
}

export interface ShowtimeCreate {
  movie_id: string;
  room_id: string;
  start_time: string;
  price: number;
}

export interface ShowtimeUpdate {
  movie_id?: string;
  room_id?: string;
  start_time?: string;
  price?: number;
}

export interface AutoGenerateShowtimeRequest {
  movie_ids?: string[];
  cinema_ids?: string[];
  start_date?: string;
  days: number;
  time_slots: string[];
  base_price: number;
}

export interface AutoGenerateShowtimeResponse {
  created_count: number;
  skipped_conflicts: number;
  message: string;
}

const SHOWTIME_API = '/showtimes';

export const showtimeService = {
  listShowtimes: async (filters?: {
    cinema_id?: string;
    movie_id?: string;
    date?: string;
    upcoming_only?: boolean;
    limit?: number;
  }): Promise<Showtime[]> => {
    const params = new URLSearchParams();
    if (filters?.cinema_id) params.append('cinema_id', filters.cinema_id);
    if (filters?.movie_id) params.append('movie_id', filters.movie_id);
    if (filters?.date) params.append('date', filters.date);
    if (filters?.upcoming_only) params.append('upcoming_only', 'true');
    if (filters?.limit) params.append('limit', filters.limit.toString());
    const qs = params.toString();
    return api.get<Showtime[]>(`${SHOWTIME_API}/${qs ? `?${qs}` : ''}`);
  },

  autoGenerateShowtimes: async (
    payload: AutoGenerateShowtimeRequest
  ): Promise<AutoGenerateShowtimeResponse> => {
    return api.post<AutoGenerateShowtimeResponse>(`${SHOWTIME_API}/auto-generate`, payload);
  },

  createShowtime: async (data: ShowtimeCreate): Promise<Showtime> => {
    return api.post<Showtime>(`${SHOWTIME_API}/`, data);
  },

  getShowtimesByMovie: async (movieId: string): Promise<Showtime[]> => {
    return api.get<Showtime[]>(`${SHOWTIME_API}/movie/${movieId}`);
  },

  getUpcomingShowtimesByMovie: async (movieId: string): Promise<Showtime[]> => {
    return api.get<Showtime[]>(`${SHOWTIME_API}/movie/${movieId}/upcoming`);
  },

  getShowtimesByCinema: async (cinemaId: string): Promise<Showtime[]> => {
    return api.get<Showtime[]>(`${SHOWTIME_API}/cinema/${cinemaId}`);
  },

  getUpcomingShowtimesByCinema: async (cinemaId: string): Promise<Showtime[]> => {
    return api.get<Showtime[]>(`${SHOWTIME_API}/cinema/${cinemaId}/upcoming`);
  },

  getShowtimesByRoom: async (roomId: string, startDate?: string, endDate?: string): Promise<Showtime[]> => {
    const params = new URLSearchParams();
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    const qs = params.toString();
    return api.get<Showtime[]>(`${SHOWTIME_API}/room/${roomId}${qs ? `?${qs}` : ''}`);
  },

  getShowtime: async (id: string): Promise<Showtime> => {
    return api.get<Showtime>(`${SHOWTIME_API}/${id}`);
  },

  updateShowtime: async (id: string, data: ShowtimeUpdate): Promise<Showtime> => {
    return api.put<Showtime>(`${SHOWTIME_API}/${id}`, data);
  },

  deleteShowtime: async (id: string): Promise<void> => {
    return api.delete(`${SHOWTIME_API}/${id}`);
  },

  getShowtimeSeats: async (showtimeId: string): Promise<SeatWithStatus[]> => {
    return api.get<SeatWithStatus[]>(`${SHOWTIME_API}/${showtimeId}/seats`);
  },
};

export default showtimeService;
