"""Demo reports so the dashboard isn't empty: ~40 reports over 5 scam types and 8 targets
(3 first seen today). All rows have is_seed=true and the dashboard says 'includes sample data'.
Fake device IDs and network hashes; target values are made up for the demo.
"""
from __future__ import annotations

import hashlib
import uuid
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import Report
from .services.community import create_report
from .timeutil import ist_today_start_utc, utcnow

_NS = uuid.UUID("6f1c2a9e-0d3b-4f0e-9a51-2b8f1c7d4e10")

# (target_type, value, scam_type, channel, flags, reports, networks, first_seen_hours_ago)
# first_seen_hours_ago=None -> "today" (spread over today's IST hours so far)
SEED_TARGETS = [
    ("upi_id", "sbi-kyc-update@ybl", "refund_scan", "qr", ["qr_debit_claims_credit", "lookalike_handle"], 10, 5, 72),
    ("sender_header", "KYCUPD", "fake_kyc", "sms", ["kyc_request", "threat_block", "suspicious_link"], 8, 4, 60),
    ("url", "bit.ly/sbi-kyc-verify", "fake_kyc", "sms", ["kyc_request", "suspicious_link"], 6, 3, 40),
    ("upi_id", "bijli-bill-help@axl", "bill_disconnection", "sms", ["threat_block", "sender_mobile_claims_org"], 5, 3, 30),
    ("upi_id", "refund.helpdesk@ibl", "refund_scan", "collect", ["collect_from_org"], 4, 2, 20),
    ("upi_id", "kbc-lucky-draw@ybl", "prize_lottery", "whatsapp", ["prize_words", "advance_fee"], 4, 3, None),
    ("phone", "+919000000321", "mistaken_credit", "sms", ["mistaken_credit_return", "fake_credit_format"], 2, 1, None),
    ("url", "sbi-rewards-claim.xyz", "fake_kyc", "sms", ["suspicious_link", "lookalike_handle"], 1, 1, None),
]


def _device(i: int, j: int) -> str:
    return str(uuid.uuid5(_NS, f"seed-device-{i}-{j}"))


def _net(i: int, k: int) -> str:
    return hashlib.sha256(f"seed-net-{i}-{k}".encode()).hexdigest()[:16]


def seed(db: Session) -> int:
    now = utcnow()
    today_start = ist_today_start_utc(now)
    minutes_today = max(10, int((now - today_start).total_seconds() // 60))
    count = 0
    for i, (ttype, value, scam_type, channel, flags, n, nets, hours_ago) in enumerate(SEED_TARGETS):
        if hours_ago is None:
            first = today_start + timedelta(minutes=minutes_today * (0.25 + 0.25 * max(0, i - 5)))
            first = min(first, now - timedelta(minutes=5))
        else:
            first = now - timedelta(hours=hours_ago)
        span = (now - first) * 0.9
        for j in range(n):
            at = first + span * (j / max(1, n - 1)) if n > 1 else first
            create_report(
                db,
                device_id=_device(i, j),
                net_hash=_net(i, j % nets),
                target_type=ttype,
                target_value=value,
                scam_type=scam_type,
                flags=flags,
                channel=channel,
                now=at,
                is_seed=True,
            )
            count += 1
    db.commit()
    return count


def seed_if_empty(db: Session) -> int:
    if db.execute(select(func.count()).select_from(Report)).scalar_one() > 0:
        return 0
    return seed(db)
