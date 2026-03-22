# =============================================================================
# REGIONS — Bounding-box helpers used by both the downloader and processor.
# =============================================================================

from app.constants import REGIONS, ALL_REGION_IDS


def get_bbox(region_id: str) -> list[float]:
    """
    Returns cdsapi-style bounding box [N, W, S, E] for a region.
    Raises KeyError for unknown region IDs.
    """
    return REGIONS[region_id]["bbox"]


def lat_lon_mask(ds, region_id: str):
    """
    Returns a boolean mask selecting the grid cells that fall inside
    the region bounding box.  Works on xarray Datasets with 'latitude'
    and 'longitude' coordinates (standard ERA5 NetCDF naming).
    """
    bbox = get_bbox(region_id)
    lat_n, lon_w, lat_s, lon_e = bbox

    lat_ok = (ds.latitude >= lat_s) & (ds.latitude <= lat_n)

    if lon_w < lon_e:
        # Simple case: region doesn't cross the antimeridian
        lon_ok = (ds.longitude >= lon_w) & (ds.longitude <= lon_e)
    else:
        # Region wraps around (e.g. Pacific-centred)
        lon_ok = (ds.longitude >= lon_w) | (ds.longitude <= lon_e)

    return lat_ok & lon_ok
