"""POST /feedback ('this result is wrong') and the reviewer API: GET /review, PATCH /review/{id}.

The review API needs the X-Admin-Token header (ADMIN_TOKEN on the server). It is off when
ADMIN_TOKEN is empty. Feedback never changes any score: see services/feedback.py.
"""
from __future__ import annotations

import hmac
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy.orm import Session

from ..config import get_settings
from ..deps import get_db, require_device_id
from ..schemas import FeedbackRequest, FeedbackResponse, ReviewItem, ReviewList, ReviewUpdate
from ..services.feedback import (
    FEEDBACK_PER_DEVICE_PER_HOUR,
    FeedbackError,
    create_feedback,
    feedback_limiter,
    review_list,
    review_update,
)

router = APIRouter(tags=["review"])


def require_admin(x_admin_token: str | None = Header(default=None, alias="X-Admin-Token")) -> None:
    token = get_settings().admin_token
    if not token:
        raise HTTPException(status_code=503, detail="The review screen is off. Set ADMIN_TOKEN on the server.")
    if not x_admin_token or not hmac.compare_digest(x_admin_token.strip(), token):
        raise HTTPException(status_code=401, detail="Wrong or missing reviewer token.")


@router.post("/feedback", status_code=201, response_model=FeedbackResponse, summary="Say a result was wrong")
def post_feedback(
    req: FeedbackRequest,
    device_id: str = Depends(require_device_id),
    db: Session = Depends(get_db),
) -> dict:
    if not feedback_limiter.allow(device_id, FEEDBACK_PER_DEVICE_PER_HOUR):
        raise HTTPException(status_code=429, detail="Too much feedback from this device. Try again in an hour.")
    try:
        row, duplicate = create_feedback(db, device_id, req)
    except FeedbackError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.detail) from None
    return {"feedback_id": row.id, "duplicate": duplicate}


@router.get("/review", response_model=ReviewList, summary="Reviewer queue (needs X-Admin-Token)",
            dependencies=[Depends(require_admin)])
def get_review(
    status: Literal["open", "accepted", "rejected"] | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict:
    return review_list(db, status)


@router.patch("/review/{feedback_id}", response_model=ReviewItem, summary="Accept or reject feedback (needs X-Admin-Token)",
              dependencies=[Depends(require_admin)])
def patch_review(feedback_id: str, body: ReviewUpdate, db: Session = Depends(get_db)) -> dict:
    try:
        return review_update(db, feedback_id, body.status, body.note)
    except FeedbackError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.detail) from None
