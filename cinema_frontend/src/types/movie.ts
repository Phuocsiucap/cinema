export type MovieStatus = 'upcoming' | 'now_showing' | 'closed';
export type CrawlSourceId = 'kkphim' | 'ophim' | 'tmdb';

export interface CastMember {
  actor_id?: string;
  name: string;
  photo_url?: string;
  role_name?: string;
}

export interface MovieCreate {
  title: string;
  synopsis: string;
  description?: string;
  duration_minutes: number;
  release_date?: string;
  genre: string;
  rating?: string;
  imdb_rating?: number;
  trailer_url?: string;
  poster_url?: string;
  background_url?: string;
  director?: string;
  status: MovieStatus;
  cast_members?: CastMember[];
}

export interface MovieUpdate extends Partial<MovieCreate> {}

export interface Actor {
  id: string;
  name: string;
  photo_url?: string;
  created_at: string;
  updated_at: string;
}

export interface MovieActorResponse {
  role_name?: string;
  actor: Actor;
}

export interface Movie {
  id: string;
  slug?: string;
  title: string;
  synopsis: string;
  description?: string;
  duration_minutes: number;
  release_date?: string;
  genre: string;
  rating?: string;
  imdb_rating?: number;
  trailer_url?: string;
  poster_url?: string;
  background_url?: string;
  director?: string;
  status: MovieStatus;
  created_at?: string;
  updated_at?: string;
  cast?: MovieActorResponse[];
  actor_associations?: MovieActorResponse[];
}

export interface PaginatedMovieResponse {
  total_count: number;
  page: number;
  size: number;
  items: Movie[];
}

export interface MovieFilters {
  search?: string;
  status?: MovieStatus | '';
  genre?: string;
  page?: number;
  size?: number;
}

export interface CrawlCategoryOption {
  value: string;
  label: string;
}

export interface CrawlSourceOption {
  id: CrawlSourceId;
  name: string;
  requires_key: boolean;
  categories: CrawlCategoryOption[];
}

export interface CrawlSourcesResponse {
  tmdb_key_configured: boolean;
  sources: CrawlSourceOption[];
}

export interface CrawlRequest {
  source: CrawlSourceId;
  category: string;
  page: number;
  limit: number;
  keyword?: string;
  target_status?: MovieStatus;
  tmdb_api_key?: string;
  custom_base_url?: string;
}

export interface CrawlResultResponse {
  source: string;
  created_count: number;
  updated_count: number;
  skipped_count: number;
  movies: Movie[];
  errors: string[];
}

export const RATING_OPTIONS = [
  { value: 'P', label: 'P - Mọi lứa tuổi' },
  { value: 'T13', label: 'T13 - Từ 13 tuổi' },
  { value: 'T16', label: 'T16 - Từ 16 tuổi' },
  { value: 'T18', label: 'T18 - Từ 18 tuổi' },
  { value: 'PG-13', label: 'PG-13' },
  { value: 'R', label: 'R' },
];

export const STATUS_OPTIONS: { value: MovieStatus; label: string }[] = [
  { value: 'now_showing', label: 'Đang chiếu (Now Showing)' },
  { value: 'upcoming', label: 'Sắp chiếu (Upcoming)' },
  { value: 'closed', label: 'Ngừng chiếu (Archived)' },
];

export const GENRE_OPTIONS = [
  'Hành Động',
  'Phiêu Lưu',
  'Hoạt Hình',
  'Hài Hước',
  'Tình Cảm',
  'Kinh Dị',
  'Viễn Tưởng',
  'Tâm Lý',
  'Hình Sự',
  'Bí Ẩn',
  'Gia Đình',
  'Action',
  'Adventure',
  'Animation',
  'Comedy',
  'Drama',
  'Horror',
  'Sci-Fi',
];
