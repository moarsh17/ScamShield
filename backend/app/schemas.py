"""Pydantic request/response models: the API contract (plan section 7, docs/contract.md). [shared file]"""
from __future__ import annotations

from typing import Annotated, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .engine.upi import is_valid_vpa

Channel = Literal["sms", "whatsapp", "call", "qr", "collect", "other"]
TargetType = Literal["upi_id", "phone", "sender_header", "url"]
ScamTypeId = Literal[
    "fake_kyc", "bill_disconnection", "refund_scan", "prize_lottery",
    "mistaken_credit", "otp_remote_access", "impersonation", "family_impersonation", "none",
]
Verdict = Literal["scam", "suspicious", "low_risk", "not_sure"]
CommunityStatus = Literal["none", "seen", "community", "confirmed"]


def _strip_required(v: str, max_len: int, what: str) -> str:
    v = (v or "").strip()
    if not v:
        raise ValueError(f"{what} is empty.")
    if len(v) > max_len:
        raise ValueError(f"{what} is too long (max {max_len:,} characters).")
    return v


def _strip_optional(v: str | None, max_len: int, what: str) -> str | None:
    if v is None:
        return None
    v = v.strip()
    if len(v) > max_len:
        raise ValueError(f"{what} is too long (max {max_len:,} characters).")
    return v or None


# ---------------------------------------------------------------- /check requests
class TextCheck(BaseModel):
    kind: Literal["text"]
    text: str = Field(description="SMS / WhatsApp text, 1-5,000 characters")
    sender: str | None = Field(default=None, description="What the SMS app shows, e.g. VM-SBIINB or +91 98765 43210")
    channel: Channel | None = None

    @field_validator("text")
    @classmethod
    def _text(cls, v: str) -> str:
        return _strip_required(v, 5000, "Text")

    @field_validator("sender")
    @classmethod
    def _sender(cls, v: str | None) -> str | None:
        return _strip_optional(v, 64, "Sender")


class UpiCheck(BaseModel):
    kind: Literal["upi"]
    upi_id: str
    amount: float | None = Field(default=None, ge=0, le=10_000_000)
    note: str | None = None
    request_type: Literal["collect", "pay"] = "pay"

    @field_validator("upi_id")
    @classmethod
    def _upi(cls, v: str) -> str:
        v = (v or "").strip().lower()
        if "@" not in v:
            raise ValueError("UPI ID must contain '@', like name@bank.")
        if not is_valid_vpa(v):
            raise ValueError("This doesn't look like a valid UPI ID.")
        return v

    @field_validator("note")
    @classmethod
    def _note(cls, v: str | None) -> str | None:
        return _strip_optional(v, 200, "Note")


class QrTextCheck(BaseModel):
    kind: Literal["qr_text"]
    qr_text: str = Field(description="Raw QR content, e.g. upi://pay?pa=...")
    context_text: str | None = Field(default=None, description="The message that came with the QR")

    @field_validator("qr_text")
    @classmethod
    def _qr(cls, v: str) -> str:
        return _strip_required(v, 2000, "QR text")

    @field_validator("context_text")
    @classmethod
    def _ctx(cls, v: str | None) -> str | None:
        return _strip_optional(v, 5000, "Context text")


CheckRequest = Annotated[Union[TextCheck, UpiCheck, QrTextCheck], Field(discriminator="kind")]


# ---------------------------------------------------------------- /check response
class Bilingual(BaseModel):
    en: str
    hi: str


class ScamType(BaseModel):
    id: ScamTypeId
    en: str
    hi: str


class FlagOut(BaseModel):
    id: str
    severity: Literal["critical", "high", "medium", "low", "info"]
    weight: float
    evidence: str
    en: str
    hi: str


class PspInfo(BaseModel):
    handle: str | None
    app: str | None
    known: bool


class UpiInfo(BaseModel):
    scheme: str
    payee_vpa: str | None
    payee_name: str | None
    payee_name_verified: bool = False
    amount: float | None
    currency: str | None
    note: str | None
    merchant_code: str | None
    is_merchant: bool
    psp: PspInfo


class TargetOut(BaseModel):
    type: TargetType
    value: str
    community_status: CommunityStatus
    reports: int


class Extracted(BaseModel):
    qr_text: str | None = None
    ocr_text: str | None = None


class Timing(BaseModel):
    engine: float
    ocr: int | None = None
    total: float


class CheckResult(BaseModel):
    check_id: str
    score: int
    verdict: Verdict
    confidence: Literal["high", "medium", "low"]
    scam_type: ScamType
    flags: list[FlagOut]
    action: Bilingual
    explanation: Bilingual
    upi: UpiInfo | None
    targets: list[TargetOut]
    extracted: Extracted
    timing_ms: Timing
    pack_version: str


# ---------------------------------------------------------------- /reports
class ReportRequest(BaseModel):
    target_type: TargetType
    target_value: str = Field(min_length=1, max_length=300)
    scam_type: ScamTypeId
    flags: list[Annotated[str, Field(max_length=64)]] = Field(default_factory=list, max_length=40)
    channel: Channel = "other"
    consent: bool

    @field_validator("consent")
    @classmethod
    def _consent(cls, v: bool) -> bool:
        if v is not True:
            raise ValueError("You must accept the privacy notice to report.")
        return v


