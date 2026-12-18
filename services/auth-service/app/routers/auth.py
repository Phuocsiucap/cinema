import datetime
import os
import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app import crud, database, schemas

load_dotenv()
router = APIRouter()

JWT_SECRET = os.getenv("JWT_SECRET") or os.getenv("SECRET_KEY", "supersecretkey")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM") or os.getenv("ALGORITHM", "HS256")
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", 1440))


def _serialize_user(db_user) -> schemas.UserResponse:
    return schemas.UserResponse(
        id=str(db_user.id),
        email=db_user.email,
        full_name=db_user.full_name,
        phone_number=db_user.phone_number,
        role=db_user.role.value if hasattr(db_user.role, "value") else db_user.role,
        avatar_url=db_user.avatar_url,
        is_verified=True,
        is_active=db_user.is_active,
    )


async def _issue_auth_response(db: AsyncSession, db_user) -> schemas.AuthResponse:
    now = datetime.datetime.utcnow()
    exp = now + datetime.timedelta(minutes=JWT_EXPIRE_MINUTES)
    role_val = db_user.role.value if hasattr(db_user.role, "value") else str(db_user.role)
    payload = {
        "sub": str(db_user.id),
        "exp": exp,
        "iat": now,
        "nbf": now,
        "email": db_user.email,
        "full_name": db_user.full_name,
        "role": role_val,
    }
    token = jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
    token_record = await crud.save_token(db, str(db_user.id), token, exp)
    return schemas.AuthResponse(
        access_token=token_record.token,
        token_type="bearer",
        user=_serialize_user(db_user),
    )


@router.post("/login", response_model=schemas.AuthResponse)
async def login(auth: schemas.AuthLogin, db: AsyncSession = Depends(database.get_db)):
    db_user = await crud.get_user_by_email(db, auth.email)
    if not db_user or not crud.verify_password(auth.password, db_user.hashed_password):
        raise HTTPException(status_code=400, detail="Email hoặc mật khẩu không chính xác")
    if not db_user.is_active:
        raise HTTPException(status_code=403, detail="Tài khoản đã bị vô hiệu hóa")

    return await _issue_auth_response(db, db_user)


@router.post("/register", response_model=schemas.AuthResponse, status_code=201)
async def register(auth: schemas.AuthRegister, db: AsyncSession = Depends(database.get_db)):
    existing = await crud.get_user_by_email(db, auth.email)
    if existing:
        raise HTTPException(status_code=400, detail="Email này đã được đăng ký")

    if auth.phone_number and auth.phone_number.strip():
        # Optional check if phone already exists
        pass

    try:
        db_user = await crud.create_user(db=db, user=auth)
    except Exception as exc:
        await db.rollback()
        if "phone_number" in str(exc).lower():
            raise HTTPException(status_code=400, detail="Số điện thoại đã được sử dụng")
        raise HTTPException(status_code=400, detail=f"Không thể đăng ký tài khoản: {str(exc)}")

    return await _issue_auth_response(db, db_user)


@router.post("/logout")
async def logout(auth: schemas.AuthLogout, db: AsyncSession = Depends(database.get_db)):
    await crud.revoke_token(db, auth.token)
    return {"message": "Logged out successfully"}
