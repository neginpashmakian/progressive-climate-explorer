# =============================================================================
# DOWNLOAD ROUTER
# POST /download/trigger  — enqueue background ERA5 download + aggregation
# GET  /download/status   — live progress of all region × year downloads
# =============================================================================

import asyncio
import logging
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query
from pydantic import BaseModel

from app.constants import ALL_REGION_IDS, DATA_START_YEAR, DATA_END_YEAR
from app.services.downloader import download_region_year_async, get_status
from app.services.aggregator import build_cache_for_region

logger  = logging.getLogger(__name__)
router  = APIRouter(prefix="/download", tags=["download"])


class DownloadRequest(BaseModel):
    regions:    list[str]  = ALL_REGION_IDS
    year_start: int        = DATA_START_YEAR
    year_end:   int        = DATA_END_YEAR


@router.post("/trigger")
async def trigger_download(req: DownloadRequest, background_tasks: BackgroundTasks):
    """
    Enqueue a background job to download ERA5 for the requested regions/years
    and then build the Parquet cache.
    """
    unknown = [r for r in req.regions if r not in ALL_REGION_IDS]
    if unknown:
        raise HTTPException(400, f"Unknown region IDs: {unknown}")

    background_tasks.add_task(_download_and_cache, req.regions, req.year_start, req.year_end)

    return {
        "status":  "accepted",
        "message": f"Downloading {len(req.regions)} region(s) × {req.year_end - req.year_start + 1} year(s)",
        "regions": req.regions,
        "years":   list(range(req.year_start, req.year_end + 1)),
    }


@router.get("/status")
def download_status():
    """Returns current download progress for all regions and years."""
    return {
        "status": get_status(),
    }


# ── Background task ───────────────────────────────────────────────────────────

async def _download_and_cache(regions: list[str], year_start: int, year_end: int) -> None:
    for region_id in regions:
        for year in range(year_start, year_end + 1):
            try:
                await download_region_year_async(region_id, year)
            except Exception as exc:
                logger.error(f"Download failed {region_id}/{year}: {exc}")
                continue

        # Build Parquet cache for this region after all years are downloaded
        try:
            build_cache_for_region(region_id, force=True)
        except Exception as exc:
            logger.error(f"Cache build failed for {region_id}: {exc}")
