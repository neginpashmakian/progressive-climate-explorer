# =============================================================================
# FASTAPI APPLICATION — Progressive Climate Explorer Backend
# =============================================================================

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import health, download, stream

logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s %(levelname)s %(name)s — %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: ensure data directories exist."""
    settings.ensure_dirs()
    logger.info("Progressive Climate Explorer backend starting up.")
    logger.info(f"Raw data dir:   {settings.data_raw_dir.resolve()}")
    logger.info(f"Cache data dir: {settings.data_cache_dir.resolve()}")
    yield
    logger.info("Shutting down.")


app = FastAPI(
    title="Progressive Climate Explorer — ERA5 Backend",
    description=(
        "Serves progressive (chunked SSE) climate data derived from ERA5 reanalysis. "
        "Implements the 'progressive data retrieval' layer of the thesis prototype."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

# ── CORS ──────────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(health.router)
app.include_router(download.router)
app.include_router(stream.router)


@app.get("/")
def root():
    return {
        "service": "Progressive Climate Explorer — ERA5 Backend",
        "docs":    "/docs",
        "health":  "/health",
    }
