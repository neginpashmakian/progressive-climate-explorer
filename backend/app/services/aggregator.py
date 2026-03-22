# =============================================================================
# AGGREGATOR
# Orchestrates the full pipeline:
#   downloaded NetCDF files → processed DataFrames → Parquet cache files
#
# The Parquet cache means:
#   • Re-processing is skipped if the cache already exists.
#   • The streamer reads directly from Parquet (fast, columnar, filterable).
#   • The browser never waits for xarray processing at request time.
#
# Run this script once after downloading ERA5 data:
#   python -m app.services.aggregator
# =============================================================================

from __future__ import annotations

import logging
from pathlib import Path

import pandas as pd

from app.constants import (
    ALL_REGION_IDS,
    ALL_VARIABLE_IDS,
    DATA_START_YEAR,
    DATA_END_YEAR,
    CACHE_SUBDIR_YEARLY,
    CACHE_SUBDIR_MONTHLY,
    CACHE_SUBDIR_DAILY,
)
from app.config import settings
from app.services.downloader import raw_file_path, is_downloaded
from app.services.processor import process_netcdf, compute_anomalies_and_trends

logger = logging.getLogger(__name__)


def cache_path(granularity: str, region_id: str, variable_id: str | None = None) -> Path:
    """Returns the Parquet cache file path for a given granularity/region/variable."""
    subdir = settings.data_cache_dir / granularity
    if variable_id:
        return subdir / f"{region_id}_{variable_id}.parquet"
    return subdir / f"{region_id}.parquet"


def is_cached(granularity: str, region_id: str) -> bool:
    """True if the Parquet cache exists for a region (all variables)."""
    p = cache_path(granularity, region_id)
    return p.exists()


def load_cache(granularity: str, region_id: str | None = None) -> pd.DataFrame:
    """
    Load cached Parquet data.
    If region_id is None, concatenates all regions.
    """
    subdir = settings.data_cache_dir / granularity
    if region_id:
        p = cache_path(granularity, region_id)
        if not p.exists():
            return pd.DataFrame()
        return pd.read_parquet(p)

    dfs = []
    for rid in ALL_REGION_IDS:
        p = cache_path(granularity, rid)
        if p.exists():
            dfs.append(pd.read_parquet(p))
    return pd.concat(dfs, ignore_index=True) if dfs else pd.DataFrame()


def build_cache_for_region(region_id: str, force: bool = False) -> bool:
    """
    Processes all downloaded years for a region and writes Parquet caches.
    Returns True if any data was written, False if no downloads exist.

    Parameters
    ----------
    region_id : Target region
    force     : Re-process even if cache already exists
    """
    if not force and is_cached(CACHE_SUBDIR_YEARLY, region_id):
        logger.info(f"Cache already exists for {region_id}, skipping.")
        return True

    all_yearly:  list[pd.DataFrame] = []
    all_monthly: list[pd.DataFrame] = []
    all_daily:   list[pd.DataFrame] = []

    for year in range(DATA_START_YEAR, DATA_END_YEAR + 1):
        if not is_downloaded(region_id, year):
            logger.debug(f"Not downloaded: {region_id}/{year}")
            continue

        nc_path = raw_file_path(region_id, year)
        try:
            yr_df, mo_df, da_df = process_netcdf(nc_path, region_id, year)
            all_yearly.append(yr_df)
            all_monthly.append(mo_df)
            all_daily.append(da_df)
        except Exception as exc:
            logger.error(f"Failed to process {nc_path}: {exc}")
            continue

    if not all_yearly:
        logger.warning(f"No data available for {region_id}")
        return False

    yearly_df  = pd.concat(all_yearly,  ignore_index=True)
    monthly_df = pd.concat(all_monthly, ignore_index=True)
    daily_df   = pd.concat(all_daily,   ignore_index=True)

    # Compute anomalies and trends across the full time series
    yearly_df, monthly_df, daily_df = compute_anomalies_and_trends(
        yearly_df, monthly_df, daily_df
    )

    # Write Parquet files
    settings.ensure_dirs()
    cache_path(CACHE_SUBDIR_YEARLY,  region_id).parent.mkdir(parents=True, exist_ok=True)
    cache_path(CACHE_SUBDIR_MONTHLY, region_id).parent.mkdir(parents=True, exist_ok=True)
    cache_path(CACHE_SUBDIR_DAILY,   region_id).parent.mkdir(parents=True, exist_ok=True)

    yearly_df.to_parquet( cache_path(CACHE_SUBDIR_YEARLY,  region_id), index=False)
    monthly_df.to_parquet(cache_path(CACHE_SUBDIR_MONTHLY, region_id), index=False)
    daily_df.to_parquet(  cache_path(CACHE_SUBDIR_DAILY,   region_id), index=False)

    logger.info(
        f"Cache written for {region_id}: "
        f"{len(yearly_df)} yearly, {len(monthly_df)} monthly, {len(daily_df)} daily rows"
    )
    return True


def build_all_caches(force: bool = False) -> None:
    """Process all regions. Called from CLI or startup."""
    settings.ensure_dirs()
    for region_id in ALL_REGION_IDS:
        build_cache_for_region(region_id, force=force)


# ── CLI entry point ───────────────────────────────────────────────────────────

if __name__ == "__main__":
    import argparse, sys
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    parser = argparse.ArgumentParser(description="Build Parquet cache from downloaded ERA5 data")
    parser.add_argument("--region", choices=ALL_REGION_IDS, help="Process one region only")
    parser.add_argument("--force", action="store_true", help="Re-process even if cache exists")
    args = parser.parse_args()

    if args.region:
        ok = build_cache_for_region(args.region, force=args.force)
        sys.exit(0 if ok else 1)
    else:
        build_all_caches(force=args.force)
