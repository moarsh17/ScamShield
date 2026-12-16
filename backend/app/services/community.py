"""Community reports, targets and check events (Track P).

Anti-abuse (plan section 9): a report is always stored, but it only counts towards a target's
status if (1) this device hasn't reported the target before, (2) no report for it came from the
same network today, and (3) the target isn't an allowlisted official ID.
Status: seen after 1 counted report; community when distinct devices >= COMMUNITY_MIN_DEVICES
and distinct networks >= COMMUNITY_MIN_NETWORKS; confirmed only by an admin (later).
"""
from __future__ import annotations

import logging
import threading
import time
from collections import Counter, defaultdict, deque
from datetime import datetime, timedelta

from sqlalchemy import and_, delete, func, or_, select, update
from sqlalchemy.orm import Session

from ..config import get_settings
from ..engine.pack import get_pack
from ..engine.targets import normalize_target
from ..engine.types import TargetInfo
from ..models import CheckEvent, Report, Target
from ..timeutil import as_utc, utcnow

log = logging.getLogger("app.community")


# ---------------------------------------------------------------- interfaces used by /check
def lookup_targets(db: Session, targets: list[tuple[str, str]]) -> dict[tuple[str, str], TargetInfo]:
    if not targets:
        return {}
    conds = [and_(Target.target_type == t, Target.target_value == v) for t, v in set(targets)]
    rows = db.execute(select(Target).where(or_(*conds))).scalars().all()
    return {
        (r.target_type, r.target_value): TargetInfo(status=r.status, reports=r.report_count, top_scam_type=r.top_scam_type)
        for r in rows
    }


def record_check_event(db: Session, *, input_kind: str, scam_type: str, score: int, verdict: str, latency_ms: float) -> None:
    db.add(CheckEvent(input_kind=input_kind, scam_type=scam_type, score=score, verdict=verdict, latency_ms=round(latency_ms, 2)))
    db.commit()


# ---------------------------------------------------------------- rate limit (in memory)
class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str, limit: int, window_s: float = 3600.0) -> bool:
        now = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > window_s:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            return True

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


report_limiter = RateLimiter()


# ---------------------------------------------------------------- targets
def recompute_target(db: Session, target_type: str, target_value: str) -> Target | None:
    """Rebuild a target row from its counted reports. Deletes the row if none are left."""
    reports = db.execute(
        select(Report).where(
            Report.target_type == target_type, Report.target_value == target_value, Report.counted.is_(True)
        )
    ).scalars().all()
    target = db.execute(
        select(Target).where(Target.target_type == target_type, Target.target_value == target_value)
    ).scalar_one_or_none()
    if not reports:
        if target is not None:
            db.delete(target)
        return None
    s = get_settings()
    devices = {r.device_id for r in reports}
    networks = {r.net_hash for r in reports if r.net_hash}
    times = [as_utc(r.created_at) for r in reports]
    top = Counter(r.scam_type for r in reports).most_common(1)[0][0]
    if target is None:
        target = Target(target_type=target_type, target_value=target_value)
        db.add(target)
    was = target.status
    target.first_seen = min(times)
    target.last_seen = max(times)
    target.report_count = len(reports)
    target.distinct_devices = len(devices)
    # Network hashes are wiped after the retention period: never let that lower the count.
    target.distinct_networks = max(len(networks), target.distinct_networks or 0) if was in ("community", "confirmed") else len(networks)
    target.top_scam_type = top
    target.is_seed = all(r.is_seed for r in reports)
    if was == "confirmed":
        target.status = "confirmed"
    elif target.distinct_devices >= s.community_min_devices and target.distinct_networks >= s.community_min_networks:
        target.status = "community"
    else:
        target.status = "seen"
    return target


def purge_old_net_hashes(db: Session) -> int:
    cutoff = utcnow() - timedelta(days=get_settings().net_hash_retention_days)
    res = db.execute(update(Report).where(Report.created_at < cutoff, Report.net_hash.is_not(None)).values(net_hash=None))
    db.commit()
    return res.rowcount or 0


