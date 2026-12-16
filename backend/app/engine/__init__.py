"""Scam-detection engine (Track E). Pure Python: no database, no network.

Public interface (plan section 7, 'Internal interfaces'):
    analyze(inp, community) -> EngineResult
    extract_targets(inp) -> list[(target_type, normalised_value)]
"""
from __future__ import annotations

import time
from typing import Any

from .pack import get_pack
from .rules import Ctx, run_rules
from .scoring import finalize
from .types import EngineInput, EngineResult, Flag, TargetInfo

__all__ = ["analyze", "extract_targets", "EngineInput", "EngineResult", "Flag", "TargetInfo", "rescore"]


def _psp(pack, vpa: str | None) -> dict[str, Any]:
    handle = vpa.partition("@")[2] if vpa else None
    app = pack.psp.get(handle) if handle else None
    return {"handle": handle, "app": app, "known": app is not None}


def _upi_info(c: Ctx) -> dict[str, Any] | None:
    u = c.upi
    if u is not None:
        return {
            "scheme": u.scheme,
            "payee_vpa": u.pa,
            "payee_name": u.pn,
            "payee_name_verified": False,
            "amount": u.am,
            "currency": u.cu,
            "note": u.tn,
            "merchant_code": u.mc,
            "is_merchant": u.is_merchant,
            "psp": _psp(c.pack, u.pa),
        }
    if c.inp.kind == "upi" and c.payee:
        return {
            "scheme": c.inp.request_type,
            "payee_vpa": c.payee,
            "payee_name": None,
            "payee_name_verified": False,
            "amount": c.inp.amount,
            "currency": "INR",
            "note": c.inp.note,
            "merchant_code": None,
            "is_merchant": False,
            "psp": _psp(c.pack, c.payee),
        }
    return None


def analyze(inp: EngineInput, community: dict[tuple[str, str], TargetInfo] | None = None) -> EngineResult:
    t0 = time.perf_counter()
    pack = get_pack()
    ctx = Ctx(inp, community, pack)
    flags = run_rules(ctx)
    out = finalize(pack, flags, ctx.payee)
    return EngineResult(
        score=out["score"],
        verdict=out["verdict"],
        confidence=out["confidence"],
        scam_type=out["scam_type"],
        flags=out["flags"],
        action=out["action"],
        explanation=out["explanation"],
        upi=_upi_info(ctx),
        targets=ctx.targets(),
        engine_ms=(time.perf_counter() - t0) * 1000,
        pack_version=pack.version,
        not_sure_reason=out["not_sure_reason"],
    )


def extract_targets(inp: EngineInput) -> list[tuple[str, str]]:
    return Ctx(inp, None, get_pack()).targets()


def rescore(flags: list[Flag], payee: str | None = None) -> dict[str, Any]:
    """Score an arbitrary flag list (used by /explain to add AI flags; the score can only go up)."""
    return finalize(get_pack(), flags, payee)
