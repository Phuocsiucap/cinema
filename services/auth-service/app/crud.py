from datetime import datetime
from typing import List, Optional, Tuple
import bcrypt
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import schemas
from app.models import Token, User, UserRole


def _encode_pw(password: str) -> bytes:
    return password.encode("utf-8")[:72]


def verify_password(plain_password: str, hashed_password: Optional[str]) -> bool:
    if not hashed_password:
        return False
    try:
        return bcrypt.checkpw(_encode_pw(plain_password), hashed_password.encode("utf-8"))
    except Exception:
        return False


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_encode_pw(password), bcrypt.gensalt()).decode("utf-8")


async def save_token(db: AsyncSession, user_id: str, token: str, expired_at: datetime) -> Token:
    db_token = Token(user_id=str(user_id), token=token, expired_at=expired_at)
    db.add(db_token)
    await db.commit()
    await db.refresh(db_token)
    return db_token


async def revoke_token(db: AsyncSession, token: str) -> None:
    result = await db.execute(select(Token).filter(Token.token == token))
    db_token = result.scalar_one_or_none()
    if db_token:
        db_token.is_revoked = True
        await db.commit()


async def get_user_by_email(db: AsyncSession, email: str) -> Optional[User]:
    result = await db.execute(select(User).filter(User.email == email.strip().lower()))
    user = result.scalar_one_or_none()
    if user:
        return user
    result_exact = await db.execute(select(User).filter(User.email == email.strip()))
    return result_exact.scalar_one_or_none()


async def get_user(db: AsyncSession, user_id: str) -> Optional[User]:
    result = await db.execute(select(User).filter(User.id == str(user_id)))
    return result.scalar_one_or_none()


async def create_user(db: AsyncSession, user: schemas.AuthRegister) -> User:
    phone = (user.phone_number or "").strip() or None
    db_user = User(
        full_name=user.full_name.strip(),
        email=user.email.strip().lower(),
        phone_number=phone,
        hashed_password=hash_password(user.password),
        role=UserRole.CUSTOMER,
        is_active=True,
        is_verified=True,
    )
    db.add(db_user)
    await db.commit()
    await db.refresh(db_user)
    return db_user


async def create_user_full(db: AsyncSession, user: schemas.UserCreate) -> User:
    phone = (user.phone_number or "").strip() or None
    role_value = UserRole(user.role.value) if user.role else UserRole.CUSTOMER
    db_user = User(
        email=user.email.strip().lower(),
        full_name=user.full_name.strip(),
        phone_number=phone,
        hashed_password=hash_password(user.password),
        role=role_value,
        is_active=True,
        is_verified=True,
    )
    db.add(db_user)
    await db.commit()
    await db.refresh(db_user)
    return db_user


async def get_users_paginated(
    db: AsyncSession,
    skip: int = 0,
    limit: int = 10,
    search: Optional[str] = None,
    role: Optional[str] = None,
    is_active: Optional[bool] = None,
    is_verified: Optional[bool] = None,
) -> Tuple[List[User], int]:
    query = select(User)
    count_query = select(func.count(User.id))

    if search:
        pattern = f"%{search}%"
        cond = or_(
            User.full_name.ilike(pattern),
            User.email.ilike(pattern),
            User.phone_number.ilike(pattern),
        )
        query = query.filter(cond)
        count_query = count_query.filter(cond)

    if role:
        try:
            role_enum = UserRole(role.strip().lower())
            query = query.filter(User.role == role_enum)
            count_query = count_query.filter(User.role == role_enum)
        except ValueError:
            pass

    if is_active is not None:
        query = query.filter(User.is_active == is_active)
        count_query = count_query.filter(User.is_active == is_active)

    if is_verified is not None:
        query = query.filter(User.is_verified == is_verified)
        count_query = count_query.filter(User.is_verified == is_verified)

    total = (await db.execute(count_query)).scalar() or 0
    rows = (await db.execute(query.order_by(User.created_at.desc()).offset(skip).limit(limit))).scalars().all()
    return list(rows), total


async def update_user(db: AsyncSession, user_id: str, user_update: schemas.UserUpdate) -> Optional[User]:
    db_user = await get_user(db, user_id)
    if not db_user:
        return None

    update_data = user_update.model_dump(exclude_unset=True)
    if "phone_number" in update_data:
        update_data["phone_number"] = (update_data["phone_number"] or "").strip() or None
    if "role" in update_data and update_data["role"] is not None:
        update_data["role"] = UserRole(update_data["role"].value if hasattr(update_data["role"], "value") else update_data["role"])

    for field, value in update_data.items():
        setattr(db_user, field, value)

    await db.commit()
    await db.refresh(db_user)
    return db_user


async def delete_user(db: AsyncSession, user_id: str) -> bool:
    db_user = await get_user(db, user_id)
    if not db_user:
        return False
    await db.delete(db_user)
    await db.commit()
    return True
