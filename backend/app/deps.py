"""Request dependencies: DB session, device ID header, network hash."""
from __future__ import annotations

import hashlib
import hmac
import uuid
from collections.abc import Iterator
from datetime import datetime, timezone

from fastapi import Header, HTTPException, Request
from sqlalchemy.orm import Session

from .config import get_settings
from .db import SessionLocal, ensure_tables


def get_db() -> Iterator[Session]:
    ensure_tables()  # no-op once the tables exist
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def require_device_id(x_device_id: str | None = Header(default=None, alias="X-Device-Id")) -> str:
    """Random UUID made once per browser (crypto.randomUUID()). Never an identity."""
    if not x_device_id:
        raise HTTPException(status_code=400, detail="Missing X-Device-Id header.")
    try:
        return str(uuid.UUID(x_device_id.strip()))
    except ValueError:
        raise HTTPException(status_code=400, detail="X-Device-Id must be a UUID.") from None


def client_ip(request: Request) -> str | None:
    """CF-Connecting-IP, else first X-Forwarded-For entry, else the socket peer. Best effort only."""
    cf = request.headers.get("cf-connecting-ip")
    if cf and cf.strip():
        return cf.strip()
    xff = request.headers.get("x-forwarded-for")
    if xff:
        first = xff.split(",")[0].strip()
        if first:
            return first
    return request.client.host if request.client else None


def compute_net_hash(ip: str | None, when: datetime | None = None) -> str | None:
    """HMAC-SHA256(secret, ip + '|' + UTC date), hex, first 16 chars. Changes daily, one-way."""
    if not ip:
        return None
    day = (when or datetime.now(timezone.utc)).astimezone(timezone.utc).date().isoformat()
    key = get_settings().ip_hash_secret.encode()
    return hmac.new(key, f"{ip}|{day}".encode(), hashlib.sha256).hexdigest()[:16]


def net_hash(request: Request) -> str | None:
    return compute_net_hash(client_ip(request))
