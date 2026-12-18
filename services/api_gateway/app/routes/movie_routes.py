import os
from fastapi import APIRouter, Depends, Request
from app.routes.baseRequest import proxy, verify_admin

router = APIRouter()
CINEMA_SERVICE = os.getenv("CINEMA_SERVICE_URL", "http://localhost:8003")


@router.api_route("", methods=["GET"])
@router.api_route("/", methods=["GET"])
async def movies_list_public(request: Request):
    return await proxy(request, "/api/v1/movies/", CINEMA_SERVICE)


@router.api_route("", methods=["POST"])
@router.api_route("/", methods=["POST"])
async def movies_create_admin(request: Request, payload: dict = Depends(verify_admin)):
    return await proxy(request, "/api/v1/movies/", CINEMA_SERVICE, payload.get("sub"))


@router.api_route("/{path:path}", methods=["GET"])
async def movies_public_proxy(request: Request, path: str):
    return await proxy(request, f"/api/v1/movies/{path}", CINEMA_SERVICE)


@router.api_route("/{path:path}", methods=["POST", "PUT", "DELETE", "PATCH"])
async def movies_admin_proxy(
    request: Request,
    path: str,
    payload: dict = Depends(verify_admin),
):
    return await proxy(
        request,
        f"/api/v1/movies/{path}",
        CINEMA_SERVICE,
        payload.get("sub"),
        timeout_seconds=120.0,
    )