class ReportError(Exception):
    def __init__(self, status: int, detail: str):
        super().__init__(detail)
        self.status = status
        self.detail = detail


def create_report(
    db: Session,
    *,
    device_id: str,
    net_hash: str | None,
    target_type: str,
    target_value: str,
    scam_type: str,
    flags: list[str],
    channel: str,
    now: datetime | None = None,
    is_seed: bool = False,
) -> tuple[Report, Target | None]:
    value = normalize_target(target_type, target_value)
    if value is None:
        raise ReportError(422, f"target_value is not a valid {target_type.replace('_', ' ')}.")
    now = now or utcnow()

    reason: str | None = None
    same_target = and_(Report.target_type == target_type, Report.target_value == value)
    if target_type == "upi_id" and value in get_pack().allowlist:
        reason = "allowlisted_official_id"
    elif db.execute(select(Report.id).where(same_target, Report.device_id == device_id).limit(1)).first():
        reason = "already_reported_from_this_device"
    elif net_hash and db.execute(
        select(Report.id).where(same_target, Report.net_hash == net_hash, Report.created_at >= now - timedelta(hours=24)).limit(1)
    ).first():
        # net_hash already changes every UTC day, so a match within 24h means 'same network today'.
        reason = "same_network_today"

    report = Report(
        created_at=now,
        device_id=device_id,
        net_hash=net_hash,
        target_type=target_type,
        target_value=value,
        scam_type=scam_type,
        flags=[f[:64] for f in flags][:40],
        channel=channel,
        counted=reason is None,
        not_counted_reason=reason,
        is_seed=is_seed,
    )
    db.add(report)
    db.flush()
    target = recompute_target(db, target_type, value)
    if not is_seed:
        db.commit()
        purge_old_net_hashes(db)
    return report, target


def delete_device_reports(db: Session, device_id: str) -> int:
    rows = db.execute(select(Report.target_type, Report.target_value).where(Report.device_id == device_id)).all()
    if not rows:
        return 0
    db.execute(delete(Report).where(Report.device_id == device_id))
    db.flush()
    for ttype, tvalue in set(rows):
        recompute_target(db, ttype, tvalue)
    db.commit()
    return len(rows)


def reset_all(db: Session) -> None:
    db.execute(delete(Report))
    db.execute(delete(Target))
    db.execute(delete(CheckEvent))
    db.commit()
    report_limiter.reset()


# ---------------------------------------------------------------- display helpers
def mask_target(target_type: str, value: str) -> str:
    """Targets below 'community' are masked on the dashboard (protects against false accusations)."""
    dot = "•"
    if target_type == "phone":
        digits = value.removeprefix("+91")
        return f"+91 {digits[:2]}{dot * 5}{digits[-3:]}" if len(digits) == 10 else dot * 6
    if target_type == "upi_id":
        name, _, handle = value.partition("@")
        return f"{name[:2]}{dot * 5}@{handle}"
    if target_type == "sender_header":
        return f"{value[:2]}{dot * 4}"
    if target_type == "url":
        host = value.split("/")[0]
        tld = host.rsplit(".", 1)[-1] if "." in host else ""
        return f"{host[:3]}{dot * 5}.{tld}" if tld else f"{host[:3]}{dot * 5}"
    return dot * 6


def is_public_status(status: str | None) -> bool:
    return status in ("community", "confirmed")


def display_target(target_type: str, value: str, status: str | None) -> tuple[str, bool]:
    if is_public_status(status):
        if target_type == "phone" and value.startswith("+91") and len(value) == 13:
            return f"+91 {value[3:8]} {value[8:]}", False
        return value, False
    return mask_target(target_type, value), True


def p95(values: list[float]) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    idx = max(0, int(round(0.95 * len(ordered) + 0.5)) - 1)
    return round(ordered[min(idx, len(ordered) - 1)], 1)


def count_reports_since(db: Session, since: datetime) -> int:
    return db.execute(select(func.count()).select_from(Report).where(Report.created_at >= since)).scalar_one()
