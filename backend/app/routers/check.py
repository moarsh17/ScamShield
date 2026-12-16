"""POST /check, POST /check/image, POST /explain (Track E).

Flow: request -> EngineInput -> community lookup -> rules engine -> check_events row -> CheckResult.
The check's content is never stored; only an anonymous check_events row.
"""
from __future__ import annotations

import io
import logging
import re
import time
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from .. import ai
from ..deps import get_db
from ..engine import EngineInput, EngineResult, Flag, analyze, extract_targets, rescore
from ..engine.qr import decode_qr
from ..engine.targets import sender_kind
from ..schemas import CheckRequest, CheckResult, ExplainResult, QrTextCheck, TextCheck, UpiCheck
from ..services.community import lookup_targets, record_check_event

log = logging.getLogger("app.check")
router = APIRouter(tags=["check"])

MAX_IMAGE_BYTES = 5 * 1024 * 1024


def to_engine_input(req: TextCheck | UpiCheck | QrTextCheck) -> EngineInput:
    if isinstance(req, TextCheck):
        return EngineInput(kind="text", text=req.text, sender=req.sender, channel=req.channel)
    if isinstance(req, UpiCheck):
        return EngineInput(kind="upi", upi_id=req.upi_id, amount=req.amount, note=req.note,
                           request_type=req.request_type, channel="collect" if req.request_type == "collect" else None)
    return EngineInput(kind="qr_text", qr_text=req.qr_text, context_text=req.context_text, channel="qr")


def _community(db: Session, inp: EngineInput):
    targets = extract_targets(inp)
    try:
        return lookup_targets(db, targets)
    except Exception as exc:  # noqa: BLE001 - a DB hiccup must not break a check
        log.warning("community lookup failed: %s", exc.__class__.__name__)
        db.rollback()
        return {}


def run_check(db: Session, inp: EngineInput, t0: float, *, qr_text: str | None = None,
              ocr_text: str | None = None, ocr_ms: int | None = None) -> dict:
    community = _community(db, inp)
    result = analyze(inp, community)
    total = (time.perf_counter() - t0) * 1000
    try:
        record_check_event(db, input_kind=inp.kind, scam_type=result.scam_type["id"], score=result.score,
                           verdict=result.verdict, latency_ms=total)
    except Exception as exc:  # noqa: BLE001
        log.warning("record_check_event failed: %s", exc.__class__.__name__)
        db.rollback()
    return build_result(result, community, total, qr_text=qr_text, ocr_text=ocr_text, ocr_ms=ocr_ms)


def build_result(result: EngineResult, community: dict, total_ms: float, *, qr_text=None, ocr_text=None, ocr_ms=None) -> dict:
    targets = []
    for ttype, value in result.targets:
        info = community.get((ttype, value))
        targets.append({
            "type": ttype,
            "value": value,
            "community_status": info.status if info else "none",
            "reports": info.reports if info else 0,
        })
    return {
        "check_id": str(uuid.uuid4()),
        "score": result.score,
        "verdict": result.verdict,
        "confidence": result.confidence,
        "scam_type": result.scam_type,
        "flags": [f.to_dict() for f in result.flags],
        "action": result.action,
        "explanation": result.explanation,
        "upi": result.upi,
        "targets": targets,
        "extracted": {"qr_text": qr_text, "ocr_text": ocr_text},
        "timing_ms": {"engine": round(result.engine_ms, 2), "ocr": ocr_ms, "total": round(total_ms, 2)},
        "pack_version": result.pack_version,
    }


@router.post("/check", response_model=CheckResult, summary="Check text, a UPI ID, or raw QR text")
def check(req: CheckRequest, db: Session = Depends(get_db)) -> dict:
    t0 = time.perf_counter()
    return run_check(db, to_engine_input(req), t0)


def sniff_image(data: bytes) -> str | None:
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(data) > 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def _read_image(file: UploadFile) -> tuple[bytes, str]:
    data = file.file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image is too big (max 5 MB).")
    if not data:
        raise HTTPException(status_code=422, detail="file: the uploaded file is empty.")
    mime = sniff_image(data)
    if mime is None:
        raise HTTPException(status_code=415, detail="Not an image. Upload a PNG, JPEG or WebP picture.")
    try:
        from PIL import Image

        Image.open(io.BytesIO(data)).verify()
    except Exception:  # noqa: BLE001
        raise HTTPException(status_code=415, detail="This image file is damaged or unsupported.") from None
    return data, mime


def _form_text(value: str | None, max_len: int, name: str) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if len(value) > max_len:
        raise HTTPException(status_code=422, detail=f"{name}: too long (max {max_len:,} characters).")
    return value or None


