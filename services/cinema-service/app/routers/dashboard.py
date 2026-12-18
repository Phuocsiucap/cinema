from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app import crud_dashboard, database, schemas

router = APIRouter()


@router.get("/", response_model=schemas.DashboardResponse)
async def get_dashboard_stats(
    refresh: bool = Query(False, description="Force bypass SWR cache"),
    db: AsyncSession = Depends(database.get_db),
):
    payload_bytes, cache_state = await crud_dashboard.get_full_dashboard_bytes(
        db, force_refresh=refresh
    )
    return Response(
        content=payload_bytes,
        media_type="application/json",
        headers={"X-Dashboard-Cache": cache_state},
    )
