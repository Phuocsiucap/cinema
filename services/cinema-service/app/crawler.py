import asyncio
import html
import os
import re
from datetime import date
from typing import Any, Dict, List, Optional, Tuple
import httpx
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Actor, Movie, MovieActor, MovieStatus
from app.schemas import CrawlRequest, CrawlResultResponse, MovieBasicResponse

KKPHIM_BASE = "https://phimapi.com"
OPHIM_CANDIDATES = [
    os.getenv("OPHIM_BASE_URL", "").rstrip("/"),
    "https://ophim1.com",
    "https://ophim17.cc",
    "https://phimapi.com",  # OPhim-compatible fallback if OPhim domains are blocked
]
TMDB_BASE = "https://api.themoviedb.org/3"
TMDB_IMG_POSTER = "https://image.tmdb.org/t/p/w500"
TMDB_IMG_BACKDROP = "https://image.tmdb.org/t/p/original"
TMDB_IMG_PROFILE = "https://image.tmdb.org/t/p/w185"


def _strip_html(raw: Optional[str]) -> str:
    if not raw:
        return ""
    cleaned = re.sub(r"<[^>]+>", " ", raw)
    cleaned = html.unescape(cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def _parse_duration_minutes(raw_time: Any) -> int:
    if isinstance(raw_time, (int, float)) and raw_time > 0:
        return max(45, min(int(raw_time), 300))
    if not raw_time or not isinstance(raw_time, str):
        return 115

    text = raw_time.lower()
    # Handle "1h 45m" or "2 giờ 10 phút"
    hm = re.search(r"(\d+)\s*(?:h|giờ|gio)\s*(\d+)?", text)
    if hm:
        hours = int(hm.group(1))
        mins = int(hm.group(2) or 0)
        total = hours * 60 + mins
        if 40 <= total <= 300:
            return total

    # Ignore "/tập" episodic runtimes < 45 by normalizing theatrical feature length if needed
    m = re.search(r"(\d+)", text)
    if m:
        val = int(m.group(1))
        if 45 <= val <= 300:
            return val
    return 115


def _normalize_cdn_url(url: Optional[str], cdn_base: str = "https://phimimg.com") -> Optional[str]:
    if not url or not isinstance(url, str):
        return None
    url = url.strip()
    if not url:
        return None
    if url.startswith("http://") or url.startswith("https://"):
        return url[:500]
    return f"{cdn_base.rstrip('/')}/{url.lstrip('/')}"[:500]


def _extract_slug(keyword: str) -> str:
    kw = keyword.strip().rstrip("/")
    if "/phim/" in kw:
        kw = kw.split("/phim/")[-1].split("?")[0].strip("/")
    return kw


async def _resolve_ophim_base(client: httpx.AsyncClient, custom_url: Optional[str] = None) -> str:
    candidates = [custom_url.rstrip("/")] if custom_url else []
    candidates.extend([c for c in OPHIM_CANDIDATES if c])
    for base in candidates:
        try:
            resp = await client.get(f"{base}/v1/api/danh-sach/phim-chieu-rap?page=1&limit=1", timeout=6.0)
            if resp.status_code == 200 and "json" in (resp.headers.get("content-type") or "").lower():
                return base
        except Exception:
            continue
    return KKPHIM_BASE


async def _fetch_v1_movies(
    client: httpx.AsyncClient,
    base_url: str,
    category: str,
    page: int,
    limit: int,
    keyword: Optional[str],
    default_status: Optional[MovieStatus],
) -> Tuple[List[Dict[str, Any]], List[str]]:
    errors: List[str] = []
    slugs: List[str] = []
    cdn_base = "https://phimimg.com"

    if keyword and keyword.strip():
        kw = keyword.strip()
        # Check if user pasted a direct movie URL or exact slug without spaces
        if "/phim/" in kw or ("-" in kw and " " not in kw):
            possible_slug = _extract_slug(kw)
            try:
                direct_resp = await client.get(f"{base_url}/phim/{possible_slug}")
                if direct_resp.status_code == 200:
                    djson = direct_resp.json()
                    if djson.get("movie"):
                        slugs = [possible_slug]
            except Exception:
                pass

        if not slugs:
            search_url = f"{base_url}/v1/api/tim-kiem"
            resp = await client.get(search_url, params={"keyword": kw, "limit": limit, "page": page})
            resp.raise_for_status()
            payload = resp.json()
            data = payload.get("data", payload)
            cdn_base = data.get("APP_DOMAIN_CDN_IMAGE") or cdn_base
            items = data.get("items") or []
            slugs = [it.get("slug") for it in items if it.get("slug")][:limit]
    else:
        if category == "phim-moi-cap-nhat":
            list_url = f"{base_url}/danh-sach/phim-moi-cap-nhat"
            resp = await client.get(list_url, params={"page": page})
        else:
            list_url = f"{base_url}/v1/api/danh-sach/{category}"
            resp = await client.get(list_url, params={"page": page, "limit": limit})
        resp.raise_for_status()
        payload = resp.json()
        data = payload.get("data", payload)
        cdn_base = data.get("APP_DOMAIN_CDN_IMAGE") or cdn_base
        items = data.get("items") or []
        slugs = [it.get("slug") for it in items if it.get("slug")][:limit]

    sem = asyncio.Semaphore(6)
    parsed_movies: List[Dict[str, Any]] = []

    async def fetch_detail(slug: str):
        async with sem:
            try:
                r = await client.get(f"{base_url}/phim/{slug}", timeout=15.0)
                if r.status_code != 200:
                    errors.append(f"Không lấy được chi tiết slug '{slug}' (HTTP {r.status_code})")
                    return None
                detail = r.json()
                m = detail.get("movie") or detail.get("data", {}).get("item")
                if not m:
                    return None

                title = (m.get("name") or "").strip()[:200]
                if not title:
                    return None

                origin_name = (m.get("origin_name") or "").strip()
                synopsis = _strip_html(m.get("content")) or title
                short_desc = f"{origin_name} — {synopsis[:220]}..." if origin_name else synopsis[:250]

                categories = [c.get("name", "").strip() for c in (m.get("category") or []) if isinstance(c, dict) and c.get("name")]
                genre = ", ".join(categories)[:195] if categories else "Phim Chiếu Rạp"

                directors = [d.strip() for d in (m.get("director") or []) if isinstance(d, str) and d.strip() and "cập nhật" not in d.lower()]
                director = ", ".join(directors[:2])[:195] if directors else None

                actors = [a.strip() for a in (m.get("actor") or []) if isinstance(a, str) and a.strip() and "cập nhật" not in a.lower()][:8]

                year = m.get("year")
                rel_date = None
                if year and str(year).isdigit():
                    y = int(year)
                    if 1900 <= y <= 2100:
                        rel_date = date(y, 1, 1)

                imdb_score = None
                imdb_obj = m.get("imdb") or {}
                tmdb_obj = m.get("tmdb") or {}
                raw_vote = imdb_obj.get("vote_average") or tmdb_obj.get("vote_average")
                if raw_vote:
                    try:
                        val = round(float(raw_vote), 1)
                        if 0 < val <= 10:
                            imdb_score = val
                    except (TypeError, ValueError):
                        pass

                trailer = (m.get("trailer_url") or "").strip()
                if trailer and not trailer.startswith(("http://", "https://")):
                    trailer = ""

                status_val = default_status
                if not status_val:
                    raw_status = str(m.get("status") or "").lower()
                    ep_cur = str(m.get("episode_current") or "").lower()
                    if "trailer" in raw_status or "trailer" in ep_cur or "sắp" in ep_cur:
                        status_val = MovieStatus.UPCOMING
                    else:
                        status_val = MovieStatus.NOW_SHOWING

                poster_url = _normalize_cdn_url(m.get("poster_url"), cdn_base)
                bg_url = _normalize_cdn_url(m.get("thumb_url"), cdn_base) or poster_url

                return {
                    "slug": slug[:255],
                    "title": title,
                    "synopsis": synopsis[:4000],
                    "description": short_desc[:950],
                    "duration_minutes": _parse_duration_minutes(m.get("time")),
                    "release_date": rel_date,
                    "genre": genre,
                    "rating": "T13",
                    "imdb_rating": imdb_score,
                    "director": director,
                    "trailer_url": trailer[:500] or None,
                    "poster_url": poster_url,
                    "background_url": bg_url,
                    "status": status_val,
                    "cast": [{"name": name[:100], "photo_url": None, "role_name": None} for name in actors],
                }
            except Exception as exc:
                errors.append(f"Lỗi xử lý '{slug}': {str(exc)}")
                return None

    results = await asyncio.gather(*(fetch_detail(s) for s in slugs))
    for item in results:
        if item:
            parsed_movies.append(item)

    return parsed_movies, errors


async def _fetch_tmdb_movies(
    client: httpx.AsyncClient,
    api_key: str,
    category: str,
    page: int,
    limit: int,
    keyword: Optional[str],
    default_status: Optional[MovieStatus],
) -> Tuple[List[Dict[str, Any]], List[str]]:
    errors: List[str] = []
    headers: Dict[str, str] = {}
    base_params: Dict[str, Any] = {}

    clean_key = api_key.strip()
    if clean_key.startswith("eyJ") or len(clean_key) > 60:
        headers["Authorization"] = f"Bearer {clean_key}"
    else:
        base_params["api_key"] = clean_key

    tmdb_cat = category if category in {"now_playing", "upcoming", "popular", "top_rated"} else "now_playing"

    if keyword and keyword.strip():
        list_url = f"{TMDB_BASE}/search/movie"
        params = {**base_params, "query": keyword.strip(), "language": "vi-VN", "page": page}
    else:
        list_url = f"{TMDB_BASE}/movie/{tmdb_cat}"
        params = {**base_params, "language": "vi-VN", "page": page}

    resp = await client.get(list_url, headers=headers, params=params)
    if resp.status_code == 401:
        raise ValueError("TMDB API Key không hợp lệ hoặc đã hết hạn")
    resp.raise_for_status()

    items = (resp.json().get("results") or [])[:limit]
    sem = asyncio.Semaphore(6)
    parsed_movies: List[Dict[str, Any]] = []

    async def fetch_tmdb_detail(movie_id: int):
        async with sem:
            try:
                r = await client.get(
                    f"{TMDB_BASE}/movie/{movie_id}",
                    headers=headers,
                    params={**base_params, "language": "vi-VN", "append_to_response": "credits,videos"},
                )
                if r.status_code != 200:
                    return None
                m = r.json()

                # Fallback to English overview/videos if Vietnamese is missing
                overview = (m.get("overview") or "").strip()
                videos = (m.get("videos") or {}).get("results") or []
                if not overview or not videos:
                    r_en = await client.get(
                        f"{TMDB_BASE}/movie/{movie_id}",
                        headers=headers,
                        params={**base_params, "language": "en-US", "append_to_response": "videos"},
                    )
                    if r_en.status_code == 200:
                        m_en = r_en.json()
                        if not overview:
                            overview = (m_en.get("overview") or "").strip()
                        if not videos:
                            videos = (m_en.get("videos") or {}).get("results") or []

                title = (m.get("title") or m.get("original_title") or "").strip()[:200]
                if not title:
                    return None

                synopsis = overview or title
                genres = [g.get("name", "") for g in (m.get("genres") or []) if g.get("name")]
                genre = ", ".join(genres)[:195] if genres else "Action, Drama"

                rel_date = None
                if m.get("release_date"):
                    try:
                        rel_date = date.fromisoformat(m["release_date"])
                    except ValueError:
                        pass

                trailer_url = None
                for v in videos:
                    if v.get("site") == "YouTube" and v.get("type") in {"Trailer", "Teaser"} and v.get("key"):
                        trailer_url = f"https://www.youtube.com/watch?v={v['key']}"
                        break

                credits = m.get("credits") or {}
                directors = [c.get("name") for c in (credits.get("crew") or []) if c.get("job") == "Director" and c.get("name")]
                director = ", ".join(directors[:2])[:195] if directors else None

                cast_list = []
                for c in (credits.get("cast") or [])[:8]:
                    if c.get("name"):
                        cast_list.append(
                            {
                                "name": c["name"][:100],
                                "role_name": (c.get("character") or "")[:100] or None,
                                "photo_url": f"{TMDB_IMG_PROFILE}{c['profile_path']}" if c.get("profile_path") else None,
                            }
                        )

                status_val = default_status
                if not status_val:
                    status_val = MovieStatus.UPCOMING if tmdb_cat == "upcoming" else MovieStatus.NOW_SHOWING

                vote = m.get("vote_average")
                imdb_rating = round(float(vote), 1) if vote and float(vote) > 0 else None

                poster_url = f"{TMDB_IMG_POSTER}{m['poster_path']}" if m.get("poster_path") else None
                bg_url = f"{TMDB_IMG_BACKDROP}{m['backdrop_path']}" if m.get("backdrop_path") else poster_url

                return {
                    "slug": f"tmdb-{movie_id}",
                    "title": title,
                    "synopsis": synopsis[:4000],
                    "description": (m.get("tagline") or synopsis[:240])[:950],
                    "duration_minutes": _parse_duration_minutes(m.get("runtime") or 115),
                    "release_date": rel_date,
                    "genre": genre,
                    "rating": "PG-13",
                    "imdb_rating": imdb_rating,
                    "director": director,
                    "trailer_url": trailer_url,
                    "poster_url": poster_url,
                    "background_url": bg_url,
                    "status": status_val,
                    "cast": cast_list,
                }
            except Exception as exc:
                errors.append(f"TMDB ID {movie_id}: {str(exc)}")
                return None

    results = await asyncio.gather(*(fetch_tmdb_detail(it["id"]) for it in items if it.get("id")))
    for item in results:
        if item:
            parsed_movies.append(item)

    return parsed_movies, errors


async def crawl_and_upsert_movies(db: AsyncSession, req: CrawlRequest) -> CrawlResultResponse:
    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) CinemaCrawler/2.0"}
    async with httpx.AsyncClient(verify=False, follow_redirects=True, timeout=20.0, headers=headers) as client:
        if req.source == "tmdb":
            api_key = (req.tmdb_api_key or os.getenv("TMDB_API_KEY") or "").strip()
            if not api_key:
                raise ValueError("Vui lòng nhập TMDB API Key (hoặc cấu hình biến môi trường TMDB_API_KEY)")
            crawled_items, errors = await _fetch_tmdb_movies(
                client=client,
                api_key=api_key,
                category=req.category,
                page=req.page,
                limit=req.limit,
                keyword=req.keyword,
                default_status=req.target_status,
            )
            effective_source = "tmdb"
        elif req.source == "ophim":
            base_url = await _resolve_ophim_base(client, req.custom_base_url)
            crawled_items, errors = await _fetch_v1_movies(
                client=client,
                base_url=base_url,
                category=req.category,
                page=req.page,
                limit=req.limit,
                keyword=req.keyword,
                default_status=req.target_status,
            )
            effective_source = f"ophim ({base_url})"
        else:
            base_url = (req.custom_base_url or KKPHIM_BASE).rstrip("/")
            crawled_items, errors = await _fetch_v1_movies(
                client=client,
                base_url=base_url,
                category=req.category,
                page=req.page,
                limit=req.limit,
                keyword=req.keyword,
                default_status=req.target_status,
            )
            effective_source = "kkphim"

    created_count = 0
    updated_count = 0
    skipped_count = 0
    saved_movies: List[MovieBasicResponse] = []

    for item in crawled_items:
        cast_data = item.pop("cast", [])
        slug = item.get("slug")
        title = item["title"]

        # Check existing movie by slug first, then case-insensitive title
        existing_movie: Optional[Movie] = None
        if slug:
            res = await db.execute(select(Movie).filter(Movie.slug == slug))
            existing_movie = res.scalar_one_or_none()
        if not existing_movie:
            res = await db.execute(select(Movie).filter(func.lower(Movie.title) == title.lower()))
            existing_movie = res.scalar_one_or_none()

        if existing_movie:
            for k, v in item.items():
                if v is not None:
                    setattr(existing_movie, k, v)
            movie_obj = existing_movie
            updated_count += 1
        else:
            movie_obj = Movie(**item)
            db.add(movie_obj)
            await db.flush()
            created_count += 1

        # Upsert actors & movie_actors cleanly without duplicates
        if cast_data:
            await db.execute(delete(MovieActor).filter(MovieActor.movie_id == movie_obj.id))
            seen_actor_ids = set()
            for member in cast_data:
                actor_name = member["name"].strip()
                if not actor_name:
                    continue
                actor_res = await db.execute(
                    select(Actor).filter(func.lower(Actor.name) == actor_name.lower()).limit(1)
                )
                actor_obj = actor_res.scalars().first()
                if not actor_obj:
                    actor_obj = Actor(name=actor_name, photo_url=member.get("photo_url"))
                    db.add(actor_obj)
                    await db.flush()
                elif member.get("photo_url") and not actor_obj.photo_url:
                    actor_obj.photo_url = member["photo_url"]

                if actor_obj.id not in seen_actor_ids:
                    seen_actor_ids.add(actor_obj.id)
                    db.add(
                        MovieActor(
                            movie_id=movie_obj.id,
                            actor_id=actor_obj.id,
                            role_name=member.get("role_name"),
                        )
                    )

        await db.flush()
        saved_movies.append(MovieBasicResponse.model_validate(movie_obj))

    await db.commit()

    return CrawlResultResponse(
        source=effective_source,
        created_count=created_count,
        updated_count=updated_count,
        skipped_count=skipped_count,
        movies=saved_movies,
        errors=errors,
    )
