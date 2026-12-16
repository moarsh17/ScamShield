"""GET /health, GET /samples, GET /samples/<name>.png, POST /demo/reset, GET /pack (Track P)."""
from __future__ import annotations

import hmac
import re

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import db_ok, ensure_tables
from ..deps import client_ip, compute_net_hash, get_db
from ..engine.pack import get_pack
from ..models import Target
from ..samples import SAMPLES_DIR, public_samples
from ..schemas import Health, Sample
from ..seed import seed
from ..services.community import reset_all
from ..services.feedback import delete_all_feedback
from ..timeutil import to_ist_iso, utcnow

router = APIRouter(tags=["meta"])


@router.get("/health", response_model=Health)
def health() -> dict:
    s = get_settings()
    return {
        "status": "ok",
        "db": "ok" if db_ok() and ensure_tables() else "error",
        "mock_ai": s.mock_ai,
        "pack_version": get_pack().version,
        "app_name": s.app_name,
    }


@router.get("/samples", response_model=list[Sample], summary="6 demo inputs that work without AI")
def samples() -> list[dict]:
    return public_samples()


@router.get("/samples/{name}.png", summary="Sample images (QR codes etc.)", response_class=FileResponse)
def sample_image(name: str) -> FileResponse:
    if not re.fullmatch(r"[a-z0-9\-]{1,40}", name):
        raise HTTPException(status_code=404, detail="No such sample image.")
    path = SAMPLES_DIR / f"{name}.png"
    if not path.is_file():
        raise HTTPException(status_code=404, detail="No such sample image.")
    return FileResponse(path, media_type="image/png")


@router.post("/demo/reset", summary="Delete all reports/targets/check events/feedback and reload the seed")
def demo_reset(db: Session = Depends(get_db)) -> dict:
    if not get_settings().allow_demo_reset:
        raise HTTPException(status_code=403, detail="Demo reset is turned off.")
    reset_all(db)
    delete_all_feedback(db)
    seed(db)
    return {"status": "reset"}


@router.get("/pack", summary="The data the engine runs on (ETag = version)")
def pack(request: Request, db: Session = Depends(get_db)) -> Response:
    p = get_pack()
    etag = f'"{p.version}"'
    if request.headers.get("if-none-match", "").strip() in (etag, p.version):
        return Response(status_code=304, headers={"ETag": etag})
    reported = db.execute(select(Target).where(Target.status.in_(["community", "confirmed"]))).scalars().all()
    body = {
        "version": p.version,
        "generated_at": to_ist_iso(utcnow()),
        "rules": [{"id": rid, "weight": r["weight"], "severity": r["severity"]} for rid, r in p.rules.items()],
        "psp_handles": p.psp,
        "sender_headers": sorted(p.headers),
        "allowlist": list(p.allowlist.values()),
        "reported_targets": [{"type": t.target_type, "value": t.target_value, "status": t.status} for t in reported],
    }
    return JSONResponse(body, headers={"ETag": etag, "Cache-Control": "no-cache"})


@router.get("/debug/net-hash", include_in_schema=False)
def debug_net_hash(request: Request, x_admin_token: str | None = Header(default=None, alias="X-Admin-Token")) -> dict:
    """TEMPORARY (plan task 2.8): check that Wi-Fi and mobile data give different network hashes on
    the live URL. Off unless ADMIN_TOKEN is set. Remove after the check."""
    token = get_settings().admin_token
    if not token or not x_admin_token or not hmac.compare_digest(x_admin_token, token):
        raise HTTPException(status_code=404, detail="Not Found")
    return {"net_hash": compute_net_hash(client_ip(request))}
