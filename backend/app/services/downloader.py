# =============================================================================
# ERA5 DOWNLOADER
# Wraps cdsapi.Client to download ERA5 single-level reanalysis data.
#
# Download strategy:
#   • One NetCDF file per year per region (manageable file sizes).
#   • Uses area subsetting so only the region bounding box is downloaded,
#     drastically reducing file size vs. global downloads.
#   • Tracks progress in a shared dict so the /download/status endpoint
#     can report live progress without database overhead.
#
# Typical file size: ~50–200 MB per region per year at 1° resolution.
# Full dataset (6 regions × 34 years): ~10–40 GB depending on variables.
#
# Usage:
#   python -m app.services.downloader --region europe --year 2020
#   (or call download_region_year() from the FastAPI background task)
# =============================================================================

from __future__ import annotations

import asyncio
import logging
import zipfile
from pathlib import Path
from typing import Any

from app.constants import (
    ERA5_REQUEST_VARIABLES,
    GRID_RESOLUTION,
    REGIONS,
    ALL_REGION_IDS,
    DATA_START_YEAR,
    DATA_END_YEAR,
)
from app.config import settings

logger = logging.getLogger(__name__)

# Shared state for download progress (region → year → status)
_download_status: dict[str, dict[int, str]] = {
    region: {} for region in ALL_REGION_IDS
}


def get_status() -> dict[str, dict[int, str]]:
    return _download_status


def raw_file_path(region_id: str, year: int) -> Path:
    """Returns the path where a raw NetCDF file should be stored."""
    return settings.data_raw_dir / f"era5_{region_id}_{year}.nc"


def is_downloaded(region_id: str, year: int) -> bool:
    """True if the raw NetCDF file already exists on disk."""
    return raw_file_path(region_id, year).exists()


def list_downloaded() -> dict[str, list[int]]:
    """Returns {region_id: [year, ...]} for all downloaded files."""
    result: dict[str, list[int]] = {r: [] for r in ALL_REGION_IDS}
    for region_id in ALL_REGION_IDS:
        for year in range(DATA_START_YEAR, DATA_END_YEAR + 1):
            if is_downloaded(region_id, year):
                result[region_id].append(year)
    return result


def download_region_year(region_id: str, year: int) -> Path:
    """
    Synchronously downloads ERA5 data for one region × one year.
    Creates a NetCDF file at raw_file_path(region_id, year).

    Raises RuntimeError if cdsapi is not configured.
    Returns the path to the downloaded file.
    """
    import cdsapi  # imported lazily — not required if using synthetic data

    out_path = raw_file_path(region_id, year)
    if out_path.exists():
        logger.info(f"Already exists, skipping: {out_path}")
        _download_status[region_id][year] = "cached"
        return out_path

    bbox = REGIONS[region_id]["bbox"]  # [N, W, S, E]

    # ERA5 months and days to request
    months = [f"{m:02d}" for m in range(1, 13)]
    days   = [f"{d:02d}" for d in range(1, 32)]
    times  = ["00:00", "06:00", "12:00", "18:00"]   # 6-hourly → daily mean computed in processor

    request: dict[str, Any] = {
        "product_type": ["reanalysis"],
        "variable":     ERA5_REQUEST_VARIABLES,
        "year":         [str(year)],
        "month":        months,
        "day":          days,
        "time":         times,
        "data_format":  "netcdf",
        "area":         bbox,           # spatial subsetting saves bandwidth
        "grid":         [GRID_RESOLUTION, GRID_RESOLUTION],
    }

    _download_status[region_id][year] = "downloading"
    logger.info(f"Downloading ERA5: region={region_id} year={year} → {out_path}")

    try:
        client = cdsapi.Client(quiet=True)
        client.retrieve("reanalysis-era5-single-levels", request).download(str(out_path))

        # The CDS API may return a ZIP archive — detect and extract if so
        if zipfile.is_zipfile(out_path):
            logger.info(f"Downloaded file is a ZIP archive — extracting NetCDF…")
            with zipfile.ZipFile(out_path) as zf:
                nc_names = [n for n in zf.namelist() if n.endswith(".nc")]
                if not nc_names:
                    raise RuntimeError(f"ZIP archive contains no .nc files: {zf.namelist()}")
                tmp_path = out_path.with_suffix(".tmp.nc")
                with zf.open(nc_names[0]) as src, open(tmp_path, "wb") as dst:
                    dst.write(src.read())
            out_path.unlink()
            tmp_path.rename(out_path)
            logger.info(f"Extracted {nc_names[0]} → {out_path}")

        _download_status[region_id][year] = "done"
        logger.info(f"Download complete: {out_path}")
    except Exception as exc:
        _download_status[region_id][year] = f"error: {exc}"
        logger.error(f"Download failed for {region_id}/{year}: {exc}")
        raise

    return out_path


async def download_region_year_async(region_id: str, year: int) -> Path:
    """
    Async wrapper that runs the blocking cdsapi download in a thread pool
    so it doesn't block the FastAPI event loop.
    """
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, download_region_year, region_id, year)


# ── CLI entry point ───────────────────────────────────────────────────────────

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Download ERA5 data for a region and year")
    parser.add_argument("--region", required=True, choices=ALL_REGION_IDS)
    parser.add_argument("--year",   required=True, type=int)
    args = parser.parse_args()

    settings.ensure_dirs()
    path = download_region_year(args.region, args.year)
    print(f"Saved: {path}")
