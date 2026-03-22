# =============================================================================
# SSE STREAMER
# Async generator that reads Parquet cache files and yields Server-Sent Events.
#
# SSE wire format (each event):
#   data: {"granularity":"yearly","region":"europe","variable":"temperature",
#          "records":[...], "completeness":0.5, "is_last":false}\n\n
#
# This format is consumed by the EventSource API in the browser, which the
# frontend hook parses and dispatches to Zustand exactly as the mock scheduler.
#
# Progressive behaviour:
#   • Data is split into N chunks (configurable rows per chunk).
#   • Each chunk is separated by a configurable delay.
#   • A heartbeat comment (": heartbeat\n\n") is sent between chunks so
#     the browser connection doesn't time out on slow streams.
# =============================================================================

from __future__ import annotations

import asyncio
import json
import logging
from typing import AsyncGenerator

import pandas as pd

from app.config import settings
from app.constants import ALL_REGION_IDS, ALL_VARIABLE_IDS
from app.services.aggregator import load_cache

logger = logging.getLogger(__name__)

# ── SSE helpers ───────────────────────────────────────────────────────────────

def _sse_event(data: dict) -> str:
    """Format a dict as a single SSE event string."""
    return f"data: {json.dumps(data)}\n\n"

def _sse_comment() -> str:
    """Heartbeat comment — keeps the connection alive without triggering onmessage."""
    return ": heartbeat\n\n"

def _sse_done() -> str:
    """Final event signalling the stream is complete."""
    return "data: {\"type\": \"done\"}\n\n"


# ── Yearly stream ─────────────────────────────────────────────────────────────

async def stream_yearly(
    regions:    list[str] | None = None,
    variables:  list[str] | None = None,
    year_start: int | None = None,
    year_end:   int | None = None,
) -> AsyncGenerator[str, None]:
    """
    Yields SSE events containing YearlyRecord batches for all requested
    region × variable combinations.

    The records are streamed progressively — chunk_rows rows per event,
    separated by sse_chunk_delay_yearly seconds.
    """
    df = load_cache("yearly")
    if df.empty:
        yield _sse_event({"type": "error", "message": "No yearly data in cache. Run the aggregator first."})
        return

    df = _filter_df(df, regions, variables, year_start, year_end)
    if df.empty:
        yield _sse_event({"type": "error", "message": "No records match the query."})
        return

    chunk_rows = settings.sse_chunk_rows_yearly
    delay      = settings.sse_chunk_delay_yearly

    async for event in _chunk_and_stream(df, "yearly", chunk_rows, delay):
        yield event


# ── Monthly stream ────────────────────────────────────────────────────────────

async def stream_monthly(
    region:     str | None = None,
    variables:  list[str] | None = None,
    year_start: int | None = None,
    year_end:   int | None = None,
) -> AsyncGenerator[str, None]:
    """Streams MonthlyRecord batches for the requested region."""
    df = load_cache("monthly", region)
    if df.empty:
        yield _sse_event({
            "type": "error",
            "message": f"No monthly cache for region '{region}'. Download and aggregate first."
        })
        return

    df = _filter_df(df, [region] if region else None, variables, year_start, year_end)

    chunk_rows = settings.sse_chunk_rows_monthly
    delay      = settings.sse_chunk_delay_monthly

    async for event in _chunk_and_stream(df, "monthly", chunk_rows, delay):
        yield event


# ── Daily stream ──────────────────────────────────────────────────────────────

async def stream_daily(
    region:   str,
    variable: str,
    year:     int | None = None,
    month:    int | None = None,
) -> AsyncGenerator[str, None]:
    """Streams DailyRecord batches for one region × variable combination."""
    df = load_cache("daily", region)
    if df.empty:
        yield _sse_event({
            "type": "error",
            "message": f"No daily cache for region '{region}'."
        })
        return

    df = df[df["variable"] == variable]
    if year  is not None: df = df[df["year"]  == year]
    if month is not None: df = df[df["month"] == month]

    if df.empty:
        yield _sse_event({"type": "error", "message": "No daily records match query."})
        return

    chunk_rows = settings.sse_chunk_rows_daily
    delay      = settings.sse_chunk_delay_daily

    async for event in _chunk_and_stream(df, "daily", chunk_rows, delay):
        yield event


# ── Internal chunking logic ───────────────────────────────────────────────────

async def _chunk_and_stream(
    df:          pd.DataFrame,
    granularity: str,
    chunk_rows:  int,
    delay:       float,
) -> AsyncGenerator[str, None]:
    """
    Splits df into chunks of chunk_rows rows, yields each as an SSE event,
    and sleeps delay seconds between chunks (simulates progressive delivery).
    """
    total = len(df)
    # Meta event tells the frontend how many records to expect
    yield _sse_event({
        "type":          "meta",
        "granularity":   granularity,
        "total_records": total,
    })

    chunks = [df.iloc[i:i + chunk_rows] for i in range(0, total, chunk_rows)]
    num_chunks = len(chunks)

    for idx, chunk in enumerate(chunks):
        is_last     = idx == num_chunks - 1
        completeness = (idx + 1) / num_chunks

        # Determine region / variable from the chunk (may be mixed for yearly)
        region_val   = chunk["region"].iloc[0]   if "region"   in chunk.columns else None
        variable_val = chunk["variable"].iloc[0] if "variable" in chunk.columns else None

        records = _df_to_records(chunk, granularity)

        yield _sse_event({
            "granularity":  granularity,
            "region":       region_val,
            "variable":     variable_val,
            "records":      records,
            "completeness": round(completeness, 3),
            "is_last":      is_last,
        })

        if not is_last and delay > 0:
            yield _sse_comment()
            await asyncio.sleep(delay)

    yield _sse_done()


def _df_to_records(df: pd.DataFrame, granularity: str) -> list[dict]:
    """Convert a DataFrame chunk to a list of dicts matching the record models."""
    # Replace NaN with 0 for JSON serialisation safety
    df = df.fillna(0)

    if granularity == "daily":
        cols = ["date", "year", "month", "day", "region", "variable", "value", "anomaly"]
    elif granularity == "monthly":
        cols = ["year", "month", "region", "variable", "mean", "min", "max", "stddev", "anomaly"]
    else:
        cols = ["year", "region", "variable", "mean", "min", "max", "stddev", "trend", "anomaly"]

    existing_cols = [c for c in cols if c in df.columns]
    return df[existing_cols].to_dict(orient="records")


def _filter_df(
    df:         pd.DataFrame,
    regions:    list[str] | None,
    variables:  list[str] | None,
    year_start: int | None,
    year_end:   int | None,
) -> pd.DataFrame:
    if regions  and "region"   in df.columns: df = df[df["region"].isin(regions)]
    if variables and "variable" in df.columns: df = df[df["variable"].isin(variables)]
    if year_start and "year"   in df.columns: df = df[df["year"] >= year_start]
    if year_end   and "year"   in df.columns: df = df[df["year"] <= year_end]
    return df
