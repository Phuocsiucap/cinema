import asyncio
import json
import time
from typing import Any, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import AsyncSessionLocal
from app.schemas import (
    BasicStatsResponse,
    BookingStatsResponse,
    DashboardResponse,
    RenvenueStatsResponse,
    TopMovieThisMonthResponse,
)

# Single-round-trip SARGable CTE query with batch seat aggregation (zero correlated subqueries)
SINGLE_DASHBOARD_CTE_SQL = text(
    """
    WITH bounds AS (
        SELECT
            date_trunc('month', CURRENT_TIMESTAMP) AS m_start,
            date_trunc('month', CURRENT_TIMESTAMP) + INTERVAL '1 month' AS m_end,
            CURRENT_DATE::timestamp AS d_start,
            (CURRENT_DATE + INTERVAL '1 day')::timestamp AS d_end
    ),
    movie_agg AS (
        SELECT
            COUNT(*)::int AS total_movies,
            COUNT(*) FILTER (WHERE m.created_at >= b.m_start AND m.created_at < b.m_end)::int AS new_movies
        FROM movies m CROSS JOIN bounds b
    ),
    cinema_agg AS (
        SELECT
            COUNT(*)::int AS total_cinemas,
            COUNT(*) FILTER (WHERE c.created_at >= b.m_start AND c.created_at < b.m_end)::int AS new_cinemas
        FROM cinemas c CROSS JOIN bounds b
    ),
    user_agg AS (
        SELECT
            COUNT(*)::int AS total_users,
            COUNT(*) FILTER (WHERE u.created_at >= b.m_start AND u.created_at < b.m_end)::int AS new_users
        FROM users u CROSS JOIN bounds b
    ),
    ticket_rev_agg AS (
        SELECT
            COUNT(sb.id)::int AS total_tickets,
            COUNT(sb.id) FILTER (WHERE bk.created_at >= b.m_start AND bk.created_at < b.m_end)::int AS new_tickets,
            COALESCE(SUM(sb.price) FILTER (
                WHERE bk.status = 'CONFIRMED' AND bk.created_at >= b.m_start AND bk.created_at < b.m_end
            ), 0)::float AS total_revenue_month,
            COUNT(sb.id) FILTER (
                WHERE bk.status = 'CONFIRMED' AND bk.created_at >= b.d_start AND bk.created_at < b.d_end
            )::int AS today_tickets
        FROM seat_bookings sb
        JOIN bookings bk ON sb.booking_id = bk.id
        CROSS JOIN bounds b
    ),
    showtime_agg AS (
        SELECT
            COUNT(*)::int AS today_showtimes
        FROM showtimes s CROSS JOIN bounds b
        WHERE s.start_time >= b.d_start AND s.start_time < b.d_end
    ),
    month_movie_sales AS (
        SELECT
            s.movie_id,
            COUNT(sb.id)::int AS tickets_sold,
            COALESCE(SUM(sb.price), 0)::float AS revenue
        FROM bookings bk
        JOIN seat_bookings sb ON sb.booking_id = bk.id
        JOIN showtimes s ON sb.showtime_id = s.id
        CROSS JOIN bounds b
        WHERE bk.status = 'CONFIRMED'
          AND bk.created_at >= b.m_start
          AND bk.created_at < b.m_end
        GROUP BY s.movie_id
    ),
    top_movies_json AS (
        SELECT COALESCE(json_agg(t), '[]'::json) AS items
        FROM (
            SELECT
                m.id::text AS id,
                m.title AS movie_name,
                COALESCE(ms.tickets_sold, 0) AS tickets_sold,
                COALESCE(ms.revenue, 0.0) AS revenue,
                COALESCE(m.poster_url, '') AS poster_url
            FROM movies m
            LEFT JOIN month_movie_sales ms ON m.id = ms.movie_id
            ORDER BY COALESCE(ms.tickets_sold, 0) DESC, COALESCE(ms.revenue, 0) DESC, m.created_at DESC
            LIMIT :top_limit
        ) t
    ),
    top_recent_bookings AS (
        SELECT
            bk.id,
            bk.user_id,
            bk.created_at,
            COALESCE(bk.final_amount, bk.total_amount, 0)::float AS total,
            bk.status::text AS status
        FROM bookings bk
        ORDER BY bk.created_at DESC
        LIMIT :recent_limit
    ),
    recent_seats AS (
        SELECT
            sb2.booking_id,
            array_agg(st.row || st.number::text ORDER BY st.row, st.number) AS seats
        FROM seat_bookings sb2
        JOIN seats st ON sb2.seat_id = st.id
        WHERE sb2.booking_id IN (SELECT id FROM top_recent_bookings)
        GROUP BY sb2.booking_id
    ),
    recent_bookings_json AS (
        SELECT COALESCE(json_agg(r ORDER BY r.created_time DESC), '[]'::json) AS items
        FROM (
            SELECT
                bk.id::text AS id,
                bk.created_at AS created_time,
                bk.total,
                COALESCE(u.full_name, 'Khách hàng') AS user_name,
                COALESCE(rs.seats, ARRAY[]::text[]) AS name_of_steats,
                bk.status
            FROM top_recent_bookings bk
            LEFT JOIN users u ON bk.user_id::text = u.id::text
            LEFT JOIN recent_seats rs ON rs.booking_id = bk.id
        ) r
    )
    SELECT
        ma.total_movies,
        ca.total_cinemas,
        ua.total_users,
        tra.total_tickets,
        ma.new_movies,
        ca.new_cinemas,
        ua.new_users,
        tra.new_tickets,
        tra.total_revenue_month,
        tra.today_tickets,
        sa.today_showtimes,
        tm.items AS top_movies,
        rb.items AS recent_bookings
    FROM movie_agg ma
    CROSS JOIN cinema_agg ca
    CROSS JOIN user_agg ua
    CROSS JOIN ticket_rev_agg tra
    CROSS JOIN showtime_agg sa
    CROSS JOIN top_movies_json tm
    CROSS JOIN recent_bookings_json rb
    """
)