@router.post("/check/image", response_model=CheckResult, summary="Check a QR image or a screenshot")
def check_image(
    file: UploadFile = File(..., description="PNG / JPEG / WebP, max 5 MB"),
    kind: Literal["qr", "screenshot"] = Form(...),
    context_text: str | None = Form(default=None),
    sender: str | None = Form(default=None),
    db: Session = Depends(get_db),
) -> dict:
    t0 = time.perf_counter()
    data, mime = _read_image(file)
    context_text = _form_text(context_text, 5000, "context_text")
    sender = _form_text(sender, 64, "sender")

    if kind == "qr":
        qr_text = decode_qr(data)
        inp = EngineInput(kind="qr_image", qr_text=qr_text, context_text=context_text, sender=sender,
                          channel="qr", qr_unreadable=qr_text is None)
        return run_check(db, inp, t0, qr_text=qr_text)

    ocr = ai.ocr_screenshot(data, mime)
    qr_text = decode_qr(data)
    text = ocr.text if ocr.ok and ocr.text.strip() else None
    if text and not sender:
        # SMS screenshots usually show the sender (VM-SBIINB / +91 98...) on the first line.
        first_line = text.strip().splitlines()[0].strip()
        if sender_kind(first_line):
            sender = first_line
    inp = EngineInput(kind="screenshot", text=text, qr_text=qr_text, context_text=context_text, sender=sender,
                      ocr_failed=text is None and qr_text is None)
    return run_check(db, inp, t0, qr_text=qr_text, ocr_text=text, ocr_ms=ocr.ms)


# ---------------------------------------------------------------- /explain (Phase 3)
AI_WEIGHTS = {"low": 0.15, "medium": 0.3, "high": 0.4}  # AI flags can never be 'critical'
MAX_AI_FLAGS = 3


def _norm_ws(s: str) -> str:
    return " ".join((s or "").split()).casefold()


def verify_ai_flags(raw_flags: list[dict], input_text: str, existing_ids: set[str]) -> list[Flag]:
    """Keep only AI flags whose quote appears word for word in the input. Cap weights."""
    haystack = _norm_ws(input_text)
    out: list[Flag] = []
    for f in raw_flags:
        quote = f.get("quote")
        en, hi = f.get("en"), f.get("hi")
        if not isinstance(quote, str) or not isinstance(en, str) or not isinstance(hi, str):
            continue
        q = _norm_ws(quote)
        if len(q) < 3 or q not in haystack:
            continue  # invented quote -> dropped
        severity = f.get("severity") if f.get("severity") in AI_WEIGHTS else "low"
        fid = "ai_" + re.sub(r"[^a-z0-9_]", "", str(f.get("id", "flag")).lower().replace(" ", "_"))[:40]
        if fid in existing_ids or any(o.id == fid for o in out):
            continue
        out.append(Flag(id=fid, severity=severity, weight=AI_WEIGHTS[severity], evidence=quote.strip()[:120],
                        en=en.strip()[:200], hi=hi.strip()[:200], scam_type=None))
        if len(out) >= MAX_AI_FLAGS:
            break
    return out


def _input_text(inp: EngineInput) -> str:
    return "\n".join(p for p in (inp.text, inp.context_text, inp.note, inp.qr_text, inp.upi_id) if p)


@router.post("/explain", response_model=ExplainResult, summary="Rules + an AI second opinion (score can only go up)")
def explain(req: CheckRequest, db: Session = Depends(get_db)) -> dict:
    t0 = time.perf_counter()
    inp = to_engine_input(req)
    result = analyze(inp, _community(db, inp))
    text = _input_text(inp)
    opinion = ai.second_opinion(text, [f.id for f in result.flags])
    ai_flags = verify_ai_flags(opinion.flags, text, {f.id for f in result.flags})

    base_flags = [f for f in result.flags if f.id != "allowlisted"]
    payee = result.upi["payee_vpa"] if result.upi else None
    after = rescore(base_flags + ai_flags, payee)
    score_after = max(result.score, after["score"])
    verdict_after = after["verdict"] if score_after == after["score"] else result.verdict

    explanation = after["explanation"]
    if opinion.status == "ok" and opinion.explanation:
        explanation = {"en": opinion.explanation["en"][:400], "hi": opinion.explanation["hi"][:400]}
    return {
        "score_before": result.score,
        "score_after": score_after,
        "verdict_before": result.verdict,
        "verdict_after": verdict_after,
        "ai_flags": [f.to_dict() for f in ai_flags],
        "explanation": explanation,
        "model": opinion.model,
        "ai_status": opinion.status,
        "timing_ms": {"ai": opinion.ms, "total": round((time.perf_counter() - t0) * 1000, 2)},
    }
