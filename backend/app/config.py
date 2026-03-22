# =============================================================================
# CONFIG — Pydantic-settings model; reads .env or environment variables
# =============================================================================

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Data directories
    data_raw_dir:   Path = Path("./data/raw")
    data_cache_dir: Path = Path("./data/cache")

    # CORS
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:3000",
    ]

    # SSE streaming tunables
    sse_chunk_rows_yearly:   int   = 50
    sse_chunk_rows_monthly:  int   = 100
    sse_chunk_rows_daily:    int   = 500
    sse_chunk_delay_yearly:  float = 0.15
    sse_chunk_delay_monthly: float = 0.30
    sse_chunk_delay_daily:   float = 0.50

    # Logging
    log_level: str = "INFO"

    def ensure_dirs(self) -> None:
        self.data_raw_dir.mkdir(parents=True, exist_ok=True)
        self.data_cache_dir.mkdir(parents=True, exist_ok=True)
        (self.data_cache_dir / "yearly").mkdir(exist_ok=True)
        (self.data_cache_dir / "monthly").mkdir(exist_ok=True)
        (self.data_cache_dir / "daily").mkdir(exist_ok=True)


settings = Settings()
