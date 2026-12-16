"""POST /reports and DELETE /me (Track P). Both need the X-Device-Id header."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from ..config import get_settings
from ..deps import get_db, net_hash, require_device_id
from ..schemas import DeleteMeResponse, ReportRequest, ReportResponse
from ..services.community import ReportError, create_report, delete_device_reports, report_limiter
from ..services.feedback import delete_device_feedback
from ..timeutil import to_ist_iso

router = APIRouter(tags=["community"])


@router.post("/reports", status_code=201, response_model=ReportResponse, summary="Report a scam UPI ID / number / sender / link")
def post_report(
    req: ReportRequest,
    request: Request,
    device_id: str = Depends(require_device_id),
    db: Session = Depends(get_db),
) -> dict:
    s = get_settings()
    if not report_limiter.allow(device_id, s.reports_per_device_per_hour):
        raise HTTPException(status_code=429, detail="Too many reports from this device. Try again in an hour.")
    try:
        report, target = create_report(
            db,
            device_id=device_id,
            net_hash=net_hash(request),
            target_type=req.target_type,
            target_value=req.target_value,
            scam_type=req.scam_type,
            flags=req.flags,
            channel=req.channel,
        )
    except ReportError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.detail) from None
    if target is not None:
        target_out = {
            "type": target.target_type,
            "value": target.target_value,
            "status": target.status,
            "reports": target.report_count,
            "distinct_devices": target.distinct_devices,
            "first_seen": to_ist_iso(target.first_seen),
        }
    else:
        target_out = {"type": report.target_type, "value": report.target_value, "status": "none",
                      "reports": 0, "distinct_devices": 0, "first_seen": None}
    return {"report_id": report.id, "counted": report.counted, "reason": report.not_counted_reason, "target": target_out}


@router.delete("/me", response_model=DeleteMeResponse, summary="Delete every report and feedback from this device")
def delete_me(device_id: str = Depends(require_device_id), db: Session = Depends(get_db)) -> dict:
    return {
        "deleted_reports": delete_device_reports(db, device_id),
        "deleted_feedback": delete_device_feedback(db, device_id),
    }
