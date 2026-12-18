import api from './api';
import type {
  AddRoomsRequest,
  Cinema,
  CinemaCreate,
  CinemaRoom,
  CinemaUpdate,
  RoomUpdate,
} from '../types/cinema';

const CINEMA_API = '/cinemas';

export const cinemaService = {
  seedCinemas: async (): Promise<Cinema[]> => {
    return api.post<Cinema[]>(`${CINEMA_API}/seed`, {});
  },

  createCinema: async (cinemaData: CinemaCreate): Promise<Cinema> => {
    return api.post<Cinema>(`${CINEMA_API}/`, cinemaData);
  },

  addRoomsToCinema: async (roomsData: AddRoomsRequest): Promise<Cinema> => {
    return api.post<Cinema>(`${CINEMA_API}/rooms`, roomsData);
  },

  getCinemas: async (): Promise<Cinema[]> => {
    return api.get<Cinema[]>(`${CINEMA_API}/`);
  },

  getCinema: async (id: string): Promise<Cinema> => {
    return api.get<Cinema>(`${CINEMA_API}/${id}`);
  },

  updateCinema: async (id: string, cinemaData: CinemaUpdate): Promise<Cinema> => {
    return api.put<Cinema>(`${CINEMA_API}/${id}`, cinemaData);
  },

  deleteCinema: async (id: string): Promise<void> => {
    return api.delete(`${CINEMA_API}/${id}`);
  },

  getCinemaRooms: async (cinemaId: string): Promise<CinemaRoom[]> => {
    return api.get<CinemaRoom[]>(`${CINEMA_API}/${cinemaId}/rooms`);
  },

  getRoom: async (roomId: string): Promise<CinemaRoom> => {
    return api.get<CinemaRoom>(`${CINEMA_API}/rooms/${roomId}`);
  },

  updateRoom: async (roomId: string, roomData: RoomUpdate): Promise<CinemaRoom> => {
    return api.put<CinemaRoom>(`${CINEMA_API}/rooms/${roomId}`, roomData);
  },

  deleteRoom: async (roomId: string): Promise<void> => {
    return api.delete(`${CINEMA_API}/rooms/${roomId}`);
  },
};

export default cinemaService;
