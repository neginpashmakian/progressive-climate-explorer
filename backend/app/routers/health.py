# =============================================================================
# HEALTH ENDPOINT
# GET /health — used by the frontend to detect whether the backend is online
# and which data is already cached (so the UI can show what's available).
# =============================================================================

from fastapi import APIRouter
from app.services.downloader import list_downloaded
from app.services.aggregator import is_cached
from app.constants import ALL_REGION_IDS, CACHE_SUBDIR_YEARLY

router = APIRouter(tags=["health"])


@router.get("/health")
def health():
    downloaded   = list_downloaded()
    cached       = {r: is_cached(CACHE_SUBDIR_YEARLY, r) for r in ALL_REGION_IDS}
    cached_count = sum(1 for v in cached.values() if v)

    return {
        "status":       "ok",
        "available":    True,
        "downloaded":   downloaded,
        "cached":       cached,
        "ready_regions": [r for r, ok in cached.items() if ok],
        "cache_count":  cached_count,
        "message": (
            "ERA5 data is cached and ready."
            if cached_count > 0
            else "No data cached yet. Use POST /download/trigger or run the aggregator script."
        ),
    }
