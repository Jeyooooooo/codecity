"""App settings, read from environment variables with defaults for local development."""

import os
from dataclasses import dataclass
from pathlib import Path

APP_NAME = "Code City"
APP_TAGLINE = "See any repository as a city."

BACKEND_DIR = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class Settings:
    max_repo_mb: int = 200
    max_files: int = 5000
    history_depth: int = 1000
    analysis_timeout_s: int = 60
    allowed_origins: tuple[str, ...] = ("http://localhost:5173",)
    cache_dir: Path = BACKEND_DIR / ".cache"
    temp_dir: Path = BACKEND_DIR / ".tmp"
    rate_limit_count: int = 5
    rate_limit_window_s: int = 600
    # Behind a proxy, every request comes from the proxy's address. This names the header in which it
    # passes on the visitor's. Only set it if the proxy always writes it, or visitors could make it up.
    client_ip_header: str = ""


def _positive_int(name: str, default: int) -> int:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    if not raw.isdecimal() or int(raw) < 1:
        raise ValueError(f"{name} must be a whole number above 0, got {raw!r}")
    return int(raw)


def load_settings() -> Settings:
    origins = tuple(
        origin.strip().rstrip("/")  # browsers send origins without a trailing slash
        for origin in os.environ.get("ALLOWED_ORIGINS", "").split(",")
        if origin.strip()
    )
    return Settings(
        max_repo_mb=_positive_int("MAX_REPO_MB", Settings.max_repo_mb),
        max_files=_positive_int("MAX_FILES", Settings.max_files),
        history_depth=_positive_int("HISTORY_DEPTH", Settings.history_depth),
        analysis_timeout_s=_positive_int("ANALYSIS_TIMEOUT_S", Settings.analysis_timeout_s),
        allowed_origins=origins or Settings.allowed_origins,
        cache_dir=Path(os.environ.get("CACHE_DIR") or Settings.cache_dir),
        temp_dir=Path(os.environ.get("TEMP_DIR") or Settings.temp_dir),
        rate_limit_count=_positive_int("RATE_LIMIT_COUNT", Settings.rate_limit_count),
        rate_limit_window_s=_positive_int("RATE_LIMIT_WINDOW_S", Settings.rate_limit_window_s),
        client_ip_header=os.environ.get("CLIENT_IP_HEADER", "").strip(),
    )
