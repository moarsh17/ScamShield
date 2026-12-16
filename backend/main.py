"""API entry point: app, CORS, error handlers, router registration.

Run locally:  venv\\Scripts\\python -m uvicorn main:app --reload --port 8000   (docs: /docs)
"""
from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import get_settings
from app.db import SessionLocal, init_db
from app.engine.pack import get_pack
from app.routers import check, dashboard, feedback, meta, reports
from app.samples import ensure_sample_images
from app.seed import seed_if_empty
from app.services.community import purge_old_net_hashes

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("app")
settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    get_pack()  # load and compile the data files once
    ensure_sample_images()
    try:
        for attempt in range(1, 4):  # a flaky first connection shouldn't leave tables missing
            try:
                init_db()
                break
            except Exception as exc:  # noqa: BLE001
                log.warning("Database setup attempt %d/3 failed: %s", attempt, exc.__class__.__name__)
                if attempt == 3:
                    raise
                await asyncio.sleep(2 * attempt)
        with SessionLocal() as db:
            purge_old_net_hashes(db)
            seeded = seed_if_empty(db)
            if seeded:
                log.info("Seeded %d demo reports", seeded)
    except Exception as exc:  # noqa: BLE001 - start anyway; /health shows db: error
        log.error("Database setup failed: %s: %s", exc.__class__.__name__, str(exc)[:200])
    yield


app = FastAPI(
    title=f"{settings.app_name} · UPI Scam Shield API",
    version="1.0.0",
    description="Checks SMS/WhatsApp text, UPI IDs, QR codes and screenshots for UPI scams. "
    "Rules decide; AI only reads screenshots. See docs/contract.md.",
    lifespan=lifespan,
)

# Registered before CORSMiddleware, so it sits INSIDE it: an unexpected error becomes a JSON 500 that still
# carries the CORS headers. (The @app.exception_handler(Exception) below runs in Starlette's outermost
# ServerErrorMiddleware, outside CORS: the browser can't read that response and the app showed
# "Can't reach the server" instead of the real error.)
@app.middleware("http")
async def unhandled_inside_cors(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception as exc:  # noqa: BLE001
        log.exception("Unhandled error: %s", exc.__class__.__name__)
        return JSONResponse(status_code=500, content={"detail": "Something went wrong on our side. Please try again."})


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-Device-Id", "X-Admin-Token", "If-None-Match"],
    expose_headers=["ETag"],
)


# ---------------------------------------------------------------- errors: always { "detail": "Readable message" }
def _readable(errors: list[dict]) -> str:
    parts: list[str] = []
    for e in errors[:3]:
        loc = [str(x) for x in e.get("loc", ()) if x not in ("body", "query", "header", "path", "form")]
        msg = str(e.get("msg", "Invalid value")).removeprefix("Value error, ")
        if e.get("type") == "missing":
            msg = "this field is required"
        elif e.get("type") == "union_tag_invalid":
            msg = "must be one of: text, upi, qr_text"
        elif e.get("type") == "union_tag_not_found":
            msg = "'kind' is required (text, upi or qr_text)"
        field = loc[-1] if loc else ""
        parts.append(f"{field}: {msg}" if field else msg)
    return "; ".join(parts) or "Invalid request."


@app.exception_handler(RequestValidationError)
async def validation_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": _readable(exc.errors())})


@app.exception_handler(StarletteHTTPException)
async def http_handler(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    detail = exc.detail if isinstance(exc.detail, str) else "Request failed."
    return JSONResponse(status_code=exc.status_code, content={"detail": detail}, headers=getattr(exc, "headers", None))


@app.exception_handler(Exception)
async def unhandled_handler(_: Request, exc: Exception) -> JSONResponse:
    log.exception("Unhandled error: %s", exc.__class__.__name__)
    return JSONResponse(status_code=500, content={"detail": "Something went wrong on our side. Please try again."})


app.include_router(meta.router)
app.include_router(check.router)
app.include_router(reports.router)
app.include_router(dashboard.router)
app.include_router(feedback.router)


@app.get("/", include_in_schema=False)
def root() -> dict:
    return {"app": settings.app_name, "docs": "/docs", "health": "/health"}
