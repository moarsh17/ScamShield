"""Times: stored in UTC, shown in IST (+05:30). SQLite returns naive datetimes: treat them as UTC."""
from __future__ import annotations

from datetime import datetime, time, timezone
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def to_ist_iso(dt: datetime | None) -> str | None:
    dt = as_utc(dt)
    return dt.astimezone(IST).isoformat(timespec="seconds") if dt else None


def ist_today_start_utc(now: datetime | None = None) -> datetime:
    """Start of 'today' in India, as a UTC datetime (the dashboard's 'today')."""
    now = as_utc(now) or utcnow()
    ist_midnight = datetime.combine(now.astimezone(IST).date(), time.min, tzinfo=IST)
    return ist_midnight.astimezone(timezone.utc)