class ReportTarget(BaseModel):
    type: TargetType
    value: str
    status: CommunityStatus
    reports: int
    distinct_devices: int
    first_seen: str | None


class ReportResponse(BaseModel):
    report_id: str
    counted: bool
    reason: Literal["already_reported_from_this_device", "same_network_today", "allowlisted_official_id"] | None
    target: ReportTarget


class DeleteMeResponse(BaseModel):
    deleted_reports: int
    deleted_feedback: int = 0


# ---------------------------------------------------------------- /feedback and /review
FeedbackKind = Literal["false_positive", "missed_scam"]
FEEDBACK_REASONS: dict[str, tuple[str, ...]] = {
    "false_positive": ("known_sender", "known_person", "real_shop", "expected", "other"),
    "missed_scam": ("lost_money", "asked_pin_otp", "fake_org", "other"),
}
ReviewStatus = Literal["open", "accepted", "rejected"]
InputKind = Literal["text", "upi", "qr_text", "qr_image", "screenshot"]


class FeedbackRequest(BaseModel):
    """'This result is wrong'. Never the message itself: only what the result already said."""

    check_id: str = Field(min_length=1, max_length=36)
    kind: FeedbackKind
    reason: str = Field(max_length=30)
    input_kind: InputKind
    verdict: Verdict
    score: int = Field(ge=0, le=100)
    scam_type: ScamTypeId
    flags: list[Annotated[str, Field(max_length=64)]] = Field(default_factory=list, max_length=40)
    ai_score: int | None = Field(default=None, ge=0, le=100)
    pack_version: str = Field(max_length=16)
    # Shared only if the user ticks the box. Business-style IDs only: no phone numbers or links.
    target_type: Literal["upi_id", "sender_header"] | None = None
    target_value: str | None = Field(default=None, max_length=300)
    consent: bool

    @field_validator("consent")
    @classmethod
    def _consent(cls, v: bool) -> bool:
        if v is not True:
            raise ValueError("You must accept the privacy notice to send feedback.")
        return v

    @field_validator("reason")
    @classmethod
    def _reason(cls, v: str, info) -> str:
        kind = info.data.get("kind")
        if kind and v not in FEEDBACK_REASONS[kind]:
            raise ValueError(f"must be one of: {', '.join(FEEDBACK_REASONS[kind])}")
        return v

    @field_validator("target_value")
    @classmethod
    def _target_value(cls, v: str | None) -> str | None:
        return _strip_optional(v, 300, "target_value")


class FeedbackResponse(BaseModel):
    feedback_id: str
    duplicate: bool


class ReviewItem(BaseModel):
    id: str
    created_at: str
    kind: FeedbackKind
    reason: str
    input_kind: str
    verdict: Verdict
    score: int
    scam_type: str
    flags: list[str]
    ai_score: int | None
    pack_version: str
    target_type: str | None
    target_value: str | None
    status: ReviewStatus
    reviewer_note: str | None
    reviewed_at: str | None


class FlagStat(BaseModel):
    flag: str
    false_positive: int
    missed_scam: int
    accepted: int


class ReviewSummary(BaseModel):
    open: int
    accepted: int
    rejected: int
    false_positive: int
    missed_scam: int


class ReviewList(BaseModel):
    summary: ReviewSummary
    flag_stats: list[FlagStat]
    items: list[ReviewItem]
    current_pack_version: str


class ReviewUpdate(BaseModel):
    status: ReviewStatus
    note: str | None = Field(default=None, max_length=300)


# ---------------------------------------------------------------- /dashboard
class Totals(BaseModel):
    reports_today: int
    checks_today: int
    check_p95_ms: float | None


class TopScamType(BaseModel):
    id: str
    en: str
    hi: str
    count: int


class NewTarget(BaseModel):
    type: TargetType
    display: str
    masked: bool
    status: CommunityStatus
    reports: int
    first_seen: str | None


class RecentReport(BaseModel):
    at: str | None
    scam_type: str
    target_display: str


class Dashboard(BaseModel):
    generated_at: str
    includes_sample_data: bool
    totals: Totals
    top_scam_types: list[TopScamType]
    new_targets_today: list[NewTarget]
    recent_reports: list[RecentReport]


# ---------------------------------------------------------------- meta
class Health(BaseModel):
    status: str
    db: Literal["ok", "error"]
    mock_ai: bool
    pack_version: str
    app_name: str


class SampleExpected(BaseModel):
    verdict: Verdict
    scam_type: ScamTypeId | None = None


class Sample(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: str
    title: str
    description: str
    kind: Literal["text", "upi", "qr_text", "qr", "screenshot"]
    payload: dict
    image_url: str | None
    expected: SampleExpected


# ---------------------------------------------------------------- /explain
class ExplainResult(BaseModel):
    score_before: int
    score_after: int
    verdict_before: Verdict
    verdict_after: Verdict
    ai_flags: list[FlagOut]
    explanation: Bilingual
    model: str | None
    ai_status: Literal["ok", "unavailable", "mock"]
    timing_ms: dict[str, float | int | None]
