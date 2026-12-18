import os
from fastapi import APIRouter, Request
from app.routes.baseRequest import proxy

router = APIRouter()
AUTH_SERVICE = os.getenv("AUTH_SERVICE_URL", "http://localhost:8002")


@router.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
async def auth_proxy(request: Request, path: str):
    return await proxy(request, f"/api/v1/auth/{path}", AUTH_SERVICE)
