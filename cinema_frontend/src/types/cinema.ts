export type SeatType = 'STANDARD' | 'VIP' | 'COUPLE';
export type SeatStatus = 'available' | 'booked';

export interface SeatCreate {
  row: string;
  number: number;
  seat_type: SeatType;
  is_active?: boolean;
}

export interface Seat {
  id: string;
  room_id: string;
  row: string;
  number: number;
  seat_type: SeatType;
  is_active: boolean;
}

export interface SeatWithStatus extends Seat {
  status: SeatStatus;
}

export interface RoomCreate {
  name: string;
  seats: SeatCreate[];
}

export interface RoomUpdate {
  name?: string;
  seats?: SeatCreate[];
}

export interface CinemaRoom {
  id: string;
  cinema_id: string;
  name: string;
  seat_count: number;
  seats: Seat[];
}

export interface CinemaCreate {
  name: string;
  address: string;
  city: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  room_count?: number;
  rows_per_room?: number;
  seats_per_row?: number;
}

export interface CinemaUpdate {
  name?: string;
  address?: string;
  city?: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  is_active?: boolean;
}

export interface Cinema {
  id: string;
  name: string;
  address: string;
  city: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  total_rooms: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  rooms: CinemaRoom[];
}

export interface AddRoomsRequest {
  cinema_id: string;
  rooms: RoomCreate[];
}

export interface CinemaFilters {
  search?: string;
  city?: string;
  is_active?: boolean;
}
