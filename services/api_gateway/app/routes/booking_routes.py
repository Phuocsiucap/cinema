import os
from fastapi import APIRouter, Depends, Request
from app.routes.baseRequest import proxy, verify_admin, verify_jwt

router = APIRouter()
BOOKING_SERVICE = os.getenv("SEATBOOKING_SERVICE_URL", "http://localhost:8004")


@router.api_route("/tickets", methods=["GET"])
async def get_tickets(request: Request, payload: dict = Depends(verify_admin)):
    return await proxy(request, "/tickets", BOOKING_SERVICE, payload.get("sub"))


@router.api_route("/seats/checkin", methods=["POST"])
async def checkin_seat(request: Request, payload: dict = Depends(verify_admin)):
    return await proxy(request, "/seats/checkin", BOOKING_SERVICE, payload.get("sub"))


@router.api_route("/seats/{seat_booking_id}/checkin", methods=["POST"])
async def checkin_seat_by_id(
    request: Request,
    seat_booking_id: str,
    payload: dict = Depends(verify_admin),
):
    return await proxy(
        request,
        f"/seats/{seat_booking_id}/checkin",
        BOOKING_SERVICE,
        payload.get("sub"),
    )


@router.api_route("/{booking_id}/checkin", methods=["POST"])
async def checkin_booking(
    request: Request,
    booking_id: str,
    payload: dict = Depends(verify_admin),
):
    return await proxy(request, f"/{booking_id}/checkin", BOOKING_SERVICE, payload.get("sub"))


@router.api_route("", methods=["GET", "POST"])
@router.api_route("/", methods=["GET", "POST"])
async def booking_root_proxy(request: Request, payload: dict = Depends(verify_jwt)):
    return await proxy(request, "/", BOOKING_SERVICE, payload.get("sub"))


@router.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
async def booking_proxy(request: Request, path: str, payload: dict = Depends(verify_jwt)):
    return await proxy(request, f"/{path}", BOOKING_SERVICE, payload.get("sub"))
