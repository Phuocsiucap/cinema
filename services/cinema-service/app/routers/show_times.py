from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app import crud_dashboard, crud_showtime, database, schemas

router = APIRouter()


@router.get("/", response_model=List[schemas.ShowtimeResponse])
async def list_showtimes(
    cinema_id: Optional[str] = Query(None),
    movie_id: Optional[str] = Query(None),
    date: Optional[str] = Query(None, description="YYYY-MM-DD"),
    upcoming_only: bool = Query(False),
    limit: int = Query(200, ge=1, le=1000),
    db: AsyncSession = Depends(database.get_db),
):
    return await crud_showtime.list_showtimes(
        db,
        cinema_id=cinema_id,
        movie_id=movie_id,
        date_str=date,
        upcoming_only=upcoming_only,
        limit=limit,
    )


@router.post("/auto-generate", response_model=schemas.AutoGenerateShowtimeResponse)
async def auto_generate_showtimes(
    payload: schemas.AutoGenerateShowtimeRequest,
    db: AsyncSession = Depends(database.get_db),
):
    res = await crud_showtime.auto_generate_showtimes(db, payload)
    crud_dashboard.invalidate_dashboard_cache()
    return res


@router.post("/", response_model=schemas.ShowtimeResponse, status_code=201)
async def create_showtime(showtime: schemas.ShowtimeCreate, db: AsyncSession = Depends(database.get_db)):
    return await crud_showtime.create_showtime(db, showtime)


@router.get("/movie/{movie_id}/upcoming", response_model=List[schemas.ShowtimeResponse])
async def get_upcoming_showtimes_by_movie(movie_id: str, db: AsyncSession = Depends(database.get_db)):
    return await crud_showtime.get_upcoming_showtimes_by_movie(db, movie_id)


@router.get("/movie/{movie_id}", response_model=List[schemas.ShowtimeResponse])
async def get_showtimes_by_movie(movie_id: str, db: AsyncSession = Depends(database.get_db)):
    return await crud_showtime.get_showtimes_by_movie(db, movie_id)


@router.get("/cinema/{cinema_id}/upcoming", response_model=List[schemas.ShowtimeResponse])
async def get_upcoming_showtimes_by_cinema(cinema_id: str, db: AsyncSession = Depends(database.get_db)):
    return await crud_showtime.get_upcoming_showtimes_by_cinema(db, cinema_id)


@router.get("/cinema/{cinema_id}", response_model=List[schemas.ShowtimeResponse])
async def get_showtimes_by_cinema(cinema_id: str, db: AsyncSession = Depends(database.get_db)):
    return await crud_showtime.get_showtimes_by_cinema(db, cinema_id)


@router.get("/room/{room_id}", response_model=List[schemas.ShowtimeResponse])
async def get_showtimes_by_room(
    room_id: str,
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    db: AsyncSession = Depends(database.get_db),
):
    return await crud_showtime.get_showtimes_by_room(db, room_id, start_date, end_date)


@router.get("/{showtime_id}/seats", response_model=List[schemas.SeatWithStatusResponse])
async def get_showtime_seats(showtime_id: str, db: AsyncSession = Depends(database.get_db)):
    return await crud_showtime.get_seats_with_status(db, showtime_id)


@router.get("/{showtime_id}", response_model=schemas.ShowtimeResponse)
async def get_showtime(showtime_id: str, db: AsyncSession = Depends(database.get_db)):
    return await crud_showtime.get_showtime(db, showtime_id)


@router.put("/{showtime_id}", response_model=schemas.ShowtimeResponse)
async def update_showtime(
    showtime_id: str,
    data: schemas.ShowtimeUpdate,
    db: AsyncSession = Depends(database.get_db),
):
    return await crud_showtime.update_showtime(db, showtime_id, data)


@router.delete("/{showtime_id}")
async def delete_showtime(showtime_id: str, db: AsyncSession = Depends(database.get_db)):
    await crud_showtime.delete_showtime(db, showtime_id)
    return {"message": "Showtime deleted successfully"}
