"""Engine data types. The engine is pure Python: no database, no network."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class EngineInput:
    """One thing to check. Built by the router from any request shape.

    kind: text | upi | qr_text | qr_image | screenshot (what the user gave us).
    text: the message (SMS/WhatsApp text, or OCR text of a screenshot).
    context_text: the message that came with a QR.
    """

    kind: str
    text: str | None = None
    sender: str | None = None
    channel: str | None = None
    upi_id: str | None = None
    amount: float | None = None
    note: str | None = None
    request_type: str = "pay"  # pay | collect
    qr_text: str | None = None
    context_text: str | None = None
    qr_unreadable: bool = False
    ocr_failed: bool = False


@dataclass
class TargetInfo:
    status: str  # seen | community | confirmed
    reports: int
    top_scam_type: str | None = None


@dataclass
class Flag:
    id: str
    severity: str
    weight: float
    evidence: str
    en: str
    hi: str
    scam_type: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "severity": self.severity,
            "weight": self.weight,
            "evidence": self.evidence,
            "en": self.en,
            "hi": self.hi,
        }


@dataclass
class EngineResult:
    score: int
    verdict: str
    confidence: str
    scam_type: dict[str, str]  # {id, en, hi}
    flags: list[Flag]
    action: dict[str, str]
    explanation: dict[str, str]
    upi: dict[str, Any] | None
    targets: list[tuple[str, str]]
    engine_ms: float
    pack_version: str
    not_sure_reason: str | None = None
    extra: dict[str, Any] = field(default_factory=dict)
