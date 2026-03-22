# =============================================================================
# ERA5 PROCESSOR
# Opens raw NetCDF files with xarray and computes yearly, monthly, and
# daily aggregates per region × variable.
#
# Aggregation pipeline:
#   1. Load NetCDF file (one file = one region × one year, all variables)
#   2. Convert units (K → °C, Pa → hPa, m/s, mm/day, % RH)
#   3. Compute daily means from 6-hourly data
#   4. Spatially average over the region bounding box (area-weighted)
#   5. Compute monthly aggregates (mean, min, max, stddev per month)
#   6. Compute yearly aggregates
#   7. Compute anomalies relative to the 1991-2020 baseline
#   8. Compute linear trend slopes (for yearly records)
#
# Output: three pandas DataFrames — yearly, monthly, daily — in the exact
# schema required by the Pydantic models and TypeScript types.
# =============================================================================

from __future__ import annotations

import logging
from pathlib import Path

import numpy as np
import pandas as pd
import xarray as xr
from scipy import stats

from app.constants import (
    NETCDF_SHORT_NAMES,
    ALL_VARIABLE_IDS,
    BASELINE_START,
    BASELINE_END,
    REGIONS,
)
from app.services.regions import lat_lon_mask

logger = logging.getLogger(__name__)

# ── Unit conversion ───────────────────────────────────────────────────────────

def _convert_units(ds: xr.Dataset) -> xr.Dataset:
    """
    Convert raw ERA5 units to display-friendly units.
    Works in-place on the dataset (returns same object for chaining).
    """
    ds = ds.copy()

    # Temperature: Kelvin → Celsius
    if "t2m" in ds:
        ds["t2m"] = ds["t2m"] - 273.15
        ds["t2m"].attrs["units"] = "°C"

    if "d2m" in ds:
        ds["d2m"] = ds["d2m"] - 273.15    # dewpoint, also K → °C
        ds["d2m"].attrs["units"] = "°C"

    # Precipitation: m per 6h → mm per day
    if "tp" in ds:
        ds["tp"] = ds["tp"] * 1000 * 4    # ×1000 (m→mm) × 4 (6h→day)
        ds["tp"] = ds["tp"].clip(min=0)   # ERA5 can have tiny negative values
        ds["tp"].attrs["units"] = "mm/day"

    # Pressure: Pa → hPa
    if "msl" in ds:
        ds["msl"] = ds["msl"] / 100.0
        ds["msl"].attrs["units"] = "hPa"

    # Wind speed: derive magnitude from u and v components
    if "u10" in ds and "v10" in ds:
        ds["ws10"] = np.sqrt(ds["u10"] ** 2 + ds["v10"] ** 2)
        ds["ws10"].attrs["units"] = "m/s"
        ds["ws10"].attrs["long_name"] = "10m wind speed"

    return ds


def _compute_rh(ds: xr.Dataset) -> xr.Dataset:
    """
    Approximate relative humidity from 2m temperature and 2m dewpoint.
    Uses the Magnus formula.  RH = exp(17.625 * Td / (243.04 + Td)) /
                                   exp(17.625 * T  / (243.04 + T)) × 100
    Both T and Td should already be in Celsius when this is called.
    """
    if "t2m" not in ds or "d2m" not in ds:
        return ds

    T  = ds["t2m"]
    Td = ds["d2m"]
    rh = 100 * np.exp(17.625 * Td / (243.04 + Td)) / np.exp(17.625 * T / (243.04 + T))
    ds = ds.copy()
    ds["rh"] = rh.clip(0, 100)
    ds["rh"].attrs["units"] = "%"
    ds["rh"].attrs["long_name"] = "Relative humidity"
    return ds


# ── Spatial averaging ─────────────────────────────────────────────────────────

def _spatial_mean(da: xr.DataArray) -> xr.DataArray:
    """
    Area-weighted spatial mean over latitude and longitude.
    Weights each grid cell by cos(latitude) to approximate equal-area averaging.
    """
    weights = np.cos(np.deg2rad(da.latitude))
    weights.name = "weights"
    return da.weighted(weights).mean(dim=["latitude", "longitude"])


