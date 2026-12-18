import string
from typing import List, Optional
from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Cinema, CinemaRoom, Seat, SeatBooking, SeatType, Showtime
from app.schemas import AddRoomToCenema, CinemaCreate, CinemaRoomUpdate, CinemaUpdate


def _build_standard_seats(room_id: str, rows: int = 8, seats_per_row: int = 10) -> List[Seat]:
    row_letters = list(string.ascii_uppercase[:rows])
    generated: List[Seat] = []
    for idx, row_letter in enumerate(row_letters):
        if idx == rows - 1 and rows >= 5:
            seat_type = SeatType.COUPLE
        elif 2 <= idx < rows - 1:
            seat_type = SeatType.VIP
        else:
            seat_type = SeatType.STANDARD

        count_in_row = seats_per_row // 2 * 2 if seat_type == SeatType.COUPLE else seats_per_row
        for num in range(1, count_in_row + 1):
            generated.append(
                Seat(
                    room_id=room_id,
                    row=row_letter,
                    number=num,
                    seat_type=seat_type,
                    is_active=True,
                )
            )
    return generated


async def create_cinema(db: AsyncSession, data: CinemaCreate) -> Cinema:
    cinema_fields = data.model_dump(exclude={"room_count", "rows_per_room", "seats_per_row"})
    if not cinema_fields.get("address"):
        cinema_fields["address"] = cinema_fields["city"]

    new_cinema = Cinema(**cinema_fields, total_rooms=0)
    db.add(new_cinema)
    await db.flush()

    if data.room_count > 0:
        for idx in range(1, data.room_count + 1):
            room = CinemaRoom(cinema_id=new_cinema.id, name=f"Phòng {idx}", seat_count=0)
            db.add(room)
            await db.flush()
            seats = _build_standard_seats(room.id, data.rows_per_room, data.seats_per_row)
            room.seat_count = len(seats)
            db.add_all(seats)
            new_cinema.total_rooms += 1

    await db.commit()
    return await get_cinema(db, new_cinema.id)


async def seed_sample_cinemas(db: AsyncSession) -> List[Cinema]:
    samples = [
        {
            "name": "CGV Vincom Landmark 81",
            "address": "772 Điện Biên Phủ, Bình Thạnh",
            "city": "TP. Hồ Chí Minh",
            "description": "Cụm rạp IMAX & Gold Class hiện đại tại tòa nhà cao nhất Việt Nam.",
        },
        {
            "name": "Galaxy Nguyễn Du",
            "address": "116 Nguyễn Du, Quận 1",
            "city": "TP. Hồ Chí Minh",
            "description": "Rạp chiếu phim trung tâm Quận 1 với âm thanh Dolby 7.1 sống động.",
        },
        {
            "name": "Lotte Cinema West Lake",
            "address": "272 Võ Chí Công, Tây Hồ",
            "city": "Hà Nội",
            "description": "Tổ hợp rạp chiếu phim cao cấp chuẩn Hàn Quốc tại Tây Hồ.",
        },
        {
            "name": "BHD Star Sông Hàn",
            "address": "Vincom Plaza Ngô Quyền, Sơn Trà",
            "city": "Đà Nẵng",
            "description": "Không gian điện ảnh trẻ trung tại trung tâm thành phố Đà Nẵng.",
        },
    ]

    created: List[Cinema] = []
    for sample in samples:
        exists = (
            await db.execute(
                select(Cinema).filter(func.lower(Cinema.name) == sample["name"].lower())
            )
        ).scalar_one_or_none()
        if exists:
            continue

        cinema = await create_cinema(
            db,
            CinemaCreate(
                **sample,
                room_count=3,
                rows_per_room=8,
                seats_per_row=10,
            ),
        )
        created.append(cinema)

    return created


async def create_room_in_cinema(db: AsyncSession, room_data: AddRoomToCenema) -> Cinema:
    result = await db.execute(select(Cinema).filter(Cinema.id == room_data.cinema_id))
    cinema = result.scalar_one_or_none()
    if not cinema:
        raise HTTPException(status_code=404, detail="Cinema not found")

    for room in room_data.rooms:
        new_room = CinemaRoom(cinema_id=cinema.id, name=room.name, seat_count=0)
        db.add(new_room)
        await db.flush()

        if room.seats:
            for seat in room.seats:
                db.add(
                    Seat(
                        room_id=new_room.id,
                        row=seat.row,
                        number=seat.number,
                        seat_type=seat.seat_type,
                        is_active=seat.is_active,
                    )
                )
            new_room.seat_count = len(room.seats)
        else:
            default_seats = _build_standard_seats(new_room.id, 8, 10)
            db.add_all(default_seats)
            new_room.seat_count = len(default_seats)

        cinema.total_rooms += 1

    await db.commit()
    return await get_cinema(db, cinema.id)


async def list_cinemas(db: AsyncSession) -> List[Cinema]:
    result = await db.execute(
        select(Cinema)
        .options(selectinload(Cinema.rooms).selectinload(CinemaRoom.seats))
        .order_by(Cinema.created_at.desc())
    )
    return list(result.scalars().all())


