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


class Feedback(Base):
    """'This result is wrong' from a user, for the review screen. No message text, no evidence quotes:
    only the verdict, flag ids and a reason picked from a fixed list. A target value is kept only if the
    user ticks the box to share it (sender headers and UPI IDs, so a reviewer can verify them)."""

    __tablename__ = "feedback"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    device_id: Mapped[str] = mapped_column(String(64), index=True)
    check_id: Mapped[str] = mapped_column(String(36))
    kind: Mapped[str] = mapped_column(String(20))  # false_positive | missed_scam
    reason: Mapped[str] = mapped_column(String(30))
    input_kind: Mapped[str] = mapped_column(String(20))
    verdict: Mapped[str] = mapped_column(String(20))
    score: Mapped[int] = mapped_column(Integer)
    scam_type: Mapped[str] = mapped_column(String(40))
    flags: Mapped[list] = mapped_column(JSON, default=list)
    ai_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    pack_version: Mapped[str] = mapped_column(String(16))
    target_type: Mapped[str | None] = mapped_column(String(20), nullable=True)
    target_value: Mapped[str | None] = mapped_column(String(300), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="open")  # open | accepted | rejected
    reviewer_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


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
