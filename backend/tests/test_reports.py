"""Community reports: anti-abuse rules (plan section 9), dashboard, DELETE /me."""
from __future__ import annotations

import uuid

from app.services.community import mask_target, report_limiter

from .conftest import device


def report(client, value="victim-test@ybl", headers=None, ip="10.0.0.1", **extra):
    body = {"target_type": "upi_id", "target_value": value, "scam_type": "refund_scan",
            "flags": ["qr_debit_claims_credit"], "channel": "qr", "consent": True}
    body.update(extra)
    h = dict(headers or device())
    h["X-Forwarded-For"] = ip
    return client.post("/reports", json=body, headers=h)


def test_first_report_counted_and_seen(empty_db):
    r = report(empty_db)
    assert r.status_code == 201
    body = r.json()
    assert body["counted"] is True and body["reason"] is None
    assert body["target"]["status"] == "seen"
    assert body["target"]["reports"] == 1
    assert body["target"]["first_seen"].endswith("+05:30")


def test_repeat_device_not_counted(empty_db):
    h = device()
    assert report(empty_db, headers=h).json()["counted"] is True
    second = report(empty_db, headers=h, ip="10.9.9.9").json()
    assert second["counted"] is False
    assert second["reason"] == "already_reported_from_this_device"
    assert second["target"]["reports"] == 1


def test_three_devices_one_network_not_community(empty_db):
    report(empty_db, ip="10.0.0.1")
    r2 = report(empty_db, ip="10.0.0.1").json()
    assert r2["counted"] is False and r2["reason"] == "same_network_today"
    r3 = report(empty_db, ip="10.0.0.1").json()
    assert r3["target"]["status"] == "seen"


def test_three_devices_two_networks_community(empty_db):
    report(empty_db, ip="10.0.0.1")
    report(empty_db, ip="10.0.0.2")
    r = report(empty_db, ip="10.0.0.3").json()
    assert r["target"]["status"] == "community"
    assert r["target"]["distinct_devices"] == 3


def test_cf_connecting_ip_preferred(empty_db):
    h = device()
    h["CF-Connecting-IP"] = "1.1.1.1"
    report(empty_db, headers=h, ip="10.0.0.1")
    h2 = device()
    h2["CF-Connecting-IP"] = "1.1.1.1"
    r = report(empty_db, headers=h2, ip="10.0.0.2").json()
    assert r["reason"] == "same_network_today"


def test_missing_device_id_400(empty_db):
    r = empty_db.post("/reports", json={"target_type": "upi_id", "target_value": "a@ybl", "scam_type": "fake_kyc",
                                         "consent": True})
    assert r.status_code == 400
    assert "X-Device-Id" in r.json()["detail"]
    assert empty_db.delete("/me").status_code == 400


def test_consent_required(empty_db):
    r = report(empty_db, consent=False)
    assert r.status_code == 422
    assert "privacy notice" in r.json()["detail"]


def test_invalid_target_422(empty_db):
    r = report(empty_db, value="not-a-upi-id")
    assert r.status_code == 422
    r = empty_db.post("/reports", headers=device(), json={"target_type": "phone", "target_value": "12345",
                                                          "scam_type": "fake_kyc", "consent": True})
    assert r.status_code == 422


def test_target_normalising(empty_db):
    body = {"target_type": "phone", "target_value": "098765-43210", "scam_type": "mistaken_credit", "consent": True}
    r = empty_db.post("/reports", headers=device(), json=body).json()
    assert r["target"]["value"] == "+919876543210"
    body = {"target_type": "sender_header", "target_value": "vm-kycupd-s", "scam_type": "fake_kyc", "consent": True}
    assert empty_db.post("/reports", headers=device(), json=body).json()["target"]["value"] == "KYCUPD"
    body = {"target_type": "url", "target_value": "HTTPS://Bit.LY/Abc/", "scam_type": "fake_kyc", "consent": True}
    assert empty_db.post("/reports", headers=device(), json=body).json()["target"]["value"] == "bit.ly/Abc"


def test_rate_limit_429(empty_db):
    report_limiter.reset()
    h = device()
    for i in range(10):
        assert report(empty_db, value=f"spam{i}@ybl", headers=h).status_code == 201
    r = report(empty_db, value="spam99@ybl", headers=h)
    assert r.status_code == 429
    assert r.json()["detail"]
    report_limiter.reset()


def test_delete_me(empty_db):
    h = device()
    report(empty_db, value="one@ybl", headers=h)
    report(empty_db, value="two@ybl", headers=h)
    other = report(empty_db, value="two@ybl", ip="10.0.0.2").json()
    assert other["target"]["reports"] == 2
    r = empty_db.delete("/me", headers=h)
    assert r.json() == {"deleted_reports": 2, "deleted_feedback": 0}
    after = report(empty_db, value="two@ybl", ip="10.0.0.3").json()
    assert after["target"]["reports"] == 2  # the other device's + this new one


def test_dashboard_shows_report_and_masks(empty_db):
    report(empty_db, value="brand-new-scam@ybl")
    d = empty_db.get("/dashboard").json()
    assert d["includes_sample_data"] is False
    assert d["totals"]["reports_today"] == 1
    assert d["top_scam_types"][0]["id"] == "refund_scan"
    t = d["new_targets_today"][0]
    assert t["masked"] is True and t["display"] == "br•••••@ybl" and t["status"] == "seen"
    assert d["recent_reports"][0]["target_display"] == "br•••••@ybl"
    assert d["generated_at"].endswith("+05:30")


def test_dashboard_unmasks_community(empty_db):
    for ip in ("10.0.0.1", "10.0.0.2", "10.0.0.3"):
        report(empty_db, value="now-public@ybl", ip=ip)
    d = empty_db.get("/dashboard").json()
    t = d["new_targets_today"][0]
    assert t["display"] == "now-public@ybl" and t["masked"] is False and t["status"] == "community"


def test_checks_counted_on_dashboard(empty_db):
    empty_db.post("/check", json={"kind": "text", "text": "hello, see you at 6 for dinner"})
    d = empty_db.get("/dashboard").json()
    assert d["totals"]["checks_today"] == 1
    assert d["totals"]["check_p95_ms"] is not None


def test_seed_dashboard(fresh):
    d = fresh.get("/dashboard").json()
    assert d["includes_sample_data"] is True
    assert len(d["top_scam_types"]) >= 5
    assert len(d["new_targets_today"]) == 3
    assert any(not t["masked"] for t in d["new_targets_today"])
    assert any(t["masked"] for t in d["new_targets_today"])


def test_check_shows_community_status_after_reports(empty_db):
    for ip in ("10.0.0.1", "10.0.0.2", "10.0.0.3"):
        report(empty_db, value="fresh-scammer@ybl", ip=ip)
    r = empty_db.post("/check", json={"kind": "upi", "upi_id": "fresh-scammer@ybl", "amount": 100}).json()
    assert r["targets"][0]["community_status"] == "community"
    assert "community_reported" in [f["id"] for f in r["flags"]]


def test_mask_shapes():
    assert mask_target("phone", "+919876543210") == "+91 98•••••210"
    assert mask_target("upi_id", "abcdef@ybl") == "ab•••••@ybl"
    assert mask_target("sender_header", "KYCUPD") == "KY••••"
    assert mask_target("url", "bit.ly/abc") == "bit•••••.ly"
    assert uuid.UUID(device()["X-Device-Id"])
