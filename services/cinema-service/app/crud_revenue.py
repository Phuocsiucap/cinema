from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, or_, text
from app.models import Movie, SeatBooking, Booking, Showtime, Cinema, CinemaRoom, Seat
from typing import List, Optional
from datetime import datetime, timedelta
from app.schemas import (
    ComparisonItem,
    RevenueComparisonResponse,
    RevenueComparisonRequest,
    CinemaEntityInfo,
    RoomEntityInfo,
    MovieEntityInfo,
    RevenueDetailResponse,
    RevenueDetailItem
)


async def calculate_occupancy_rate(db: AsyncSession, comparison_type: str, row, start_date, end_date):
    """Calculate occupancy rate for entity"""
    if comparison_type == 'cinema':
        # Query total seats and tickets sold for cinema
        pass
    elif comparison_type == 'room':
        # Query for specific room
        pass
    elif comparison_type == 'movie':
        # Query for specific movie
        pass
    return 0.0

async def get_entity_info(db: AsyncSession, comparison_type: str, row):
    """Get additional info for entity"""
    if comparison_type == 'cinema':
        return CinemaEntityInfo(city=row.city, total_rooms=row.total_rooms)
    elif comparison_type == 'room':
        return RoomEntityInfo(cinema_name=row.cinema_name, seat_capacity=row.seat_count)
    elif comparison_type == 'movie':
        return MovieEntityInfo(genre=row.genre, rating=row.rating or "Not Rated")

async def get_revenue_comparison(db: AsyncSession, params: RevenueComparisonRequest) -> RevenueComparisonResponse:
    """Get revenue comparison data between entities (movies, cinemas, rooms)"""
    
    end_date = params.end_date or datetime.utcnow()
    start_date = params.start_date or (end_date - timedelta(days=30))
    period_type = params.period_type or 'month'
    
    base_query = select(
        func.sum(SeatBooking.price).label('revenue'),
        func.count(SeatBooking.id).label('tickets_sold'),
        func.count(func.distinct(Showtime.id)).label('shows_count'),
        func.avg(SeatBooking.price).label('avg_ticket_price')
    ).select_from(
        SeatBooking
    ).join(
        Booking, SeatBooking.booking_id == Booking.id
    ).join(
        Showtime, SeatBooking.showtime_id == Showtime.id
    ).where(
        and_(
            Booking.status == 'CONFIRMED',
            Booking.created_at.between(start_date, end_date)
        )
    )
    
    # Dynamic joins and group by based on comparison_type
    if params.comparison_type == 'cinema':
        agg_subq = (
            select(
                CinemaRoom.cinema_id,
                func.sum(SeatBooking.price).label('revenue'),
                func.count(SeatBooking.id).label('tickets_sold'),
                func.count(func.distinct(Showtime.id)).label('shows_count'),
                func.avg(SeatBooking.price).label('avg_ticket_price')
            )
            .select_from(CinemaRoom)
            .join(Showtime, CinemaRoom.id == Showtime.room_id)
            .join(SeatBooking, Showtime.id == SeatBooking.showtime_id)
            .join(Booking, and_(
                SeatBooking.booking_id == Booking.id,
                Booking.status == 'CONFIRMED',
                Booking.created_at.between(start_date, end_date)
            ))
            .group_by(CinemaRoom.cinema_id)
            .subquery()
        )
        
        query = (select(
                Cinema.id,
                Cinema.name,
                Cinema.city,
                func.count(func.distinct(CinemaRoom.id)).label('total_rooms'),
                func.coalesce(agg_subq.c.revenue, 0).label('revenue'),
                func.coalesce(agg_subq.c.tickets_sold, 0).label('tickets_sold'),
                func.coalesce(agg_subq.c.shows_count, 0).label('shows_count'),
                func.coalesce(agg_subq.c.avg_ticket_price, 0).label('avg_ticket_price')
            ).select_from(Cinema)
                .outerjoin(CinemaRoom, Cinema.id == CinemaRoom.cinema_id)
                .outerjoin(agg_subq, Cinema.id == agg_subq.c.cinema_id)
                .group_by(
                    Cinema.id, Cinema.name, Cinema.city, 
                    agg_subq.c.revenue, agg_subq.c.tickets_sold, 
                    agg_subq.c.shows_count, agg_subq.c.avg_ticket_price
                )
                .order_by(text("revenue DESC"))
                .limit(params.limit))
                
    elif params.comparison_type == 'room':
        agg_subq = (
            select(
                Showtime.room_id,
                func.sum(SeatBooking.price).label('revenue'),
                func.count(SeatBooking.id).label('tickets_sold'),
                func.count(func.distinct(Showtime.id)).label('shows_count'),
                func.avg(SeatBooking.price).label('avg_ticket_price')
            )
            .select_from(Showtime)
            .join(SeatBooking, Showtime.id == SeatBooking.showtime_id)
            .join(Booking, and_(
                SeatBooking.booking_id == Booking.id,
                Booking.status == 'CONFIRMED',
                Booking.created_at.between(start_date, end_date)
            ))
            .group_by(Showtime.room_id)
            .subquery()
        )
        
        query = (select(
                CinemaRoom.id,
                CinemaRoom.name,
                Cinema.name.label('cinema_name'),
                CinemaRoom.seat_count,
                func.coalesce(agg_subq.c.revenue, 0).label('revenue'),
                func.coalesce(agg_subq.c.tickets_sold, 0).label('tickets_sold'),
                func.coalesce(agg_subq.c.shows_count, 0).label('shows_count'),
                func.coalesce(agg_subq.c.avg_ticket_price, 0).label('avg_ticket_price')
            ).select_from(CinemaRoom)
                .join(Cinema, CinemaRoom.cinema_id == Cinema.id)
                .outerjoin(agg_subq, CinemaRoom.id == agg_subq.c.room_id)
                .order_by(text("revenue DESC"))
                .limit(params.limit))
                
    elif params.comparison_type == 'movie':
        agg_subq = (
            select(
                Showtime.movie_id,
                func.sum(SeatBooking.price).label('revenue'),
                func.count(SeatBooking.id).label('tickets_sold'),
                func.count(func.distinct(Showtime.id)).label('shows_count'),
                func.avg(SeatBooking.price).label('avg_ticket_price')
            )
            .select_from(Showtime)
            .join(SeatBooking, Showtime.id == SeatBooking.showtime_id)
            .join(Booking, and_(
                SeatBooking.booking_id == Booking.id,
                Booking.status == 'CONFIRMED',
                Booking.created_at.between(start_date, end_date)
            ))
            .group_by(Showtime.movie_id)
            .subquery()
        )
        
        query = (select(
                Movie.id,
                Movie.title,
                Movie.genre,
                Movie.rating,
                func.coalesce(agg_subq.c.revenue, 0).label('revenue'),
                func.coalesce(agg_subq.c.tickets_sold, 0).label('tickets_sold'),
                func.coalesce(agg_subq.c.shows_count, 0).label('shows_count'),
                func.coalesce(agg_subq.c.avg_ticket_price, 0).label('avg_ticket_price')
            ).select_from(Movie)
                .outerjoin(agg_subq, Movie.id == agg_subq.c.movie_id)
                .order_by(text("revenue DESC"))
                .limit(params.limit))
    else:
        query = base_query.limit(params.limit)
    
    result = await db.execute(query)
    rows = result.all()
    
    comparison_data = []
    max_revenue = max(row.revenue or 0 for row in rows) if rows else 0
    
    for row in rows:
        occupancy_rate = await calculate_occupancy_rate(db, params.comparison_type, row, start_date, end_date)
        
        entity_info = await get_entity_info(db, params.comparison_type, row)
        comparison_data.append(ComparisonItem(
            entity_id=str(row[0]),  # ID từ group by đầu tiên
            entity_name=row[1],      # Name từ group by thứ hai
            entity_info=entity_info,
            revenue=float(row.revenue or 0),
            tickets_sold=int(row.tickets_sold or 0),
            avg_ticket_price=float(row.avg_ticket_price or 0),
            occupancy_rate=occupancy_rate,
            shows_count=int(row.shows_count or 0),
            percentage=(row.revenue / max_revenue * 100) if max_revenue > 0 else 0
        ))
    
    # Count total entities
    total_entities = len(rows)
    
    return RevenueComparisonResponse(
        comparison_type=params.comparison_type,
        period_type=period_type,
        start_date=start_date.date() if isinstance(start_date, datetime) else start_date,
        end_date=end_date.date() if isinstance(end_date, datetime) else end_date,
        total_entities=total_entities,
        data=comparison_data
    )

