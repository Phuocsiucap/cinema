from datetime import datetime, time, timedelta, timezone
from typing import Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import contains_eager, joinedload, selectinload

from app.models import (
    Booking,
    BookingStatus,
    Cinema,
    CinemaRoom,
    Movie,
    MovieStatus,
    SeatBooking,
    Showtime,
)
from app.schemas import (
    AutoGenerateShowtimeRequest,
    AutoGenerateShowtimeResponse,
    SeatStatus,
    SeatWithStatusResponse,
    ShowtimeCreate,
    ShowtimeResponse,
    ShowtimeUpdate,
)

VN_TIMEZONE = timezone(timedelta(hours=7))


def convert_to_vn_time(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt
    return dt.astimezone(VN_TIMEZONE).replace(tzinfo=None)


async def list_showtimes(
    db: AsyncSession,
    cinema_id: Optional[str] = None,
    movie_id: Optional[str] = None,
    date_str: Optional[str] = None,
    upcoming_only: bool = False,
    limit: int = 200,
) -> List[Showtime]:
    query = (
        select(Showtime)
        .join(CinemaRoom, Showtime.room_id == CinemaRoom.id)
        .join(Cinema, CinemaRoom.cinema_id == Cinema.id)
        .options(
            joinedload(Showtime.movie),
            contains_eager(Showtime.room).contains_eager(CinemaRoom.cinema),
        )
    )

    if cinema_id:
        query = query.filter(Cinema.id == cinema_id)
    if movie_id:
        query = query.filter(Showtime.movie_id == movie_id)
    if date_str:
        start_dt = datetime.strptime(date_str, "%Y-%m-%d")
        end_dt = start_dt + timedelta(days=1)
        query = query.filter(Showtime.start_time >= start_dt, Showtime.start_time < end_dt)
    elif upcoming_only:
        now = datetime.now(VN_TIMEZONE).replace(tzinfo=None)
        query = query.filter(Showtime.start_time >= now)

    query = query.order_by(Showtime.start_time.asc()).limit(limit)
    result = await db.execute(query)
    return list(result.scalars().unique().all())


async def auto_generate_showtimes(
    db: AsyncSession, req: AutoGenerateShowtimeRequest
) -> AutoGenerateShowtimeResponse:
    # 1. Load target movies
    if req.movie_ids:
        movie_res = await db.execute(select(Movie).filter(Movie.id.in_(req.movie_ids)))
        movies = list(movie_res.scalars().all())
    else:
        movie_res = await db.execute(
            select(Movie).filter(Movie.status == MovieStatus.NOW_SHOWING).limit(20)
        )
        movies = list(movie_res.scalars().all())
        if not movies:
            fallback_res = await db.execute(select(Movie).order_by(Movie.created_at.desc()).limit(10))
            movies = list(fallback_res.scalars().all())
            for m in movies:
                m.status = MovieStatus.NOW_SHOWING

    if not movies:
        raise HTTPException(
            status_code=400,
            detail="Chưa có phim nào trong hệ thống. Vui lòng Crawl phim trước khi tạo lịch chiếu.",
        )

    # 2. Load target rooms from active cinemas
    room_query = select(CinemaRoom).join(Cinema, CinemaRoom.cinema_id == Cinema.id).filter(Cinema.is_active == True)
    if req.cinema_ids:
        room_query = room_query.filter(Cinema.id.in_(req.cinema_ids))

    rooms = list((await db.execute(room_query)).scalars().all())
    if not rooms:
        raise HTTPException(
            status_code=400,
            detail="Chưa có rạp/phòng chiếu hoạt động. Vui lòng tạo hoặc khởi tạo rạp mẫu trước.",
        )

    # 3. Parse time slots
    parsed_slots: List[time] = []
    for slot_str in req.time_slots:
        try:
            parts = slot_str.strip().split(":")
            parsed_slots.append(time(int(parts[0]), int(parts[1])))
        except Exception:
            continue
    if not parsed_slots:
        parsed_slots = [time(9, 30), time(13, 0), time(16, 30), time(19, 30), time(22, 0)]
    parsed_slots.sort()

    now_vn = datetime.now(VN_TIMEZONE).replace(tzinfo=None)
    base_date = req.start_date or now_vn.date()
    range_start = datetime.combine(base_date, time(0, 0))
    range_end = datetime.combine(base_date + timedelta(days=req.days + 1), time(0, 0))

    # 4. Preload existing showtimes in those rooms for fast conflict checks
    room_ids = [r.id for r in rooms]
    existing_res = await db.execute(
        select(Showtime).filter(
            Showtime.room_id.in_(room_ids),
            Showtime.start_time >= range_start - timedelta(hours=6),
            Showtime.start_time <= range_end,
        )
    )
    room_intervals: Dict[str, List[Tuple[datetime, datetime]]] = {rid: [] for rid in room_ids}
    for st in existing_res.scalars().all():
        st_end = st.end_time or (st.start_time + timedelta(minutes=120))
        room_intervals[st.room_id].append((st.start_time, st_end))

    created_count = 0
    skipped_conflicts = 0
    movie_cursor = 0

    for day_offset in range(req.days):
        curr_date = base_date + timedelta(days=day_offset)
        for room_idx, room in enumerate(rooms):
            for slot_idx, slot_time in enumerate(parsed_slots):
                start_dt = datetime.combine(curr_date, slot_time)
                if start_dt <= now_vn + timedelta(minutes=15):
                    continue

                movie = movies[(movie_cursor + room_idx + slot_idx + day_offset) % len(movies)]
                duration = max(60, movie.duration_minutes or 115)
                end_dt = start_dt + timedelta(minutes=duration)

                # Conflict check with 15-min cleaning buffer
                has_conflict = False
                for ex_start, ex_end in room_intervals[room.id]:
                    if ex_end > (start_dt - timedelta(minutes=15)) and ex_start < (end_dt + timedelta(minutes=15)):
                        has_conflict = True
                        break

                if has_conflict:
                    skipped_conflicts += 1
                    continue

                db.add(
                    Showtime(
                        movie_id=movie.id,
                        room_id=room.id,
                        start_time=start_dt,
                        end_time=end_dt,
                        price=req.base_price,
                    )
                )
                room_intervals[room.id].append((start_dt, end_dt))
                created_count += 1
                movie_cursor += 1

    await db.commit()
    return AutoGenerateShowtimeResponse(
        created_count=created_count,
        skipped_conflicts=skipped_conflicts,
        message=f"Đã tạo tự động {created_count} suất chiếu (bỏ qua {skipped_conflicts} khung giờ trùng).",
    )


async def create_showtime(db: AsyncSession, data: ShowtimeCreate) -> Showtime:
    movie_db = (await db.execute(select(Movie).filter(Movie.id == data.movie_id))).scalar_one_or_none()
    if not movie_db:
        raise HTTPException(status_code=404, detail="Movie not found")

    room_db = (await db.execute(select(CinemaRoom).filter(CinemaRoom.id == data.room_id))).scalar_one_or_none()
    if not room_db:
        raise HTTPException(status_code=404, detail="Cinema room not found")

    start_time_vn = convert_to_vn_time(data.start_time)
    end_time = start_time_vn + timedelta(minutes=max(60, movie_db.duration_minutes or 115))

    conflict = (
        await db.execute(
            select(Showtime).filter(
                Showtime.room_id == data.room_id,
                Showtime.end_time > (start_time_vn - timedelta(minutes=15)),
                Showtime.start_time < (end_time + timedelta(minutes=15)),
            )
        )
    ).scalars().first()
    if conflict:
        raise HTTPException(status_code=400, detail="Khung giờ bị trùng với suất chiếu khác trong cùng phòng")

    new_showtime = Showtime(
        movie_id=data.movie_id,
        room_id=data.room_id,
        start_time=start_time_vn,
        end_time=end_time,
        price=data.price,
    )
    db.add(new_showtime)
    await db.commit()
    return await get_showtime(db, new_showtime.id)


async def get_showtime(db: AsyncSession, showtime_id: str) -> Showtime:
    result = await db.execute(
        select(Showtime)
        .filter(Showtime.id == showtime_id)
        .options(
            joinedload(Showtime.movie),
            joinedload(Showtime.room).joinedload(CinemaRoom.cinema),
        )
    )
    showtime = result.scalar_one_or_none()
    if not showtime:
        raise HTTPException(status_code=404, detail="Showtime not found")
    return showtime


async def get_showtimes_by_movie(db: AsyncSession, movie_id: str) -> List[Showtime]:
    result = await db.execute(
        select(Showtime)
        .filter(Showtime.movie_id == movie_id)
        .options(
            joinedload(Showtime.movie),
            joinedload(Showtime.room).joinedload(CinemaRoom.cinema),
        )
        .order_by(Showtime.start_time)
    )
    return list(result.scalars().all())


async def get_upcoming_showtimes_by_movie(db: AsyncSession, movie_id: str) -> List[Showtime]:
    now = datetime.now(VN_TIMEZONE).replace(tzinfo=None)
    one_month_later = now + timedelta(days=30)
    result = await db.execute(
        select(Showtime)
        .filter(
            Showtime.movie_id == movie_id,
            Showtime.start_time >= now,
            Showtime.start_time <= one_month_later,
        )
        .options(
            joinedload(Showtime.movie),
            joinedload(Showtime.room).joinedload(CinemaRoom.cinema),
        )
        .order_by(Showtime.start_time)
    )
    return list(result.scalars().all())


async def get_showtimes_by_room(
    db: AsyncSession,
    room_id: str,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> List[Showtime]:
    query = select(Showtime).filter(Showtime.room_id == room_id)
    if start_date:
        query = query.filter(Showtime.start_time >= datetime.strptime(start_date, "%Y-%m-%d"))
    if end_date:
        query = query.filter(
            Showtime.start_time < datetime.strptime(end_date, "%Y-%m-%d") + timedelta(days=1)
        )
    result = await db.execute(
        query.options(
            joinedload(Showtime.movie),
            joinedload(Showtime.room).joinedload(CinemaRoom.cinema),
        ).order_by(Showtime.start_time)
    )
    return list(result.scalars().all())


async def update_showtime(db: AsyncSession, showtime_id: str, data: ShowtimeUpdate) -> Showtime:
    showtime = (await db.execute(select(Showtime).filter(Showtime.id == showtime_id))).scalar_one_or_none()
    if not showtime:
        raise HTTPException(status_code=404, detail="Showtime not found")

    update_data = data.model_dump(exclude_unset=True)
    if "start_time" in update_data and update_data["start_time"]:
        update_data["start_time"] = convert_to_vn_time(update_data["start_time"])

    if "start_time" in update_data or "movie_id" in update_data:
        movie_id = update_data.get("movie_id", showtime.movie_id)
        movie = (await db.execute(select(Movie).filter(Movie.id == movie_id))).scalar_one_or_none()
        if not movie:
            raise HTTPException(status_code=404, detail="Movie not found")
        st = update_data.get("start_time", showtime.start_time)
        update_data["end_time"] = st + timedelta(minutes=max(60, movie.duration_minutes or 115))

    for key, value in update_data.items():
        setattr(showtime, key, value)

    await db.commit()
    return await get_showtime(db, showtime_id)


async def delete_showtime(db: AsyncSession, showtime_id: str) -> bool:
    showtime = (await db.execute(select(Showtime).filter(Showtime.id == showtime_id))).scalar_one_or_none()
    if not showtime:
        raise HTTPException(status_code=404, detail="Showtime not found")

    booked_count = (
        await db.execute(
            select(func.count(SeatBooking.id)).filter(SeatBooking.showtime_id == showtime_id)
        )
    ).scalar() or 0
    if booked_count > 0:
        raise HTTPException(status_code=400, detail="Suất chiếu đã có người đặt vé nên không thể xóa.")

    await db.delete(showtime)
    await db.commit()
    return True


async def get_seats_with_status(db: AsyncSession, showtime_id: str) -> List[SeatWithStatusResponse]:
    result = await db.execute(
        select(Showtime)
        .filter(Showtime.id == showtime_id)
        .options(selectinload(Showtime.room).selectinload(CinemaRoom.seats))
    )
    showtime = result.scalar_one_or_none()
    if not showtime:
        raise HTTPException(status_code=404, detail="Showtime not found")

    booked_result = await db.execute(
        select(SeatBooking.seat_id)
        .join(Booking, SeatBooking.booking_id == Booking.id)
        .filter(
            SeatBooking.showtime_id == showtime_id,
            Booking.status.in_([BookingStatus.CONFIRMED, BookingStatus.PENDING]),
        )
    )
    booked_seat_ids = {row[0] for row in booked_result.fetchall()}

    return [
        SeatWithStatusResponse(
            id=seat.id,
            room_id=seat.room_id,
            row=seat.row,
            number=seat.number,
            seat_type=seat.seat_type,
            is_active=seat.is_active,
            status=SeatStatus.BOOKED if seat.id in booked_seat_ids else SeatStatus.AVAILABLE,
        )
        for seat in showtime.room.seats
    ]


async def get_showtimes_by_cinema(db: AsyncSession, cinema_id: str) -> List[ShowtimeResponse]:
    return await list_showtimes(db, cinema_id=cinema_id, limit=500)


async def get_upcoming_showtimes_by_cinema(db: AsyncSession, cinema_id: str) -> List[ShowtimeResponse]:
    now = datetime.now(VN_TIMEZONE).replace(tzinfo=None)
    one_month_later = now + timedelta(days=30)
    result = await db.execute(
        select(Showtime)
        .join(CinemaRoom, Showtime.room_id == CinemaRoom.id)
        .join(Cinema, CinemaRoom.cinema_id == Cinema.id)
        .filter(
            Cinema.id == cinema_id,
            Showtime.start_time >= now,
            Showtime.start_time <= one_month_later,
        )
        .options(
            joinedload(Showtime.movie),
            contains_eager(Showtime.room).contains_eager(CinemaRoom.cinema),
        )
        .order_by(Showtime.start_time)
    )
    return list(result.scalars().unique().all())
