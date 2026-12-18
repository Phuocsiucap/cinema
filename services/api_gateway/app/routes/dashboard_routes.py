import os
from fastapi import APIRouter, Depends, Request
from app.routes.baseRequest import proxy, verify_admin

router = APIRouter()
CINEMA_SERVICE = os.getenv("CINEMA_SERVICE_URL", "http://localhost:8003")


@router.api_route("", methods=["GET"])
@router.api_route("/", methods=["GET"])
async def dashboard_root_proxy(request: Request, payload: dict = Depends(verify_admin)):
    return await proxy(request, "/api/v1/dashboard/", CINEMA_SERVICE, payload.get("sub"))


@router.api_route("/{path:path}", methods=["GET"])
async def dashboard_path_proxy(request: Request, path: str, payload: dict = Depends(verify_admin)):
    return await proxy(request, f"/api/v1/dashboard/{path}", CINEMA_SERVICE, payload.get("sub"))
