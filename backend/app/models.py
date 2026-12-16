"""Tables (plan section 6). Portable column types only: the same code runs on Postgres and SQLite.

Privacy: no message text, images or plain IP addresses are stored anywhere.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


class Report(Base):
    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    device_id: Mapped[str] = mapped_column(String(64), index=True)
    net_hash: Mapped[str | None] = mapped_column(String(32), nullable=True)
    target_type: Mapped[str] = mapped_column(String(20))  # upi_id | phone | sender_header | url
    target_value: Mapped[str] = mapped_column(String(300), index=True)
    scam_type: Mapped[str] = mapped_column(String(40))
    flags: Mapped[list] = mapped_column(JSON, default=list)
    channel: Mapped[str] = mapped_column(String(20), default="other")
    counted: Mapped[bool] = mapped_column(Boolean, default=True)
    not_counted_reason: Mapped[str | None] = mapped_column(String(60), nullable=True)
    is_seed: Mapped[bool] = mapped_column(Boolean, default=False)


class Target(Base):
    __tablename__ = "targets"
    __table_args__ = (UniqueConstraint("target_type", "target_value", name="uq_target"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    target_type: Mapped[str] = mapped_column(String(20))
    target_value: Mapped[str] = mapped_column(String(300))
    first_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    report_count: Mapped[int] = mapped_column(Integer, default=0)
    distinct_devices: Mapped[int] = mapped_column(Integer, default=0)
    distinct_networks: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="seen")  # seen | community | confirmed
    top_scam_type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    is_seed: Mapped[bool] = mapped_column(Boolean, default=False)


class CheckEvent(Base):
    """One row per check. No device ID, no text, no IP."""

    __tablename__ = "check_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    input_kind: Mapped[str] = mapped_column(String(20))
    scam_type: Mapped[str] = mapped_column(String(40))
    score: Mapped[int] = mapped_column(Integer)
    verdict: Mapped[str] = mapped_column(String(20))
    latency_ms: Mapped[float] = mapped_column(Float)
