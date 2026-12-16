"""Settings, read once from environment variables (and backend/.env when present).

Every variable has a safe default so the app starts with an empty .env:
SQLite database, no AI key (screenshots then give `not_sure`), demo reset allowed.
"""
from __future__ import annotations

import logging
import os
import secrets
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
# Existing environment variables win over .env (so tests and Render can override).
load_dotenv(BACKEND_DIR / ".env", override=False)

log = logging.getLogger("app")


def _str(name: str, default: str = "") -> str:
    value = os.environ.get(name)
    if value is None:
        return default
    # Allow inline comments copied from the plan: "VALUE   # comment"
    value = value.split(" #", 1)[0].strip().strip('"').strip("'")
    return value if value != "" else default


def _int(name: str, default: int) -> int:
    try:
        return int(_str(name, str(default)))
    except ValueError:
        return default


def _float(name: str, default: float) -> float:
    try:
        return float(_str(name, str(default)))
    except ValueError:
        return default


def _bool(name: str, default: bool) -> bool:
    return _str(name, "1" if default else "0").lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    app_name: str
    app_env: str
    database_url: str
    gemini_api_key: str
    gemini_model: str
    mock_ai: bool
    ai_timeout_seconds: float
    cors_origins: list[str] = field(default_factory=list)
    ip_hash_secret: str = ""
    net_hash_retention_days: int = 7
    reports_per_device_per_hour: int = 10
    community_min_devices: int = 3
    community_min_networks: int = 2
    allow_demo_reset: bool = True
    admin_token: str = ""

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


@lru_cache
def get_settings() -> Settings:
    ip_secret = _str("IP_HASH_SECRET")
    if not ip_secret:
        # Works, but network hashes change on every restart. Set it in production.
        ip_secret = secrets.token_hex(32)
        log.warning("IP_HASH_SECRET is not set: using a random per-process secret.")
    origins = [o.strip().rstrip("/") for o in _str("CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
    return Settings(
        app_name=_str("APP_NAME", "Scam Shield"),
        app_env=_str("APP_ENV", "development"),
        database_url=_str("DATABASE_URL", "sqlite:///./dev.db"),
        gemini_api_key=_str("GEMINI_API_KEY"),
        gemini_model=_str("GEMINI_MODEL", "gemini-3.5-flash-lite"),
        mock_ai=_bool("MOCK_AI", False),
        ai_timeout_seconds=_float("AI_TIMEOUT_SECONDS", 8.0),
        cors_origins=origins,
        ip_hash_secret=ip_secret,
        net_hash_retention_days=_int("NET_HASH_RETENTION_DAYS", 7),
        reports_per_device_per_hour=_int("REPORTS_PER_DEVICE_PER_HOUR", 10),
        community_min_devices=_int("COMMUNITY_MIN_DEVICES", 3),
        community_min_networks=_int("COMMUNITY_MIN_NETWORKS", 2),
        allow_demo_reset=_bool("ALLOW_DEMO_RESET", True),
        admin_token=_str("ADMIN_TOKEN"),
    )
