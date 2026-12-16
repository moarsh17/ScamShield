"""GET /dashboard (Track P). The frontend polls it every 5 s.

'Today' = since midnight IST. Top scam types use counted reports from the last 7 days.
Targets below 'community' are masked.
"""
from __future__ import annotations

from collections import Counter
from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..deps import get_db
from ..engine.pack import get_pack
from ..models import CheckEvent, Report, Target
from ..schemas import Dashboard
from ..services.community import count_reports_since, display_target, p95
from ..timeutil import ist_today_start_utc, to_ist_iso, utcnow

router = APIRouter(tags=["community"])

TOP_TYPES_DAYS = 7


@router.get("/dashboard", response_model=Dashboard, summary="Live community dashboard")
def dashboard(db: Session = Depends(get_db)) -> dict:
    now = utcnow()
    today = ist_today_start_utc(now)
    templates = get_pack().templates["scam_types"]

    latencies = db.execute(select(CheckEvent.latency_ms).where(CheckEvent.created_at >= today)).scalars().all()
    includes_sample = db.execute(select(func.count()).select_from(Report).where(Report.is_seed.is_(True))).scalar_one() > 0

    type_rows = db.execute(
        select(Report.scam_type, func.count())
        .where(Report.counted.is_(True), Report.created_at >= now - timedelta(days=TOP_TYPES_DAYS))
        .group_by(Report.scam_type)
    ).all()
    counts = Counter({st: n for st, n in type_rows})
    top_types = [
        {"id": st, "en": templates.get(st, templates["none"])["en"], "hi": templates.get(st, templates["none"])["hi"], "count": n}
        for st, n in counts.most_common(6)
    ]

    new_targets = db.execute(
        select(Target).where(Target.first_seen >= today).order_by(Target.last_seen.desc()).limit(10)
    ).scalars().all()
    new_out = []
    for t in new_targets:
        display, masked = display_target(t.target_type, t.target_value, t.status)
        new_out.append({"type": t.target_type, "display": display, "masked": masked, "status": t.status,
                        "reports": t.report_count, "first_seen": to_ist_iso(t.first_seen)})

    recent = db.execute(select(Report).order_by(Report.created_at.desc()).limit(10)).scalars().all()
    statuses = {}
    if recent:
        keys = {(r.target_type, r.target_value) for r in recent}
        for t in db.execute(select(Target).where(Target.target_value.in_({v for _, v in keys}))).scalars():
            statuses[(t.target_type, t.target_value)] = t.status
    recent_out = []
    for r in recent:
        display, _ = display_target(r.target_type, r.target_value, statuses.get((r.target_type, r.target_value)))
        recent_out.append({"at": to_ist_iso(r.created_at), "scam_type": r.scam_type, "target_display": display})

    return {
        "generated_at": to_ist_iso(now),
        "includes_sample_data": includes_sample,
        "totals": {
            "reports_today": count_reports_since(db, today),
            "checks_today": len(latencies),
            "check_p95_ms": p95(list(latencies)),
        },
        "top_scam_types": top_types,
        "new_targets_today": new_out,
        "recent_reports": recent_out,
    }