async def get_revenue_detail(db: AsyncSession, entity_type: str, entity_id: str, start_date, end_date) -> RevenueDetailResponse:
    """Get detailed daily revenue for a specific entity"""
    
    # 1. Base Query: Group by Date
    query = select(
        func.date(Booking.created_at).label('date'),
        func.sum(SeatBooking.price).label('revenue'),
        func.count(SeatBooking.id).label('tickets_sold')
    ).select_from(SeatBooking)\
    .join(Booking, SeatBooking.booking_id == Booking.id)\
    .join(Showtime, SeatBooking.showtime_id == Showtime.id)\
    .where(and_(
        Booking.status == 'CONFIRMED',
        Booking.created_at.between(start_date, end_date)
    ))

    # 2. Filter by Entity Type
    entity_name = "Unknown"
    
    if entity_type == 'cinema':
        # Join structure: Showtime -> CinemaRoom -> Cinema
        query = query.join(CinemaRoom, Showtime.room_id == CinemaRoom.id)\
                     .join(Cinema, CinemaRoom.cinema_id == Cinema.id)\
                     .where(Cinema.id == entity_id)
        
        # Get entity name
        cinema = await db.get(Cinema, entity_id)
        if cinema: entity_name = cinema.name
            
    elif entity_type == 'room':
        # Join structure: Showtime -> CinemaRoom
        query = query.join(CinemaRoom, Showtime.room_id == CinemaRoom.id)\
                     .where(CinemaRoom.id == entity_id)
        
        # Get entity name
        room = await db.get(CinemaRoom, entity_id)
        if room: entity_name = room.name

    elif entity_type == 'movie':
        # Join structure: Showtime -> Movie
        query = query.join(Movie, Showtime.movie_id == Movie.id)\
                     .where(Movie.id == entity_id)
        
        # Get entity name
        movie = await db.get(Movie, entity_id)
        if movie: entity_name = movie.title

    # 3. Grouping and Ordering
    query = query.group_by(func.date(Booking.created_at)).order_by(func.date(Booking.created_at))

    result = await db.execute(query)
    rows = result.all()

    # 4. Format Response
    detail_data = []
    total_rev = 0.0
    total_tix = 0
    
    for row in rows:
        rev = float(row.revenue or 0)
        tix = int(row.tickets_sold or 0)
        
        detail_data.append(RevenueDetailItem(
            date=row.date,
            revenue=rev,
            tickets_sold=tix
        ))
        total_rev += rev
        total_tix += tix

    return RevenueDetailResponse(
        entity_id=entity_id,
        entity_name=entity_name,
        period_type='day', # Detail view is always by day
        total_revenue=total_rev,
        total_tickets=total_tix,
        data=detail_data
    )