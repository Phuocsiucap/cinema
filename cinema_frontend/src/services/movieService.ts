import api from './api';
import type {
  CrawlRequest,
  CrawlResultResponse,
  CrawlSourcesResponse,
  Movie,
  MovieCreate,
  MovieFilters,
  MovieUpdate,
  PaginatedMovieResponse,
} from '../types/movie';

const MOVIE_API = '/movies';

export const movieService = {
  getCrawlSources: async (): Promise<CrawlSourcesResponse> => {
    return api.get<CrawlSourcesResponse>(`${MOVIE_API}/crawl/sources`);
  },

  crawlMovies: async (payload: CrawlRequest): Promise<CrawlResultResponse> => {
    return api.post<CrawlResultResponse>(`${MOVIE_API}/crawl`, payload);
  },

  createMovie: async (movieData: MovieCreate): Promise<Movie> => {
    return api.post<Movie>(`${MOVIE_API}/`, movieData);
  },

  getMovies: async (filters?: MovieFilters): Promise<PaginatedMovieResponse> => {
    const params = new URLSearchParams();
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.size) params.append('size', filters.size.toString());
    if (filters?.search) params.append('search', filters.search);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.genre) params.append('genre', filters.genre);

    const queryString = params.toString();
    const url = queryString ? `${MOVIE_API}/?${queryString}` : `${MOVIE_API}/`;
    return api.get<PaginatedMovieResponse>(url);
  },

  getMovie: async (id: string): Promise<Movie> => {
    return api.get<Movie>(`${MOVIE_API}/${id}`);
  },

  updateMovie: async (id: string, movieData: MovieUpdate): Promise<Movie> => {
    return api.put<Movie>(`${MOVIE_API}/${id}`, movieData);
  },

  deleteMovie: async (id: string): Promise<void> => {
    return api.delete(`${MOVIE_API}/${id}`);
  },
};

export default movieService;
