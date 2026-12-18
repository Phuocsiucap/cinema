from datetime import date, datetime
from enum import Enum
from typing import List, Literal, Optional, Union
from pydantic import BaseModel, Field


class MovieStatus(str, Enum):
    UPCOMING = "upcoming"
    NOW_SHOWING = "now_showing"
    CLOSED = "closed"


class SeatType(str, Enum):
    STANDARD = "STANDARD"
    VIP = "VIP"
    COUPLE = "COUPLE"


class SeatStatus(str, Enum):
    AVAILABLE = "available"
    BOOKED = "booked"


class BookingStatus(str, Enum):
    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    CANCELLED = "CANCELLED"
    REFUNDED = "REFUNDED"


# ================= ACTOR & MOVIE SCHEMAS =================
class ActorBase(BaseModel):
    name: str
    photo_url: Optional[str] = None

    class Config:
        from_attributes = True


class ActorResponse(ActorBase):
    id: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class MovieActorResponse(BaseModel):
    role_name: Optional[str] = None
    actor: ActorResponse

    class Config:
        from_attributes = True


class CastMemberBase(BaseModel):
    actor_id: Optional[str] = None
    name: str = Field(..., max_length=100)
    photo_url: Optional[str] = None
    role_name: Optional[str] = Field(None, max_length=100)


class CastMovieCreate(BaseModel):
    movie_id: str
    cast_members: List[CastMemberBase] = Field(default_factory=list)


class MovieBase(BaseModel):
    title: str = Field(..., max_length=200)
    synopsis: str
    description: Optional[str] = Field(None, max_length=1000)
    duration_minutes: int = Field(default=115, ge=1)
    release_date: Optional[date] = None
    genre: str = Field(..., max_length=200)
    rating: Optional[str] = Field("PG-13", max_length=20)
    imdb_rating: Optional[float] = None
    trailer_url: Optional[str] = Field(None, max_length=500)
    poster_url: Optional[str] = Field(None, max_length=500)
    background_url: Optional[str] = Field(None, max_length=500)
    director: Optional[str] = Field(None, max_length=200)
    status: MovieStatus = Field(default=MovieStatus.NOW_SHOWING)


class MovieCreate(MovieBase):
    slug: Optional[str] = None
    cast_members: Optional[List[CastMemberBase]] = None


class MovieUpdate(BaseModel):
    title: Optional[str] = Field(None, max_length=200)
    synopsis: Optional[str] = None
    description: Optional[str] = Field(None, max_length=1000)
    duration_minutes: Optional[int] = Field(None, ge=1)
    release_date: Optional[date] = None
    genre: Optional[str] = Field(None, max_length=200)
    rating: Optional[str] = Field(None, max_length=20)
    imdb_rating: Optional[float] = None
    trailer_url: Optional[str] = Field(None, max_length=500)
    poster_url: Optional[str] = Field(None, max_length=500)
    background_url: Optional[str] = Field(None, max_length=500)
    director: Optional[str] = Field(None, max_length=200)
    status: Optional[MovieStatus] = None
    cast_members: Optional[List[CastMemberBase]] = None


class MovieBasicResponse(BaseModel):
    id: str
    slug: Optional[str] = None
    title: str
    synopsis: str
    description: Optional[str] = None
    poster_url: Optional[str] = None
    background_url: Optional[str] = None
    trailer_url: Optional[str] = None
    status: MovieStatus
    duration_minutes: int
    release_date: Optional[date] = None
    rating: Optional[str] = None
    imdb_rating: Optional[float] = None
    genre: str
    director: Optional[str] = None

    class Config:
        from_attributes = True


class MovieResponse(MovieBase):
    id: str
    slug: Optional[str] = None
    status: MovieStatus
    created_at: datetime
    updated_at: datetime
    cast: List[MovieActorResponse] = Field(default_factory=list, alias="actor_associations")

    class Config:
        from_attributes = True
        populate_by_name = True


class PaginatedMovieResponse(BaseModel):
    total_count: int
    page: int
    size: int
    items: List[MovieBasicResponse]

    class Config:
        from_attributes = True


# ================= CRAWLER SCHEMAS =================
class CrawlRequest(BaseModel):
    source: Literal["kkphim", "ophim", "tmdb"] = "kkphim"
    category: str = "phim-chieu-rap"
    page: int = Field(default=1, ge=1, le=50)
    limit: int = Field(default=10, ge=1, le=30)
    keyword: Optional[str] = None
    target_status: Optional[MovieStatus] = None
    tmdb_api_key: Optional[str] = None
    custom_base_url: Optional[str] = None


class CrawlResultResponse(BaseModel):
    source: str
    created_count: int
    updated_count: int
    skipped_count: int
    movies: List[MovieBasicResponse]
    errors: List[str] = Field(default_factory=list)


# ================= SEAT, ROOM & CINEMA SCHEMAS =================
class SeatBase(BaseModel):
    row: str = Field(..., max_length=5)
    number: int = Field(..., ge=1)
    seat_type: SeatType = SeatType.STANDARD
    is_active: bool = True


class SeatCreate(SeatBase):
    pass


class SeatUpdate(SeatBase):
    pass


class SeatResponse(SeatBase):
    id: str
    room_id: str

    class Config:
        from_attributes = True


class SeatWithStatusResponse(SeatBase):
    id: str
    room_id: str
    status: SeatStatus = SeatStatus.AVAILABLE

    class Config:
        from_attributes = True


class CinemaRoomBase(BaseModel):
    name: str = Field(..., max_length=100)


class CinemaRoomCreate(CinemaRoomBase):
    seats: List[SeatCreate] = Field(default_factory=list)


