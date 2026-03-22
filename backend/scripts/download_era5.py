#!/usr/bin/env python3
# =============================================================================
# ERA5 DOWNLOAD SCRIPT
# Run this ONCE to download and process ERA5 data before starting the backend.
#
# Usage (from the backend/ directory):
#   python scripts/download_era5.py --region europe --years 2000-2010
#   python scripts/download_era5.py --region all --years 1990-2023   # full dataset
#
# Prerequisites:
#   1. Install dependencies:   pip install -r requirements.txt
#   2. Register at Copernicus: https://cds.climate.copernicus.eu/
#   3. Create ~/.cdsapirc with:
#        url: https://cds.climate.copernicus.eu/api
#        key: YOUR_CDS_API_KEY_HERE
# =============================================================================

import argparse
import logging
import sys
from pathlib import Path

# Allow running from the backend/ directory
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import settings
from app.constants import ALL_REGION_IDS, DATA_START_YEAR, DATA_END_YEAR
from app.services.downloader import download_region_year, is_downloaded
from app.services.aggregator import build_cache_for_region

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
logger = logging.getLogger(__name__)


def parse_year_range(s: str) -> tuple[int, int]:
    if "-" in s:
        parts = s.split("-")
        return int(parts[0]), int(parts[1])
    y = int(s)
    return y, y


def main():
    parser = argparse.ArgumentParser(description="Download ERA5 data and build Parquet cache")
    parser.add_argument(
        "--region",
        choices=[*ALL_REGION_IDS, "all"],
        default="all",
        help="Region to download (default: all)",
    )
    parser.add_argument(
        "--years",
        default=f"{DATA_START_YEAR}-{DATA_END_YEAR}",
        help=f"Year or range e.g. 2010 or 2000-2020 (default: {DATA_START_YEAR}-{DATA_END_YEAR})",
    )
    parser.add_argument(
        "--skip-existing",
        action="store_true",
        default=True,
        help="Skip years already downloaded (default: True)",
    )
    parser.add_argument(
        "--cache-only",
        action="store_true",
        help="Skip downloads, only rebuild Parquet cache from existing NetCDF files",
    )
    args = parser.parse_args()

    settings.ensure_dirs()

    regions = ALL_REGION_IDS if args.region == "all" else [args.region]
    year_start, year_end = parse_year_range(args.years)

    logger.info(f"Regions : {regions}")
    logger.info(f"Years   : {year_start}–{year_end}")
    logger.info(f"Raw dir : {settings.data_raw_dir.resolve()}")
    logger.info(f"Cache dir: {settings.data_cache_dir.resolve()}")

    for region_id in regions:
        logger.info(f"\n{'='*50}")
        logger.info(f"Region: {region_id}")
        logger.info(f"{'='*50}")

        if not args.cache_only:
            for year in range(year_start, year_end + 1):
                if args.skip_existing and is_downloaded(region_id, year):
                    logger.info(f"  {year}: already downloaded, skipping.")
                    continue
                try:
                    path = download_region_year(region_id, year)
                    logger.info(f"  {year}: ✓ saved to {path}")
                except Exception as e:
                    logger.error(f"  {year}: ✗ failed — {e}")

        # Build aggregated Parquet cache
        logger.info(f"Building Parquet cache for {region_id}…")
        ok = build_cache_for_region(region_id, force=True)
        if ok:
            logger.info(f"  ✓ Cache built for {region_id}")
        else:
            logger.warning(f"  ✗ No data to cache for {region_id}")

    logger.info("\nDone. You can now start the backend server:")
    logger.info("  uvicorn app.main:app --reload --port 8000")


if __name__ == "__main__":
    main()
