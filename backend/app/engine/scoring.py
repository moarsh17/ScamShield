"""Score, verdict, confidence, scam type, action and explanation (plan section 8, 'Scoring').

score = round(100 * (1 - prod(1 - w))): stays 0-100, every flag can only raise it,
every point traces back to a flag.
"""
from __future__ import annotations

import math
from typing import Any

from .pack import Pack
from .types import Flag

SCAM_AT = 70
SUSPICIOUS_AT = 40


def compute_score(flags: list[Flag]) -> int:
    keep = math.prod(1.0 - max(0.0, min(1.0, f.weight)) for f in flags)
    return int(round(100 * (1 - keep) + 1e-9))


def verdict_for(score: int, not_sure: bool) -> str:
    if not_sure:
        return "not_sure"
    if score >= SCAM_AT:
        return "scam"
    if score >= SUSPICIOUS_AT:
        return "suspicious"
    return "low_risk"


def confidence_for(flags: list[Flag], verdict: str) -> str:
    if verdict == "not_sure":
        return "low"
    strong = [f for f in flags if f.severity in ("critical", "high")]
    if any(f.severity == "critical" for f in flags) or len(strong) >= 2:
        return "high"
    return "medium"


def scam_type_for(flags: list[Flag]) -> str:
    """Sum weights per scam type; highest wins; tie -> type of the strongest flag; none -> 'none'."""
    sums: dict[str, float] = {}
    for f in flags:
        if f.scam_type and f.weight > 0:
            sums[f.scam_type] = sums.get(f.scam_type, 0.0) + f.weight
    if not sums:
        return "none"
    top = max(sums.values())
    tied = {k for k, v in sums.items() if abs(v - top) < 1e-9}
    if len(tied) == 1:
        return tied.pop()
    for f in sorted(flags, key=lambda f: -f.weight):
        if f.scam_type in tied:
            return f.scam_type
    return sorted(tied)[0]


def scam_type_dict(pack: Pack, scam_type: str) -> dict[str, str]:
    t = pack.templates["scam_types"].get(scam_type) or pack.templates["scam_types"]["none"]
    return {"id": scam_type, "en": t["en"], "hi": t["hi"]}


def action_and_explanation(
    pack: Pack, verdict: str, scam_type: str, not_sure_reason: str | None, flags: list[Flag] | None = None
) -> tuple[dict[str, str], dict[str, str]]:
    tpl = pack.templates
    v = tpl["verdicts"][verdict]
    st = tpl["scam_types"].get(scam_type) or tpl["scam_types"]["none"]
    if verdict == "not_sure":
        reason = not_sure_reason or "too_short"
        action = dict(tpl["not_sure_actions"].get(reason) or tpl["verdicts"]["not_sure"])
        flag_text = tpl["flags"].get(reason, {"en": "", "hi": ""})
        explanation = {"en": f"{v['en']} {flag_text['en']}".strip(), "hi": f"{v['hi']} {flag_text['hi']}".strip()}
        return action, explanation
    flag_action = next((tpl.get("flag_actions", {})[f.id] for f in flags or [] if f.id in tpl.get("flag_actions", {})), None)
    if scam_type == "none" and flag_action:
        action = {"en": flag_action["en"], "hi": flag_action["hi"]}
    elif verdict == "low_risk":
        extra = tpl["low_risk_extra"]
        if scam_type == "none":
            action = {"en": extra["en"], "hi": extra["hi"]}
        else:
            action = {"en": f"{st['action_en']} {extra['en']}", "hi": f"{st['action_hi']} {extra['hi']}"}
    else:
        action = {"en": st["action_en"], "hi": st["action_hi"]}
    explanation = {"en": f"{v['en']} {st['explain_en']}", "hi": f"{v['hi']} {st['explain_hi']}"}
    return action, explanation


def finalize(pack: Pack, flags: list[Flag], payee: str | None) -> dict[str, Any]:
    """Turn fired flags into the scored result (without timing / UPI details)."""
    flags = list(flags)
    score = compute_score(flags)
    has_critical = any(f.severity == "critical" for f in flags)
    entry = pack.allowlist.get(payee) if payee else None
    if entry and not has_critical:
        score = min(score, 20)
        text = pack.templates["flags"]["allowlisted"]
        flags.append(
            Flag(
                id="allowlisted",
                severity="info",
                weight=0.0,
                evidence=f"{payee} · {entry.get('source_url', '')}".strip(" ·"),
                en=text["en"].replace("{org}", entry.get("org", "")),
                hi=text["hi"].replace("{org}", entry.get("org", "")),
            )
        )
    not_sure_reason = next((f.id for f in flags if pack.rules.get(f.id, {}).get("forces_not_sure")), None)
    verdict = verdict_for(score, not_sure_reason is not None)
    scam_type = scam_type_for(flags)
    action, explanation = action_and_explanation(pack, verdict, scam_type, not_sure_reason, flags)
    flags.sort(key=lambda f: -f.weight)  # stable: equal weights keep rule order
    return {
        "score": score,
        "verdict": verdict,
        "confidence": confidence_for(flags, verdict),
        "scam_type": scam_type_dict(pack, scam_type),
        "flags": flags,
        "action": action,
        "explanation": explanation,
        "not_sure_reason": not_sure_reason,
    }
