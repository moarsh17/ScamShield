"""'This result is wrong' feedback and the reviewer queue (stretch goal: false-positive review screen).

Feedback never changes a score. Reviewers read it, then change the data files (rules.json weights,
keywords, allowlist) and add the case to the test set by hand, so every change stays testable.
"""
from __future__ import annotations

from collections import Counter

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..engine.pack import get_pack
from ..engine.targets import normalize_target
from ..models import Feedback
from ..schemas import FeedbackRequest
from ..timeutil import to_ist_iso, utcnow
from .community import RateLimiter

feedback_limiter = RateLimiter()
FEEDBACK_PER_DEVICE_PER_HOUR = 20


class FeedbackError(Exception):
    def __init__(self, status: int, detail: str):
        super().__init__(detail)
        self.status = status
        self.detail = detail


def create_feedback(db: Session, device_id: str, req: FeedbackRequest) -> tuple[Feedback, bool]:
    """Returns (row, duplicate). One feedback per check per device: a second one is not stored."""
    existing = db.execute(
        select(Feedback).where(Feedback.device_id == device_id, Feedback.check_id == req.check_id)
    ).scalar_one_or_none()
    if existing is not None:
        return existing, True

    target_type = target_value = None
    if req.target_type and req.target_value:
        target_value = normalize_target(req.target_type, req.target_value)
        if target_value is None:
            raise FeedbackError(422, f"target_value is not a valid {req.target_type.replace('_', ' ')}.")
        target_type = req.target_type

    row = Feedback(
        device_id=device_id,
        check_id=req.check_id,
        kind=req.kind,
        reason=req.reason,
        input_kind=req.input_kind,
        verdict=req.verdict,
        score=req.score,
        scam_type=req.scam_type,
        flags=list(dict.fromkeys(req.flags)),
        ai_score=req.ai_score,
        pack_version=req.pack_version,
        target_type=target_type,
        target_value=target_value,
    )
    db.add(row)
    db.commit()
    return row, False


def delete_device_feedback(db: Session, device_id: str) -> int:
    n = db.execute(select(func.count()).select_from(Feedback).where(Feedback.device_id == device_id)).scalar_one()
    if n:
        db.execute(delete(Feedback).where(Feedback.device_id == device_id))
        db.commit()
    return int(n)


def delete_all_feedback(db: Session) -> None:
    db.execute(delete(Feedback))
    db.commit()
    feedback_limiter.reset()


def _item(f: Feedback) -> dict:
    return {
        "id": f.id,
        "created_at": to_ist_iso(f.created_at),
        "kind": f.kind,
        "reason": f.reason,
        "input_kind": f.input_kind,
        "verdict": f.verdict,
        "score": f.score,
        "scam_type": f.scam_type,
        "flags": list(f.flags or []),
        "ai_score": f.ai_score,
        "pack_version": f.pack_version,
        "target_type": f.target_type,
        "target_value": f.target_value,
        "status": f.status,
        "reviewer_note": f.reviewer_note,
        "reviewed_at": to_ist_iso(f.reviewed_at) if f.reviewed_at else None,
    }


def review_list(db: Session, status: str | None = None, limit: int = 200) -> dict:
    rows = db.execute(select(Feedback).order_by(Feedback.created_at.desc())).scalars().all()

    status_counts = Counter(r.status for r in rows)
    kind_counts = Counter(r.kind for r in rows)
    fp: Counter[str] = Counter()
    fn: Counter[str] = Counter()
    acc: Counter[str] = Counter()
    for r in rows:
        if r.status == "rejected":
            continue  # a reviewer said the verdict was right: don't count it against the flags
        for fid in r.flags or []:
            (fp if r.kind == "false_positive" else fn)[fid] += 1
            if r.status == "accepted":
                acc[fid] += 1
    flag_ids = set(fp) | set(fn)
    flag_stats = sorted(
        ({"flag": f, "false_positive": fp[f], "missed_scam": fn[f], "accepted": acc[f]} for f in flag_ids),
        key=lambda s: (-s["false_positive"], -s["missed_scam"], s["flag"]),
    )

    shown = [r for r in rows if status is None or r.status == status][:limit]
    return {
        "summary": {
            "open": status_counts["open"],
            "accepted": status_counts["accepted"],
            "rejected": status_counts["rejected"],
            "false_positive": kind_counts["false_positive"],
            "missed_scam": kind_counts["missed_scam"],
        },
        "flag_stats": flag_stats[:30],
        "items": [_item(r) for r in shown],
        "current_pack_version": get_pack().version,
    }


def review_update(db: Session, feedback_id: str, status: str, note: str | None) -> dict:
    row = db.get(Feedback, feedback_id)
    if row is None:
        raise FeedbackError(404, "No feedback with that id.")
    row.status = status
    row.reviewer_note = (note or "").strip() or None
    row.reviewed_at = None if status == "open" else utcnow()
    db.commit()
    return _item(row)
