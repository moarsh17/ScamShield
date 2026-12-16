"""'This result is wrong' feedback and the reviewer API (stretch goal: false-positive review screen)."""
from __future__ import annotations

import dataclasses
import uuid

import pytest

from app.config import get_settings
from app.routers import feedback as feedback_router
from app.services.feedback import feedback_limiter

from .conftest import device

TOKEN = "test-reviewer-token"


@pytest.fixture
def admin(monkeypatch):
    s = dataclasses.replace(get_settings(), admin_token=TOKEN)
    monkeypatch.setattr(feedback_router, "get_settings", lambda: s)
    return {"X-Admin-Token": TOKEN}


def body(**extra):
    b = {
        "check_id": str(uuid.uuid4()),
        "kind": "false_positive",
        "reason": "known_sender",
        "input_kind": "text",
        "verdict": "suspicious",
        "score": 55,
        "scam_type": "fake_kyc",
        "flags": ["urgency", "kyc_request"],
        "pack_version": "abc12345",
        "consent": True,
    }
    b.update(extra)
    return b


def test_feedback_stored_and_listed(fresh, admin):
    h = device()
    r = fresh.post("/feedback", json=body(target_type="sender_header", target_value="vm-sbiinb"), headers=h)
    assert r.status_code == 201, r.text
    assert r.json()["duplicate"] is False
    rv = fresh.get("/review", headers=admin).json()
    assert rv["summary"]["open"] == 1 and rv["summary"]["false_positive"] == 1
    item = rv["items"][0]
    assert item["target_value"] == "SBIINB"  # normalised like reports (prefix dropped)
    assert item["flags"] == ["urgency", "kyc_request"]
    assert item["created_at"].endswith("+05:30")
    assert {s["flag"] for s in rv["flag_stats"]} == {"urgency", "kyc_request"}
    assert "text" not in item and "evidence" not in item  # nothing from the message itself


def test_duplicate_feedback_not_stored_twice(fresh, admin):
    h = device()
    b = body()
    assert fresh.post("/feedback", json=b, headers=h).json()["duplicate"] is False
    assert fresh.post("/feedback", json=b, headers=h).json()["duplicate"] is True
    assert fresh.get("/review", headers=admin).json()["summary"]["open"] == 1


def test_feedback_needs_consent_device_and_valid_reason(fresh):
    assert fresh.post("/feedback", json=body(consent=False), headers=device()).status_code == 422
    assert fresh.post("/feedback", json=body()).status_code == 400
    r = fresh.post("/feedback", json=body(kind="missed_scam", reason="known_sender"), headers=device())
    assert r.status_code == 422 and "lost_money" in r.json()["detail"]
    # phone numbers and links are never accepted as a shared target
    assert fresh.post("/feedback", json=body(target_type="phone", target_value="9876543210"), headers=device()).status_code == 422
    r = fresh.post("/feedback", json=body(target_type="upi_id", target_value="not a vpa"), headers=device())
    assert r.status_code == 422


def test_review_needs_token(fresh, admin):
    assert fresh.get("/review").status_code == 401
    assert fresh.get("/review", headers={"X-Admin-Token": "wrong"}).status_code == 401


def test_review_off_without_admin_token(fresh):
    r = fresh.get("/review", headers={"X-Admin-Token": "anything"})
    assert r.status_code == 503 and "ADMIN_TOKEN" in r.json()["detail"]


def test_accept_reject_and_flag_stats(fresh, admin):
    ids = []
    for flags in (["urgency"], ["urgency", "kyc_request"], ["kyc_request"]):
        r = fresh.post("/feedback", json=body(flags=flags), headers=device())
        ids.append(r.json()["feedback_id"])
    fresh.post("/feedback", json=body(kind="missed_scam", reason="lost_money", verdict="low_risk", score=10, flags=["urgency"]),
               headers=device())

    r = fresh.patch(f"/review/{ids[0]}", json={"status": "accepted", "note": "real bank SMS"}, headers=admin)
    assert r.status_code == 200 and r.json()["status"] == "accepted" and r.json()["reviewed_at"]
    assert fresh.patch(f"/review/{ids[2]}", json={"status": "rejected"}, headers=admin).status_code == 200
    assert fresh.patch("/review/nope", json={"status": "accepted"}, headers=admin).status_code == 404

    rv = fresh.get("/review", headers=admin).json()
    assert rv["summary"] == {"open": 2, "accepted": 1, "rejected": 1, "false_positive": 3, "missed_scam": 1}
    stats = {s["flag"]: s for s in rv["flag_stats"]}
    # the rejected one (kyc_request only) is not counted against its flags
    assert stats["urgency"] == {"flag": "urgency", "false_positive": 2, "missed_scam": 1, "accepted": 1}
    assert stats["kyc_request"]["false_positive"] == 1
    assert len(fresh.get("/review?status=open", headers=admin).json()["items"]) == 2


def test_delete_me_removes_feedback(fresh, admin):
    h = device()
    fresh.post("/feedback", json=body(), headers=h)
    r = fresh.delete("/me", headers=h)
    assert r.status_code == 200 and r.json()["deleted_feedback"] == 1
    assert fresh.get("/review", headers=admin).json()["summary"]["open"] == 0


def test_feedback_rate_limited(fresh):
    feedback_limiter.reset()
    h = device()
    codes = [fresh.post("/feedback", json=body(), headers=h).status_code for _ in range(21)]
    assert codes[-1] == 429
    feedback_limiter.reset()


def test_feedback_does_not_change_scoring(fresh):
    msg = {"kind": "text", "text": "Your KYC has expired, account will be blocked today. Update at bit.ly/x"}
    before = fresh.post("/check", json=msg).json()
    for _ in range(3):
        fresh.post("/feedback", json=body(check_id=str(uuid.uuid4()), flags=[f["id"] for f in before["flags"]]), headers=device())
    after = fresh.post("/check", json=msg).json()
    assert (after["score"], after["verdict"], [f["id"] for f in after["flags"]]) == (
        before["score"], before["verdict"], [f["id"] for f in before["flags"]])
