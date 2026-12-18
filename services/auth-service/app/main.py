import os
from contextlib import asynccontextmanager
import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from app import crud
from app.database import AsyncSessionLocal, Base, engine
from app.models import User, UserRole
from app.routers.auth import router as auth_router
from app.routers.users import router as users_router

load_dotenv()


async def _ensure_default_admin():
    admin_email = os.getenv("DEFAULT_ADMIN_EMAIL", "admin@cinema.com").strip().lower()
    admin_password = os.getenv("DEFAULT_ADMIN_PASSWORD", "admin123456")
    async with AsyncSessionLocal() as db:
        res = await db.execute(select(User).filter(User.email == admin_email))
        existing = res.scalar_one_or_none()
        if not existing:
            admin_user = User(
                email=admin_email,
                full_name="Cinema Administrator",
                hashed_password=crud.hash_password(admin_password),
                role=UserRole.ADMIN,
                is_active=True,
                is_verified=True,
            )
            db.add(admin_user)
            await db.commit()
        else:
            existing.hashed_password = crud.hash_password(admin_password)
            existing.role = UserRole.ADMIN
            existing.is_active = True
            existing.is_verified = True
            await db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    try:
        await _ensure_default_admin()
    except Exception as exc:
        print(f"Warning seeding default admin: {exc}")
    yield
    await engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(title="Auth & User Service", version="2.0.0", lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(auth_router, prefix="/api/v1/auth", tags=["Authentication"])
    app.include_router(users_router, prefix="/api/v1/users", tags=["Users"])

    @app.get("/health")
    async def health_check():
        return {"status": "ok", "service": "auth-service"}

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.getenv("SERVICE_PORT") or os.getenv("PORT", 8002))
    is_on_render = os.getenv("RENDER") is not None
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=port,
        reload=not is_on_render,
        workers=4 if is_on_render else 1,
    )
