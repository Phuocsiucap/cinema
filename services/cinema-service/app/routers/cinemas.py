from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app import crud_cinema, crud_dashboard, database, schemas

router = APIRouter()


@router.post("/seed", response_model=List[schemas.CinemaResponse])
async def seed_cinemas(db: AsyncSession = Depends(database.get_db)):
    """Seed sample cinemas with standard rooms and seats in 1 click"""
    await crud_cinema.seed_sample_cinemas(db)
    crud_dashboard.invalidate_dashboard_cache()
    return await crud_cinema.list_cinemas(db)


@router.post("/", response_model=schemas.CinemaResponse)
async def create_cinema(cinema: schemas.CinemaCreate, db: AsyncSession = Depends(database.get_db)):
    res = await crud_cinema.create_cinema(db, cinema)
    crud_dashboard.invalidate_dashboard_cache()
    return res


@router.post("/rooms", response_model=schemas.CinemaResponse)
async def create_cinema_room(room: schemas.AddRoomToCenema, db: AsyncSession = Depends(database.get_db)):
    return await crud_cinema.create_room_in_cinema(db, room)


@router.get("/", response_model=List[schemas.CinemaResponse])
async def list_cinemas(db: AsyncSession = Depends(database.get_db)):
    return await crud_cinema.list_cinemas(db)


@router.get("/rooms/{room_id}", response_model=schemas.CinemaRoomResponse)
async def get_room(room_id: str, db: AsyncSession = Depends(database.get_db)):
    return await crud_cinema.get_room(db, room_id)


@router.put("/rooms/{room_id}", response_model=schemas.CinemaRoomResponse)
async def update_room(
    room_id: str,
    room: schemas.CinemaRoomUpdate,
    db: AsyncSession = Depends(database.get_db),
):
    return await crud_cinema.update_room(db, room_id, room)


@router.delete("/rooms/{room_id}")
async def delete_room(room_id: str, db: AsyncSession = Depends(database.get_db)):
    await crud_cinema.delete_room(db, room_id)
    return {"message": "Room deleted successfully"}


@router.get("/{cinema_id}", response_model=schemas.CinemaResponse)
async def get_cinema(cinema_id: str, db: AsyncSession = Depends(database.get_db)):
    return await crud_cinema.get_cinema(db, cinema_id)


@router.get("/{cinema_id}/rooms", response_model=List[schemas.CinemaRoomResponse])
async def list_cinema_rooms(cinema_id: str, db: AsyncSession = Depends(database.get_db)):
    return await crud_cinema.list_cinema_rooms(db, cinema_id)


@router.put("/{cinema_id}", response_model=schemas.CinemaResponse)
async def update_cinema(
    cinema_id: str,
    cinema: schemas.CinemaUpdate,
    db: AsyncSession = Depends(database.get_db),
):
    return await crud_cinema.update_cinema(db, cinema_id, cinema)


@router.delete("/{cinema_id}")
async def delete_cinema(cinema_id: str, db: AsyncSession = Depends(database.get_db)):
    await crud_cinema.delete_cinema(db, cinema_id)
    return {"message": "Cinema deleted successfully"}