async def get_cinema(db: AsyncSession, cinema_id: str) -> Cinema:
    result = await db.execute(
        select(Cinema)
        .filter(Cinema.id == cinema_id)
        .options(selectinload(Cinema.rooms).selectinload(CinemaRoom.seats))
    )
    cinema = result.scalar_one_or_none()
    if not cinema:
        raise HTTPException(status_code=404, detail="Cinema not found")
    return cinema


async def list_cinema_rooms(db: AsyncSession, cinema_id: str) -> List[CinemaRoom]:
    result = await db.execute(
        select(CinemaRoom)
        .filter(CinemaRoom.cinema_id == cinema_id)
        .options(selectinload(CinemaRoom.seats))
    )
    return list(result.scalars().all())


async def get_room(db: AsyncSession, room_id: str) -> CinemaRoom:
    result = await db.execute(
        select(CinemaRoom).filter(CinemaRoom.id == room_id).options(selectinload(CinemaRoom.seats))
    )
    room = result.scalar_one_or_none()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return room


async def update_cinema(db: AsyncSession, cinema_id: str, data: CinemaUpdate) -> Cinema:
    cinema = await get_cinema(db, cinema_id)
    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(cinema, field, value)
    await db.commit()
    return await get_cinema(db, cinema_id)


async def update_room(db: AsyncSession, room_id: str, data: CinemaRoomUpdate) -> CinemaRoom:
    room = await get_room(db, room_id)
    if data.name is not None:
        room.name = data.name

    if data.seats is not None:
        existing_result = await db.execute(select(Seat).where(Seat.room_id == room_id))
        existing_seats = {(s.row, s.number): s for s in existing_result.scalars().all()}
        incoming_keys = set()

        for seat_data in data.seats:
            key = (seat_data.row, seat_data.number)
            incoming_keys.add(key)
            if key in existing_seats:
                s = existing_seats[key]
                s.seat_type = seat_data.seat_type
                s.is_active = seat_data.is_active if seat_data.is_active is not None else True
            else:
                db.add(
                    Seat(
                        room_id=room_id,
                        row=seat_data.row,
                        number=seat_data.number,
                        seat_type=seat_data.seat_type,
                        is_active=seat_data.is_active if seat_data.is_active is not None else True,
                    )
                )

        to_delete = []
        for key, seat_obj in existing_seats.items():
            if key not in incoming_keys:
                booking_count = (
                    await db.execute(
                        select(func.count()).select_from(SeatBooking).where(SeatBooking.seat_id == seat_obj.id)
                    )
                ).scalar_one()
                if booking_count == 0:
                    to_delete.append(seat_obj.id)
                else:
                    seat_obj.is_active = False

        if to_delete:
            await db.execute(delete(Seat).where(Seat.id.in_(to_delete)))

        count_result = await db.execute(select(func.count()).select_from(Seat).where(Seat.room_id == room_id))
        room.seat_count = int(count_result.scalar_one())

    await db.commit()
    return await get_room(db, room_id)


async def delete_cinema(db: AsyncSession, cinema_id: str) -> bool:
    cinema = await get_cinema(db, cinema_id)
    room_ids = [r.id for r in cinema.rooms]
    if room_ids:
        ticket_count = (
            await db.execute(
                select(func.count(SeatBooking.id))
                .join(Showtime, SeatBooking.showtime_id == Showtime.id)
                .filter(Showtime.room_id.in_(room_ids))
            )
        ).scalar() or 0
        if ticket_count > 0:
            raise HTTPException(
                status_code=400,
                detail="Rạp đã có vé đặt nên không thể xóa. Vui lòng tạm ngưng hoạt động rạp.",
            )
        await db.execute(delete(Showtime).filter(Showtime.room_id.in_(room_ids)))
        await db.execute(delete(Seat).filter(Seat.room_id.in_(room_ids)))
        await db.execute(delete(CinemaRoom).filter(CinemaRoom.cinema_id == cinema_id))

    await db.delete(cinema)
    await db.commit()
    return True


async def delete_room(db: AsyncSession, room_id: str) -> bool:
    result = await db.execute(select(CinemaRoom).filter(CinemaRoom.id == room_id))
    room = result.scalar_one_or_none()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    ticket_count = (
        await db.execute(
            select(func.count(SeatBooking.id))
            .join(Showtime, SeatBooking.showtime_id == Showtime.id)
            .filter(Showtime.room_id == room_id)
        )
    ).scalar() or 0
    if ticket_count > 0:
        raise HTTPException(status_code=400, detail="Phòng đã có vé đặt nên không thể xóa.")

    await db.execute(delete(Showtime).filter(Showtime.room_id == room_id))
    await db.execute(delete(Seat).filter(Seat.room_id == room_id))

    cinema_result = await db.execute(select(Cinema).filter(Cinema.id == room.cinema_id))
    cinema = cinema_result.scalar_one_or_none()
    if cinema:
        cinema.total_rooms = max(0, cinema.total_rooms - 1)

    await db.delete(room)
    await db.commit()
    return True