# ── Variable extraction ───────────────────────────────────────────────────────

# Maps our internal variable IDs to the xarray variable names after unit conversion
_XARRAY_VAR_MAP: dict[str, str] = {
    "temperature":   "t2m",
    "precipitation": "tp",
    "humidity":      "rh",
    "wind_speed":    "ws10",
    "pressure":      "msl",
}


def _extract_variable(ds: xr.Dataset, variable_id: str) -> xr.DataArray | None:
    """Returns the xarray DataArray for a given internal variable ID."""
    xr_name = _XARRAY_VAR_MAP.get(variable_id)
    if xr_name is None or xr_name not in ds:
        return None
    return ds[xr_name]


# ── Main aggregation functions ────────────────────────────────────────────────

def process_netcdf(
    nc_path: Path,
    region_id: str,
    year: int,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """
    Process one raw NetCDF file and return (yearly_df, monthly_df, daily_df).
    Each row in the DataFrames matches the corresponding Pydantic model.

    Parameters
    ----------
    nc_path   : Path to the ERA5 NetCDF file for this region × year
    region_id : One of ALL_REGION_IDS
    year      : The calendar year covered by this file
    """
    logger.info(f"Processing {nc_path.name} → {region_id} / {year}")

    # ── 1. Load & convert ─────────────────────────────────────────────────────
    ds = xr.open_dataset(nc_path, engine="netcdf4")
    ds = _convert_units(ds)
    ds = _compute_rh(ds)

    # ── 2. Compute daily means from 6-hourly data ─────────────────────────────
    # ERA5 has a 'valid_time' or 'time' coordinate with 6h steps
    time_dim = "valid_time" if "valid_time" in ds.coords else "time"
    ds_daily = ds.resample({time_dim: "1D"}).mean()

    # Rename coordinate to 'time' for uniform access
    if time_dim != "time":
        ds_daily = ds_daily.rename({time_dim: "time"})

    # ── 3. Spatial average over region bounding box ───────────────────────────
    # (Data was already downloaded clipped to the bbox, so a full spatial mean
    #  of all grid cells in the file is equivalent to the region average.)

    daily_rows: list[dict] = []
    monthly_rows: list[dict] = []

    for variable_id in ALL_VARIABLE_IDS:
        da_daily = _extract_variable(ds_daily, variable_id)
        if da_daily is None:
            logger.warning(f"Variable {variable_id} not found in {nc_path.name}")
            continue

        # Spatial mean → 1-D time series (one value per day)
        ts_daily: xr.DataArray = _spatial_mean(da_daily)

        # Convert to pandas Series with DatetimeIndex
        ts_pd = ts_daily.to_series()
        ts_pd.index = pd.DatetimeIndex(ts_pd.index)
        ts_pd = ts_pd[ts_pd.index.year == year]   # guard against off-year data

        # Build daily rows
        for date_idx, value in ts_pd.items():
            date_obj = pd.Timestamp(date_idx)
            daily_rows.append({
                "date":     date_obj.strftime("%Y-%m-%d"),
                "year":     date_obj.year,
                "month":    date_obj.month,
                "day":      date_obj.day,
                "region":   region_id,
                "variable": variable_id,
                "value":    round(float(value), 3),
                "anomaly":  0.0,   # filled in after baseline computation
            })

        # Monthly aggregates from the daily series
        monthly_grp = ts_pd.groupby(ts_pd.index.month)
        for month, grp in monthly_grp:
            monthly_rows.append({
                "year":     year,
                "month":    int(month),
                "region":   region_id,
                "variable": variable_id,
                "mean":     round(float(grp.mean()), 3),
                "min":      round(float(grp.min()),  3),
                "max":      round(float(grp.max()),  3),
                "stddev":   round(float(grp.std(ddof=1)), 4),
                "anomaly":  0.0,
            })

    daily_df   = pd.DataFrame(daily_rows)
    monthly_df = pd.DataFrame(monthly_rows)

    # Yearly aggregates from monthly data (avoids end-of-month biases)
    yearly_rows: list[dict] = []
    if not monthly_df.empty:
        for variable_id in ALL_VARIABLE_IDS:
            vm = monthly_df[monthly_df["variable"] == variable_id]
            if vm.empty:
                continue
            yearly_rows.append({
                "year":     year,
                "region":   region_id,
                "variable": variable_id,
                "mean":     round(float(vm["mean"].mean()), 3),
                "min":      round(float(vm["min"].min()),   3),
                "max":      round(float(vm["max"].max()),   3),
                "stddev":   round(float(vm["mean"].std(ddof=1)), 4),
                "trend":    0.0,   # computed across multiple years in aggregator
                "anomaly":  0.0,   # computed against baseline in aggregator
            })

    yearly_df = pd.DataFrame(yearly_rows)
    ds.close()

    return yearly_df, monthly_df, daily_df


def compute_anomalies_and_trends(
    yearly_df:  pd.DataFrame,
    monthly_df: pd.DataFrame,
    daily_df:   pd.DataFrame,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """
    Fill in the `anomaly` column using the 1991-2020 climatological baseline
    and compute linear trend slopes (units/decade) for yearly records.

    Must be called after ALL years have been processed (so the baseline
    period is fully available).
    """
    for variable_id in ALL_VARIABLE_IDS:

        # ── Yearly anomaly & trend ────────────────────────────────────────────
        ym = yearly_df[yearly_df["variable"] == variable_id].copy()
        if ym.empty:
            continue

        # Baseline mean per region (1991-2020)
        for region_id in ym["region"].unique():
            mask_yr = (
                (yearly_df["variable"] == variable_id) &
                (yearly_df["region"]   == region_id)
            )
            baseline_mask = mask_yr & yearly_df["year"].between(BASELINE_START, BASELINE_END)
            baseline_mean = yearly_df.loc[baseline_mask, "mean"].mean()

            # Anomaly
            yearly_df.loc[mask_yr, "anomaly"] = round(
                (yearly_df.loc[mask_yr, "mean"] - baseline_mean), 3
            )

            # Linear trend (OLS) in units/decade
            yr_data = yearly_df.loc[mask_yr].sort_values("year")
            if len(yr_data) > 2:
                slope, *_ = stats.linregress(yr_data["year"], yr_data["mean"])
                yearly_df.loc[mask_yr, "trend"] = round(float(slope * 10), 4)

            # Monthly anomaly — subtract monthly climatological mean per month
            for month in range(1, 13):
                mask_mo = (
                    (monthly_df["variable"] == variable_id) &
                    (monthly_df["region"]   == region_id) &
                    (monthly_df["month"]    == month)
                )
                bl_mo = mask_mo & monthly_df["year"].between(BASELINE_START, BASELINE_END)
                if monthly_df.loc[bl_mo].empty:
                    continue
                clim_mean = monthly_df.loc[bl_mo, "mean"].mean()
                monthly_df.loc[mask_mo, "anomaly"] = round(
                    (monthly_df.loc[mask_mo, "mean"] - clim_mean), 3
                )

            # Daily anomaly — subtract monthly climatological mean for same month
            for month in range(1, 13):
                mask_d = (
                    (daily_df["variable"] == variable_id) &
                    (daily_df["region"]   == region_id) &
                    (daily_df["month"]    == month)
                )
                bl_mo = (
                    (monthly_df["variable"] == variable_id) &
                    (monthly_df["region"]   == region_id) &
                    (monthly_df["month"]    == month) &
                    monthly_df["year"].between(BASELINE_START, BASELINE_END)
                )
                if daily_df.loc[mask_d].empty or monthly_df.loc[bl_mo].empty:
                    continue
                clim_mean = monthly_df.loc[bl_mo, "mean"].mean()
                daily_df.loc[mask_d, "anomaly"] = round(
                    (daily_df.loc[mask_d, "value"] - clim_mean), 3
                )

    return yearly_df, monthly_df, daily_df
