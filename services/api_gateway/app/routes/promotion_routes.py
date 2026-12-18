import os
from fastapi import APIRouter, Depends, Request
from app.routes.baseRequest import proxy, verify_admin, verify_jwt

router = APIRouter()
BOOKING_SERVICE = os.getenv("SEATBOOKING_SERVICE_URL", "http://localhost:8004")


@router.api_route("/active", methods=["GET"])
async def get_active_promotions(request: Request):
    return await proxy(request, "/promotions/active", BOOKING_SERVICE)


@router.api_route("/validate", methods=["POST"])
async def validate_promotion(request: Request, payload: dict = Depends(verify_jwt)):
    return await proxy(request, "/promotions/validate", BOOKING_SERVICE, payload.get("sub"))


@router.api_route("", methods=["GET"])
@router.api_route("/", methods=["GET"])
async def get_promotions(request: Request, payload: dict = Depends(verify_admin)):
    return await proxy(request, "/promotions", BOOKING_SERVICE, payload.get("sub"))


@router.api_route("", methods=["POST"])
@router.api_route("/", methods=["POST"])
async def create_promotion(request: Request, payload: dict = Depends(verify_admin)):
    return await proxy(request, "/promotions", BOOKING_SERVICE, payload.get("sub"))


@router.api_route("/{promotion_id}", methods=["GET", "PUT", "DELETE"])
async def manage_promotion(
    request: Request,
    promotion_id: str,
    payload: dict = Depends(verify_admin),
):
    return await proxy(request, f"/promotions/{promotion_id}", BOOKING_SERVICE, payload.get("sub"))
