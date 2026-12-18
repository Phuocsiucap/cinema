import os
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app import crawler, crud, crud_dashboard, database, schemas

router = APIRouter()


@router.get("/crawl/sources")
async def get_crawl_sources():
    """Return available crawl sources and categories for Admin UI"""
    return {
        "tmdb_key_configured": bool(os.getenv("TMDB_API_KEY")),
        "sources": [
            {
                "id": "kkphim",
                "name": "KKPhim (PhimAPI - Không cần Key)",
                "requires_key": False,
                "categories": [
                    {"value": "phim-chieu-rap", "label": "Phim Chiếu Rạp"},
                    {"value": "phim-le", "label": "Phim Lẻ Mới"},
                    {"value": "hoat-hinh", "label": "Phim Hoạt Hình"},
                    {"value": "phim-moi-cap-nhat", "label": "Mới Cập Nhật"},
                ],
            },
            {
                "id": "ophim",
                "name": "OPhim (API Công khai - Không cần Key)",
                "requires_key": False,
                "categories": [
                    {"value": "phim-chieu-rap", "label": "Phim Chiếu Rạp"},
                    {"value": "phim-le", "label": "Phim Lẻ"},
                    {"value": "hoat-hinh", "label": "Phim Hoạt Hình"},
                    {"value": "phim-moi-cap-nhat", "label": "Mới Cập Nhật"},
                ],
            },
            {
                "id": "tmdb",
                "name": "TMDB (The Movie Database)",
                "requires_key": True,
                "categories": [
                    {"value": "now_playing", "label": "Đang Chiếu Rạp (Now Playing)"},
                    {"value": "upcoming", "label": "Sắp Chiếu (Upcoming)"},
                    {"value": "popular", "label": "Phổ Biến (Popular)"},
                    {"value": "top_rated", "label": "Đánh Giá Cao (Top Rated)"},
                ],
            },
        ],
    }


@router.post("/crawl", response_model=schemas.CrawlResultResponse)
async def crawl_movies_manual(
    payload: schemas.CrawlRequest,
    db: AsyncSession = Depends(database.get_db),
):
    """Manually trigger crawling movies from selected source"""
    try:
        res = await crawler.crawl_and_upsert_movies(db, payload)
        crud_dashboard.invalidate_dashboard_cache()
        return res
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Crawl dữ liệu thất bại: {str(exc)}")


@router.post("/", response_model=schemas.MovieResponse)
async def create_movie(movie: schemas.MovieCreate, db: AsyncSession = Depends(database.get_db)):
    return await crud.create_movie(db, movie)


@router.get("/", response_model=schemas.PaginatedMovieResponse)
async def list_movies(
    db: AsyncSession = Depends(database.get_db),
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    genre: Optional[str] = Query(None),
):
    skip = (page - 1) * size
    return await crud.get_movies(db, skip=skip, limit=size, search=search, status=status, genre=genre)


@router.get("/{movie_id}", response_model=schemas.MovieResponse)
async def get_movie(movie_id: str, db: AsyncSession = Depends(database.get_db)):
    db_movie = await crud.get_movie(db, movie_id)
    if not db_movie:
        raise HTTPException(status_code=404, detail="Movie not found")
    return db_movie


@router.put("/{movie_id}", response_model=schemas.MovieResponse)
async def update_movie(
    movie_id: str,
    movie: schemas.MovieUpdate,
    db: AsyncSession = Depends(database.get_db),
):
    db_movie = await crud.update_movie_with_cast(db, movie_id, movie)
    if not db_movie:
        raise HTTPException(status_code=404, detail="Movie not found")
    return db_movie


@router.delete("/{movie_id}")
async def delete_movie(movie_id: str, db: AsyncSession = Depends(database.get_db)):
    success = await crud.delete_movie(db, movie_id)
    if not success:
        raise HTTPException(status_code=404, detail="Movie not found")
    return {"message": "Movie deleted successfully"}
