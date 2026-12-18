import os
from fastapi import APIRouter, Depends, Request
from app.routes.baseRequest import proxy, verify_admin, verify_jwt

router = APIRouter()
AUTH_SERVICE = os.getenv("AUTH_SERVICE_URL", "http://localhost:8002")


@router.api_route("", methods=["GET"])
@router.api_route("/", methods=["GET"])
async def user_list(request: Request, payload: dict = Depends(verify_admin)):
    return await proxy(request, "/api/v1/users/", AUTH_SERVICE, payload.get("sub"))


@router.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
async def user_proxy(request: Request, path: str, payload: dict = Depends(verify_jwt)):
    return await proxy(request, f"/api/v1/users/{path}", AUTH_SERVICE, payload.get("sub"))
