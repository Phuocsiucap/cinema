import asyncio
import contextlib
import os
from contextlib import asynccontextmanager
import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app import crud_dashboard
from app.database import Base, engine
from app.routers.actors import router as actors_router
from app.routers.cinemas import router as cinemas_router
from app.routers.dashboard import router as dashboard_router
from app.routers.movies import router as movies_router
from app.routers.revenue import router as revenue_router
from app.routers.show_times import router as showtimes_router

load_dotenv()

PERFORMANCE_DDL = [
    "ALTER TABLE movies ADD COLUMN IF NOT EXISTS slug VARCHAR(255)",
    "ALTER TABLE movies ALTER COLUMN synopsis TYPE TEXT",
    "ALTER TABLE movies ALTER COLUMN genre TYPE VARCHAR(200)",
    "ALTER TABLE movies ALTER COLUMN director TYPE VARCHAR(200)",
    "ALTER TABLE movies ALTER COLUMN rating TYPE VARCHAR(20)",
    "CREATE INDEX IF NOT EXISTS idx_movies_created_at ON movies (created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_movies_status_created ON movies (status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_cinemas_created_at ON cinemas (created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_users_created_at ON users (created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_showtimes_start_time ON showtimes (start_time)",
    "CREATE INDEX IF NOT EXISTS idx_showtimes_movie_start ON showtimes (movie_id, start_time)",
    "CREATE INDEX IF NOT EXISTS idx_showtimes_room_start ON showtimes (room_id, start_time)",
    "CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON bookings (created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_bookings_status_created ON bookings (status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_bookings_user_created ON bookings (user_id, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_seat_bookings_booking_id ON seat_bookings (booking_id)",
    "CREATE INDEX IF NOT EXISTS idx_seat_bookings_showtime_id ON seat_bookings (showtime_id)",
]


async def _periodic_dashboard_warmer():
    while True:
        await asyncio.sleep(25)
        try:
            await crud_dashboard.warm_cache()
        except Exception:
            pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        for stmt in PERFORMANCE_DDL:
            try:
                await conn.execute(text(stmt))
            except Exception:
                pass

    try:
        await crud_dashboard.warm_cache()
    except Exception as exc:
        print(f"Initial dashboard warm warning: {exc}")

    warmer_task = asyncio.create_task(_periodic_dashboard_warmer())
    yield
    warmer_task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await warmer_task
    await engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(title="Cinema Service", version="2.0.0", lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(movies_router, prefix="/api/v1/movies", tags=["Movies & Crawler"])
    app.include_router(cinemas_router, prefix="/api/v1/cinemas", tags=["Cinemas"])
    app.include_router(actors_router, prefix="/api/v1/actors", tags=["Actors"])
    app.include_router(showtimes_router, prefix="/api/v1/showtimes", tags=["Showtimes"])
    app.include_router(dashboard_router, prefix="/api/v1/dashboard", tags=["Dashboard"])
    app.include_router(revenue_router, prefix="/api/v1/revenue", tags=["Revenue"])

    @app.get("/health")
    def health_check():
        return {"status": "ok", "service": "cinema-service"}

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.getenv("SERVICE_PORT") or os.getenv("PORT", 8003))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port, reload=True)
