# =============================================================================
# STREAM ROUTER — SSE endpoints for progressive data delivery
#
# Endpoints:
#   GET /stream/yearly   — streams yearly records for all regions
#   GET /stream/monthly  — streams monthly records for one region
#   GET /stream/daily    — streams daily records for one region × variable
#
# All endpoints use StreamingResponse with media_type "text/event-stream",
# which is the standard HTTP mechanism for Server-Sent Events (SSE).
#
# The frontend consumes these with the browser EventSource API (or a polyfill).
#
# Thesis mapping: this is the real implementation of the "progressive data
# retrieval" layer described in the thesis.  The SSE protocol means the
# browser receives data incrementally, exactly as the mock scheduler simulated.
# =============================================================================

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse

from app.services.streamer import stream_yearly, stream_monthly, stream_daily
from app.constants import ALL_REGION_IDS, ALL_VARIABLE_IDS

router = APIRouter(prefix="/stream", tags=["stream"])

SSE_HEADERS = {
    "Cache-Control":               "no-cache",
    "X-Accel-Buffering":           "no",    # disable nginx buffering
    "Access-Control-Allow-Origin": "*",
}


@router.get("/yearly")
async def yearly_stream(
    regions:    list[str] = Query(default=None, description="Filter to these regions"),
    variables:  list[str] = Query(default=None, description="Filter to these variables"),
    year_start: int        = Query(default=None, ge=1900),
    year_end:   int        = Query(default=None, le=2100),
):
    """
    SSE stream of yearly records.
    On first load this is the "overview" level — data arrives in a few chunks
    so the frontend can show something immediately.
    """
    return StreamingResponse(
        stream_yearly(regions, variables, year_start, year_end),
        media_type="text/event-stream",
        headers=SSE_HEADERS,
    )


@router.get("/monthly")
async def monthly_stream(
    region:     str        = Query(..., description="One of the six macro-regions"),
    variables:  list[str]  = Query(default=None),
    year_start: int        = Query(default=None, ge=1900),
    year_end:   int        = Query(default=None, le=2100),
):
    """
    SSE stream of monthly records for a specific region.
    Triggered when the user selects a region in the UI (progressive refinement).
    """
    return StreamingResponse(
        stream_monthly(region, variables, year_start, year_end),
        media_type="text/event-stream",
        headers=SSE_HEADERS,
    )


@router.get("/daily")
async def daily_stream(
    region:   str = Query(...),
    variable: str = Query(...),
    year:     int = Query(default=None, ge=1900, le=2100),
    month:    int = Query(default=None, ge=1, le=12),
):
    """
    SSE stream of daily records for one region × variable.
    Triggered when the user drills down to the finest resolution.
    """
    return StreamingResponse(
        stream_daily(region, variable, year, month),
        media_type="text/event-stream",
        headers=SSE_HEADERS,
    )