FRESH_TTL_SECONDS = 30.0
STALE_MAX_SECONDS = 3600.0

_cache_bytes: Optional[bytes] = None
_cache_timestamp: float = 0.0
_refresh_lock = asyncio.Lock()
_bg_refresh_running: bool = False


def invalidate_dashboard_cache() -> None:
    """Mark cache stale so next request returns instantly while triggering async refresh"""
    global _cache_timestamp
    if _cache_bytes is not None:
        _cache_timestamp = max(0.0, time.monotonic() - (FRESH_TTL_SECONDS + 1.0))


def _parse_json_col(raw: Any) -> list:
    if raw is None:
        return []
    if isinstance(raw, list):
        return raw
    if isinstance(raw, str):
        return json.loads(raw)
    return list(raw)


async def _query_and_serialize_dashboard(
    db: AsyncSession, top_limit: int = 5, recent_limit: int = 15
) -> bytes:
    row = (
        await db.execute(
            SINGLE_DASHBOARD_CTE_SQL,
            {"top_limit": top_limit, "recent_limit": recent_limit},
        )
    ).fetchone()

    top_raw = _parse_json_col(row[11])
    recent_raw = _parse_json_col(row[12])

    model = DashboardResponse(
        basic_stats=BasicStatsResponse(
            total_movies=row[0] or 0,
            total_cinemas=row[1] or 0,
            total_users=row[2] or 0,
            total_tickets=row[3] or 0,
            new_movies_this_month=row[4] or 0,
            new_cinemas_this_month=row[5] or 0,
            new_users_this_month=row[6] or 0,
            new_tickets_this_month=row[7] or 0,
        ),
        revenue_stats=RenvenueStatsResponse(
            total_revenue_month=float(row[8] or 0.0),
            total_new_tickets_now=int(row[9] or 0),
            total_showtimes_now=int(row[10] or 0),
        ),
        top_movies=[
            TopMovieThisMonthResponse(
                id=str(m["id"]),
                movie_name=m["movie_name"],
                tickets_sold=int(m.get("tickets_sold") or 0),
                revenue=float(m.get("revenue") or 0.0),
                poster_url=m.get("poster_url") or "",
            )
            for m in top_raw
        ],
        recent_bookings=[
            BookingStatsResponse(
                id=str(b["id"]),
                created_time=b["created_time"],
                total=float(b.get("total") or 0.0),
                user_name=b.get("user_name") or "Khách hàng",
                name_of_steats=list(b.get("name_of_steats") or []),
                status=b["status"],
            )
            for b in recent_raw
        ],
    )
    return model.model_dump_json().encode("utf-8")


async def warm_cache() -> None:
    global _cache_bytes, _cache_timestamp
    async with AsyncSessionLocal() as bg_db:
        fresh_bytes = await _query_and_serialize_dashboard(bg_db)
        _cache_bytes = fresh_bytes
        _cache_timestamp = time.monotonic()


async def _background_revalidate() -> None:
    global _bg_refresh_running
    try:
        await warm_cache()
    except Exception as exc:
        print(f"Dashboard background revalidate warning: {exc}")
    finally:
        _bg_refresh_running = False


async def get_full_dashboard_bytes(
    db: AsyncSession, force_refresh: bool = False
) -> Tuple[bytes, str]:
    global _cache_bytes, _cache_timestamp, _bg_refresh_running

    now = time.monotonic()
    age = now - _cache_timestamp

    if not force_refresh and _cache_bytes is not None:
        if age <= FRESH_TTL_SECONDS:
            return _cache_bytes, "HIT"
        if age <= STALE_MAX_SECONDS:
            if not _bg_refresh_running:
                _bg_refresh_running = True
                asyncio.create_task(_background_revalidate())
            return _cache_bytes, "SWR"

    async with _refresh_lock:
        if not force_refresh and _cache_bytes is not None and (time.monotonic() - _cache_timestamp) <= FRESH_TTL_SECONDS:
            return _cache_bytes, "HIT"
        fresh_bytes = await _query_and_serialize_dashboard(db)
        _cache_bytes = fresh_bytes
        _cache_timestamp = time.monotonic()
        return fresh_bytes, "MISS"
