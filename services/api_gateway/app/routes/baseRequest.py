import os
from typing import Optional
import certifi
import httpx
import jwt
from dotenv import load_dotenv
from fastapi import HTTPException, Request
from starlette.responses import Response

load_dotenv()

SECRET_KEY = os.getenv("JWT_SECRET") or os.getenv("SECRET_KEY", "supersecretkey")
ALGORITHM = os.getenv("JWT_ALGORITHM") or os.getenv("ALGORITHM", "HS256")

EXCLUDED_RESPONSE_HEADERS = {
    "content-encoding",
    "content-length",
    "transfer-encoding",
    "connection",
    "keep-alive",
}

# Persistent HTTP/1.1 Keep-Alive connection pool across all gateway requests
_shared_http_client: Optional[httpx.AsyncClient] = None


def get_http_client() -> httpx.AsyncClient:
    global _shared_http_client
    if _shared_http_client is None or _shared_http_client.is_closed:
        _shared_http_client = httpx.AsyncClient(
            verify=certifi.where(),
            follow_redirects=True,
            timeout=httpx.Timeout(90.0, connect=10.0),
            limits=httpx.Limits(
                max_keepalive_connections=60,
                max_connections=120,
                keepalive_expiry=60.0,
            ),
        )
    return _shared_http_client


async def close_http_client() -> None:
    global _shared_http_client
    if _shared_http_client is not None and not _shared_http_client.is_closed:
        await _shared_http_client.aclose()
        _shared_http_client = None


def _extract_token(request: Request) -> Optional[str]:
    auth = request.headers.get("Authorization")
    if not auth or not auth.startswith("Bearer "):
        return None
    return auth.split(" ", 1)[1].strip()


def verify_jwt(request: Request) -> dict:
    token = _extract_token(request)
    if not token:
        raise HTTPException(status_code=401, detail="Authentication token missing")
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


def verify_jwt_optional(request: Request) -> Optional[dict]:
    token = _extract_token(request)
    if not token:
        return None
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.PyJWTError:
        return None


def verify_admin(request: Request) -> dict:
    payload = verify_jwt(request)
    if payload.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin privileges required")
    return payload


async def proxy(
    request: Request,
    path: str,
    url_service: str,
    user_id: Optional[str] = None,
    timeout_seconds: float = 90.0,
) -> Response:
    url = url_service.rstrip("/") + "/" + path.lstrip("/")
    method = request.method.lower()

    headers = {
        k: v
        for k, v in request.headers.items()
        if k.lower() not in {"host", "content-length"}
    }
    if user_id:
        headers["x-user-id"] = str(user_id)

    body = await request.body()
    params = dict(request.query_params)
    client = get_http_client()

    try:
        resp = await client.request(
            method=method,
            url=url,
            headers=headers,
            params=params,
            content=body,
            timeout=timeout_seconds,
        )
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Upstream service unavailable ({url_service}): {str(exc)}",
        )

    safe_headers = {
        k: v
        for k, v in resp.headers.items()
        if k.lower() not in EXCLUDED_RESPONSE_HEADERS
    }

    return Response(
        content=resp.content,
        status_code=resp.status_code,
        headers=safe_headers,
        media_type=resp.headers.get("content-type"),
    )