class CinemaRoomUpdate(BaseModel):
    name: Optional[str] = None
    seats: Optional[List[SeatUpdate]] = None


class CinemaRoomResponse(CinemaRoomBase):
    id: str
    cinema_id: str
    seat_count: int
    seats: List[SeatResponse] = Field(default_factory=list)

    class Config:
        from_attributes = True


class CinemaBase(BaseModel):
    name: str = Field(..., max_length=200)
    address: Optional[str] = Field(None, max_length=255)
    city: str = Field(..., max_length=100)
    description: Optional[str] = Field(None, max_length=500)
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class CinemaCreate(CinemaBase):
    room_count: int = Field(default=0, ge=0, le=10)
    rows_per_room: int = Field(default=8, ge=4, le=15)
    seats_per_row: int = Field(default=10, ge=6, le=20)


class AddRoomToCenema(BaseModel):
    cinema_id: str
    rooms: List[CinemaRoomCreate] = Field(default_factory=list)


class CinemaUpdate(BaseModel):
    name: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    description: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_active: Optional[bool] = None


class CinemaResponse(CinemaBase):
    id: str
    total_rooms: int
    is_active: bool
    created_at: datetime
    updated_at: datetime
    rooms: List[CinemaRoomResponse] = Field(default_factory=list)

    class Config:
        from_attributes = True


class CinemaBasicResponse(BaseModel):
    id: str
    name: str
    city: str

    class Config:
        from_attributes = True


# ================= SHOWTIME SCHEMAS =================
class ShowtimeBase(BaseModel):
    movie_id: str
    room_id: str
    start_time: datetime
    price: float


class ShowtimeCreate(ShowtimeBase):
    pass


class ShowtimeUpdate(BaseModel):
    movie_id: Optional[str] = None
    room_id: Optional[str] = None
    start_time: Optional[datetime] = None
    price: Optional[float] = None


class ShowtimeRoomResponse(BaseModel):
    id: str
    name: str
    cinema: Optional[CinemaBasicResponse] = None

    class Config:
        from_attributes = True


class ShowtimeMovieResponse(BaseModel):
    id: str
    title: str
    poster_url: Optional[str] = None
    duration_minutes: int

    class Config:
        from_attributes = True


class ShowtimeResponse(BaseModel):
    id: str
    movie_id: str
    room_id: str
    start_time: datetime
    end_time: Optional[datetime] = None
    price: float
    movie: Optional[ShowtimeMovieResponse] = None
    room: Optional[ShowtimeRoomResponse] = None

    class Config:
        from_attributes = True


class AutoGenerateShowtimeRequest(BaseModel):
    movie_ids: Optional[List[str]] = None
    cinema_ids: Optional[List[str]] = None
    start_date: Optional[date] = None
    days: int = Field(default=5, ge=1, le=14)
    time_slots: List[str] = Field(
        default_factory=lambda: ["09:30", "13:00", "16:30", "19:30", "22:00"]
    )
    base_price: float = Field(default=75000, gt=0)


class AutoGenerateShowtimeResponse(BaseModel):
    created_count: int
    skipped_conflicts: int
    message: str


# ================= DASHBOARD & REVENUE SCHEMAS =================
class BasicStatsResponse(BaseModel):
    total_movies: int
    total_cinemas: int
    total_users: int
    total_tickets: int
    new_movies_this_month: int
    new_cinemas_this_month: int
    new_users_this_month: int
    new_tickets_this_month: int


class RenvenueStatsResponse(BaseModel):
    total_revenue_month: float
    total_new_tickets_now: int
    total_showtimes_now: int


class TopMovieThisMonthResponse(BaseModel):
    id: str
    movie_name: str
    tickets_sold: int
    revenue: float
    poster_url: Optional[str] = ""


class BookingStatsResponse(BaseModel):
    id: str
    created_time: datetime
    total: float
    user_name: str
    name_of_steats: List[str]
    status: BookingStatus


class DashboardResponse(BaseModel):
    basic_stats: BasicStatsResponse
    revenue_stats: RenvenueStatsResponse
    top_movies: List[TopMovieThisMonthResponse]
    recent_bookings: List[BookingStatsResponse]


class RevenueComparisonRequest(BaseModel):
    period_type: Literal["day", "month", "year"] = "month"
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    comparison_type: Literal["cinema", "room", "movie"] = "cinema"
    limit: int = Field(default=10, ge=1, le=50)
    sort_by: Literal["revenue", "tickets", "occupancy"] = "revenue"


class CinemaEntityInfo(BaseModel):
    city: str
    total_rooms: int


class RoomEntityInfo(BaseModel):
    cinema_name: str
    seat_capacity: int
    screen_type: Optional[str] = None


class MovieEntityInfo(BaseModel):
    genre: str
    rating: Optional[str] = None
    director: Optional[str] = None


EntityInfo = Union[CinemaEntityInfo, RoomEntityInfo, MovieEntityInfo]


class ComparisonItem(BaseModel):
    entity_id: str
    entity_name: str
    entity_info: EntityInfo
    revenue: float
    tickets_sold: int
    avg_ticket_price: float
    occupancy_rate: float
    shows_count: int
    percentage: float


class RevenueComparisonResponse(BaseModel):
    comparison_type: str
    period_type: str
    start_date: date
    end_date: date
    total_entities: int
    data: List[ComparisonItem]


class RevenueDetailItem(BaseModel):
    date: date
    revenue: float
    tickets_sold: int


class RevenueDetailResponse(BaseModel):
    entity_id: str
    entity_name: str
    period_type: str
    total_revenue: float
    total_tickets: int
    data: List[RevenueDetailItem]
