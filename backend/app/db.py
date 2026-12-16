"""Database engine and session. Postgres (Supabase session pooler) in production, SQLite locally."""
from __future__ import annotations

import logging
import time

from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import get_settings

log = logging.getLogger("app.db")


def fix_database_url(url: str) -> str:
    """Supabase gives postgresql://...; SQLAlchemy needs the psycopg (v3) driver name."""
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


class Base(DeclarativeBase):
    pass


_settings = get_settings()
DATABASE_URL = fix_database_url(_settings.database_url)
IS_SQLITE = DATABASE_URL.startswith("sqlite")

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    connect_args={"check_same_thread": False} if IS_SQLITE else {"connect_timeout": 10},
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


_tables_ready = False
_last_attempt = 0.0
RETRY_EVERY_SECONDS = 10.0


def init_db() -> None:
    """Create tables; on Postgres enable RLS so Supabase's public API can't read them."""
    global _tables_ready
    from . import models  # noqa: F401  (registers the tables)

    Base.metadata.create_all(bind=engine)
    if not IS_SQLITE:
        with engine.begin() as conn:
            for table in Base.metadata.sorted_tables:
                conn.execute(text(f'ALTER TABLE "{table.name}" ENABLE ROW LEVEL SECURITY'))
    _tables_ready = True


def tables_ready() -> bool:
    return _tables_ready


def ensure_tables() -> bool:
    """If startup couldn't create the tables (e.g. the DB timed out during boot), try again, at most once
    every RETRY_EVERY_SECONDS. Without this, one bad boot leaves new tables missing until a restart."""
    global _last_attempt
    if _tables_ready:
        return True
    now = time.monotonic()
    if now - _last_attempt < RETRY_EVERY_SECONDS:
        return False
    _last_attempt = now
    try:
        init_db()
        log.info("Database tables created on retry")
    except Exception as exc:  # noqa: BLE001 - caller reports db: error / the request fails normally
        log.warning("Database setup retry failed: %s: %s", exc.__class__.__name__, str(exc)[:200])
    return _tables_ready


def db_ok() -> bool:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception as exc:  # noqa: BLE001
        log.warning("DB check failed: %s", exc.__class__.__name__)
        return False
