from typing import List, Optional
from fastapi import HTTPException
from sqlalchemy import delete, exc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Actor, Movie, MovieActor, SeatBooking, Showtime
from app.schemas import (
    CastMovieCreate,
    MovieBasicResponse,
    MovieCreate,
    MovieResponse,
    MovieUpdate,
    PaginatedMovieResponse,
)


# ==================== ACTOR CRUD ====================
async def search_actors(db: AsyncSession, name: str, limit: int = 10) -> List[Actor]:
    result = await db.execute(select(Actor).filter(Actor.name.ilike(f"%{name}%")).limit(limit))
    return list(result.scalars().all())


async def get_all_actors(db: AsyncSession, skip: int = 0, limit: int = 50) -> List[Actor]:
    result = await db.execute(select(Actor).offset(skip).limit(limit))
    return list(result.scalars().all())


async def get_actor(db: AsyncSession, actor_id: str) -> Optional[Actor]:
    result = await db.execute(select(Actor).filter(Actor.id == actor_id))
    return result.scalar_one_or_none()


# ==================== MOVIE CRUD ====================
async def create_movie(db: AsyncSession, movie_data: MovieCreate) -> Movie:
    payload = movie_data.model_dump(exclude={"cast_members"})
    movie = Movie(**payload)
    db.add(movie)
    await db.commit()

    if movie_data.cast_members:
        await add_actors_to_movie(
            db,
            CastMovieCreate(movie_id=movie.id, cast_members=movie_data.cast_members),
        )

    result = await db.execute(
        select(Movie)
        .options(selectinload(Movie.actor_associations).selectinload(MovieActor.actor))
        .filter(Movie.id == movie.id)
    )
    return result.scalar_one()


async def add_actors_to_movie(db: AsyncSession, data: CastMovieCreate) -> Movie:
    result = await db.execute(select(Movie).filter(Movie.id == data.movie_id))
    movie = result.scalar_one_or_none()
    if not movie:
        raise exc.NoResultFound("Movie not found")

    seen_ids = set()
    for cast in data.cast_members:
        actor = None
        if cast.actor_id:
            res = await db.execute(select(Actor).filter(Actor.id == cast.actor_id))
            actor = res.scalar_one_or_none()
        if not actor and cast.name:
            res = await db.execute(
                select(Actor).filter(func.lower(Actor.name) == cast.name.strip().lower()).limit(1)
            )
            actor = res.scalars().first()
        if not actor and cast.name:
            actor = Actor(name=cast.name.strip(), photo_url=cast.photo_url)
            db.add(actor)
            await db.flush()

        if actor and actor.id not in seen_ids:
            seen_ids.add(actor.id)
            db.add(
                MovieActor(
                    movie_id=movie.id,
                    actor_id=actor.id,
                    role_name=cast.role_name,
                )
            )

    await db.commit()
    result = await db.execute(
        select(Movie)
        .options(selectinload(Movie.actor_associations).selectinload(MovieActor.actor))
        .filter(Movie.id == movie.id)
    )
    return result.scalar_one()


async def get_movies(
    db: AsyncSession,
    skip: int = 0,
    limit: int = 20,
    search: Optional[str] = None,
    status: Optional[str] = None,
    genre: Optional[str] = None,
) -> PaginatedMovieResponse:
    filters = []
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(or_(Movie.title.ilike(pattern), Movie.director.ilike(pattern)))
    if status:
        filters.append(Movie.status == status)
    if genre:
        filters.append(Movie.genre.ilike(f"%{genre.strip()}%"))

    query = select(Movie, func.count(Movie.id).over().label("total_count"))
    if filters:
        query = query.filter(*filters)

    query = query.order_by(Movie.created_at.desc()).offset(skip).limit(limit)
    rows = (await db.execute(query)).all()

    if rows:
        movies = [MovieBasicResponse.model_validate(row[0]) for row in rows]
        total_count = rows[0][1]
    else:
        movies = []
        total_count = 0

    return PaginatedMovieResponse(
        total_count=total_count,
        page=(skip // limit) + 1 if limit > 0 else 1,
        size=limit,
        items=movies,
    )


async def get_movie(db: AsyncSession, movie_id: str) -> Optional[MovieResponse]:
    result = await db.execute(
        select(Movie)
        .filter(Movie.id == movie_id)
        .options(selectinload(Movie.actor_associations).selectinload(MovieActor.actor))
    )
    movie = result.scalar_one_or_none()
    return MovieResponse.model_validate(movie) if movie else None


async def update_movie_with_cast(db: AsyncSession, movie_id: str, movie_data: MovieUpdate):
    result = await db.execute(select(Movie).filter(Movie.id == movie_id))
    movie = result.scalar_one_or_none()
    if not movie:
        return None

    update_data = movie_data.model_dump(exclude={"cast_members"}, exclude_unset=True)
    for key, value in update_data.items():
        setattr(movie, key, value)

    if movie_data.cast_members is not None:
        await db.execute(delete(MovieActor).filter(MovieActor.movie_id == movie_id))
        await db.flush()
        if movie_data.cast_members:
            await add_actors_to_movie(
                db,
                CastMovieCreate(movie_id=movie_id, cast_members=movie_data.cast_members),
            )

    await db.commit()
    return await get_movie(db, movie_id)


async def delete_movie(db: AsyncSession, movie_id: str) -> bool:
    result = await db.execute(select(Movie).filter(Movie.id == movie_id))
    movie = result.scalar_one_or_none()
    if not movie:
        return False

    # Check if any tickets were sold for showtimes of this movie
    ticket_count = (
        await db.execute(
            select(func.count(SeatBooking.id))
            .join(Showtime, SeatBooking.showtime_id == Showtime.id)
            .filter(Showtime.movie_id == movie_id)
        )
    ).scalar() or 0

    if ticket_count > 0:
        raise HTTPException(
            status_code=400,
            detail="Phim đã có vé đặt nên không thể xóa cứng. Hãy chuyển trạng thái sang 'closed' (Ngừng chiếu).",
        )

    await db.execute(delete(Showtime).filter(Showtime.movie_id == movie_id))
    await db.execute(delete(MovieActor).filter(MovieActor.movie_id == movie_id))
    await db.delete(movie)
    await db.commit()
    return True
