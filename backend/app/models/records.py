# =============================================================================
# PYDANTIC MODELS — Mirror the TypeScript types exactly.
# Field names and types must match src/types/index.ts for seamless integration.
# =============================================================================

from __future__ import annotations
from typing import Literal
from pydantic import BaseModel, Field


# ── Climate variable and region identifiers (match TypeScript union types) ───

ClimateVariableId = Literal[
    "temperature", "precipitation", "humidity", "wind_speed", "pressure"
]
RegionId = Literal[
    "europe", "north_america", "south_america", "asia", "africa", "australia"
]
Granularity = Literal["yearly", "monthly", "daily"]


# ── Record models ─────────────────────────────────────────────────────────────

class YearlyRecord(BaseModel):
    year:     int
    region:   RegionId
    variable: ClimateVariableId
    mean:     float
    min:      float
    max:      float
    stddev:   float
    trend:    float   # units/decade, linear OLS slope
    anomaly:  float   # departure from 1991-2020 baseline


class MonthlyRecord(BaseModel):
    year:     int
    month:    int     # 1–12
    region:   RegionId
    variable: ClimateVariableId
    mean:     float
    min:      float
    max:      float
    stddev:   float
    anomaly:  float


class DailyRecord(BaseModel):
    date:     str     # ISO date "YYYY-MM-DD"
    year:     int
    month:    int
    day:      int
    region:   RegionId
    variable: ClimateVariableId
    value:    float
    anomaly:  float


# ── SSE event wrapper ─────────────────────────────────────────────────────────

class SSEChunk(BaseModel):
    """Wraps a list of records in the SSE event body."""
    granularity:  Granularity
    region:       RegionId
    variable:     ClimateVariableId
    records:      list[YearlyRecord] | list[MonthlyRecord] | list[DailyRecord]
    completeness: float = Field(ge=0.0, le=1.0)
    is_last:      bool


class SSEMeta(BaseModel):
    """First event sent at the start of every stream."""
    total_records: int
    granularity:   Granularity
    region:        RegionId | None
    variable:      ClimateVariableId | None
