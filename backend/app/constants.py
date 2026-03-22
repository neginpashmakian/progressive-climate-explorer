# =============================================================================
# CONSTANTS — Single source of truth for the data domain
# Changing values here propagates to the downloader, processor, and streamer.
# =============================================================================

from typing import Final

# ── Temporal extent ─────────────────────────────────────────────────────────
DATA_START_YEAR: Final[int] = 1990
DATA_END_YEAR:   Final[int] = 2023
BASELINE_START:  Final[int] = 1991
BASELINE_END:    Final[int] = 2020

# ── Spatial resolution ───────────────────────────────────────────────────────
GRID_RESOLUTION: Final[float] = 1.0   # degrees (1° ERA5 is ~111 km)

# ── ERA5 variable mapping ────────────────────────────────────────────────────
# Maps our internal variable IDs to ERA5 short names used in cdsapi requests

ERA5_VARIABLES: Final[dict[str, str]] = {
    "temperature":   "2m_temperature",
    "precipitation": "total_precipitation",
    "humidity":      "2m_dewpoint_temperature",   # proxy; converted to relative humidity
    "wind_speed":    "10m_wind_speed",             # derived from u+v below
    "pressure":      "mean_sea_level_pressure",
}

# ERA5 variables that are actually requested (some map to multiple ERA5 fields)
ERA5_REQUEST_VARIABLES: Final[list[str]] = [
    "2m_temperature",
    "total_precipitation",
    "2m_dewpoint_temperature",
    "10m_u_component_of_wind",
    "10m_v_component_of_wind",
    "mean_sea_level_pressure",
]

# ERA5 NetCDF short names (for xarray coordinate access)
NETCDF_SHORT_NAMES: Final[dict[str, str]] = {
    "2m_temperature":              "t2m",
    "total_precipitation":         "tp",
    "2m_dewpoint_temperature":     "d2m",
    "10m_u_component_of_wind":     "u10",
    "10m_v_component_of_wind":     "v10",
    "mean_sea_level_pressure":     "msl",
}

# Our internal variable IDs (matches TypeScript ClimateVariableId)
ALL_VARIABLE_IDS: Final[list[str]] = [
    "temperature",
    "precipitation",
    "humidity",
    "wind_speed",
    "pressure",
]

# ── Regions ──────────────────────────────────────────────────────────────────
# Bounding boxes [lat_north, lon_west, lat_south, lon_east]
# Format matches the cdsapi "area" parameter: [N, W, S, E]
REGIONS: Final[dict[str, dict]] = {
    "europe": {
        "label": "Europe",
        "bbox":  [72, -25, 34, 45],   # N, W, S, E
    },
    "north_america": {
        "label": "North America",
        "bbox":  [72, -170, 15, -50],
    },
    "south_america": {
        "label": "South America",
        "bbox":  [15, -82, -56, -34],
    },
    "asia": {
        "label": "Asia",
        "bbox":  [80, 25, 0, 180],
    },
    "africa": {
        "label": "Africa",
        "bbox":  [38, -20, -35, 55],
    },
    "australia": {
        "label": "Australia",
        "bbox":  [-10, 110, -45, 155],
    },
}

ALL_REGION_IDS: Final[list[str]] = list(REGIONS.keys())

# ── Granularity labels ───────────────────────────────────────────────────────
GRANULARITY_ORDER: Final[list[str]] = ["yearly", "monthly", "daily"]

# ── Parquet cache sub-directories ───────────────────────────────────────────
CACHE_SUBDIR_YEARLY:  Final[str] = "yearly"
CACHE_SUBDIR_MONTHLY: Final[str] = "monthly"
CACHE_SUBDIR_DAILY:   Final[str] = "daily"
