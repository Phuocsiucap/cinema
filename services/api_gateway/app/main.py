import os
import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes.actor_routes import router as actor_router
from app.routes.auth_routes import router as auth_router
from app.routes.booking_routes import router as booking_router
from app.routes.cinema_routes import router as cinema_router
from app.routes.dashboard_routes import router as dashboard_router
from app.routes.movie_routes import router as movie_router
from app.routes.promotion_routes import router as promotion_router
from app.routes.revenue_routes import router as revenue_router
from app.routes.showtime_routes import router as showtime_router
from app.routes.user_routes import router as user_router

load_dotenv()

app = FastAPI(title="Cinema API Gateway", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api/v1/auth", tags=["Auth"])
app.include_router(user_router, prefix="/api/v1/users", tags=["Users"])
app.include_router(movie_router, prefix="/api/v1/movies", tags=["Movies"])
app.include_router(actor_router, prefix="/api/v1/actors", tags=["Actors"])
app.include_router(cinema_router, prefix="/api/v1/cinemas", tags=["Cinemas"])
app.include_router(showtime_router, prefix="/api/v1/showtimes", tags=["Showtimes"])
app.include_router(booking_router, prefix="/api/v1/bookings", tags=["Bookings"])
app.include_router(promotion_router, prefix="/api/v1/promotions", tags=["Promotions"])
app.include_router(dashboard_router, prefix="/api/v1/dashboard", tags=["Dashboard"])
app.include_router(revenue_router, prefix="/api/v1/revenue", tags=["Revenue"])


@app.get("/health")
def health():
    return {"status": "ok", "service": "api_gateway"}


if __name__ == "__main__":
    port = int(os.getenv("GATEWAY_PORT", 8000))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port, reload=True)
