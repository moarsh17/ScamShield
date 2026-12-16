"""Every rule from plan section 8. Each rule fires at most once per check and quotes its evidence
from the original input. Weights, severities and words live in app/data/*.json.
"""
from __future__ import annotations

import re
from collections.abc import Callable

from .normalize import Text, ident_has_word
from .pack import Brand, Pack
from .targets import (
    VPA_IN_TEXT_RE,
    Url,
    find_phones,
    find_urls,
    find_vpas,
    normalize_header,
    normalize_phone,
    sender_kind,
)
from .types import EngineInput, Flag, TargetInfo
from .upi import UpiLink, parse_upi

REF_RE = re.compile(
    r"(?:upi\s*ref(?:erence)?|ref(?:erence)?|utr|rrn|txn\s*id)\.?\s*(?:no\.?|number|#)?\s*[:.\-]?\s*(\d{3,20})(?!\d)"
)
_PUNCT = ".,;:!?\"'()[]{}<>|-–—…"


class _SafeDict(dict):
    def __missing__(self, key: str) -> str:
        return "{" + key + "}"


def inr(amount: float | None) -> str | None:
    """₹ with Indian digit grouping: 4999 -> ₹4,999; 100000 -> ₹1,00,000."""
    if amount is None:
        return None
    whole = int(amount)
    paise = int(round((amount - whole) * 100))
    s = str(whole)
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        groups: list[str] = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        s = ",".join(groups + [tail])
    return f"₹{s}" + (f".{paise:02d}" if paise else "")


class Ctx:
    """Everything the rules need, computed once per check."""

    def __init__(self, inp: EngineInput, community: dict[tuple[str, str], TargetInfo] | None, pack: Pack):
        self.inp = inp
        self.pack = pack
        self.community = community or {}

        # What the person read: the message itself and/or the message that came with a QR.
        self.main: list[Text] = []
        if inp.text and inp.text.strip():
            self.main.append(Text(inp.text, "text"))
        if inp.context_text and inp.context_text.strip():
            self.main.append(Text(inp.context_text, "context"))
        self.note = Text(inp.note, "note") if inp.note and inp.note.strip() else None

        # QR content
        self.qr_raw = inp.qr_text.strip() if inp.qr_text and inp.qr_text.strip() else None
        self.upi: UpiLink | None = None
        self.qr_kind: str | None = None
        self.qr_seg: Text | None = None
        if self.qr_raw:
            link = parse_upi(self.qr_raw)
            if link is not None:
                self.upi = link
                self.qr_kind = "upi" if link.valid else "upi_invalid"
            elif re.match(r"(?i)^https?://", self.qr_raw):
                self.qr_kind = "url"
                self.qr_seg = Text(self.qr_raw, "qr")
            elif self.qr_raw.startswith("000201"):
                self.qr_kind = "bharat"
            else:
                self.qr_kind = "text"
                self.qr_seg = Text(self.qr_raw, "qr")
        self.valid_upi = self.upi if self.upi and self.upi.valid else None
        self.tn = Text(self.upi.tn, "qr_note") if self.upi and self.upi.tn else None
        self.pn = Text(self.upi.pn, "qr_name") if self.upi and self.upi.pn else None

        self.segments: list[Text] = self.main + [s for s in (self.note, self.tn, self.qr_seg) if s]

        # Payee and amount
        self.payee: str | None = None
        self.amount: float | None = None
        if self.valid_upi:
            self.payee = self.valid_upi.pa
            self.amount = self.valid_upi.am
        elif inp.kind == "upi" and inp.upi_id:
            self.payee = inp.upi_id.strip().lower()
            self.amount = inp.amount
        self.is_collect = inp.kind == "upi" and inp.request_type == "collect"

        # Targets found anywhere
        self.vpas: list[str] = [self.payee] if self.payee else []
        self.urls: list[Url] = []
        for seg in self.segments:
            for v in find_vpas(seg.clean):
                if v not in self.vpas:
                    self.vpas.append(v)
            for u in find_urls(seg.clean, pack.bare_tlds):
                if all(u.normalized != o.normalized for o in self.urls):
                    self.urls.append(u)

        self.sender = (inp.sender or "").strip() or None
        self.sender_kind = sender_kind(self.sender)
        self.sender_header = normalize_header(self.sender) if self.sender_kind == "header" else None
        self.sender_phone = normalize_phone(self.sender) if self.sender_kind == "phone" else None
        self.phones: list[str] = [self.sender_phone] if self.sender_phone else []
        for seg in self.main:
            for p in find_phones(seg.clean):
                if p not in self.phones:
                    self.phones.append(p)

        self.is_electricity = bool(self.find("electricity_context")) or any(
            b.id == "electricity" for b in self.brands_in(self.segments)
        )
        # A KYC story: KYC words in the message / note, or "kyc" in the payee's UPI ID (sbi.kyc.update@ybl).
        # Rules with a kyc_scam_type then count towards fake_kyc instead of their usual type.
        self.is_kyc = bool(self.find("kyc_request")) or bool(
            self.payee and ident_has_word(self.payee.split("@")[0], "kyc")
        )

    # ---- helpers -------------------------------------------------------------------------
    def find(self, key: str, segments: list[Text] | None = None) -> tuple[Text, int, int] | None:
        patterns = self.pack.keywords[key]
        for seg in self.segments if segments is None else segments:
            best: tuple[int, int] | None = None
            for p in patterns:
                hit = seg.search(p)
                if hit and (best is None or hit[0] < best[0]):
                    best = hit
            if best:
                return seg, best[0], best[1]
        return None

    def evidence(self, key: str, segments: list[Text] | None = None) -> str | None:
        hit = self.find(key, segments)
        return hit[0].quote(hit[1], hit[2]) if hit else None

    def brands_in(self, segments: list[Text], kinds: tuple[str, ...] | None = None) -> list[Brand]:
        found: list[tuple[int, Brand]] = []
        for brand in self.pack.brands:
            if kinds and brand.kind not in kinds:
                continue
            for seg_i, seg in enumerate(segments):
                hit = next((h for h in (seg.search(p) for p in brand.patterns) if h), None)
                if hit:
                    found.append((seg_i * 100000 + hit[0], brand))
                    break
        return [b for _, b in sorted(found, key=lambda x: x[0])]

    def org_claim(self, segments: list[Text]) -> str | None:
        """Evidence that the text claims to come from an organisation (bank, govt, utility...)."""
        ev = self.evidence("org_claim", segments)
        if ev:
            return ev
        for seg in segments:
            for brand in self.pack.brands:
                if brand.kind in ("bank", "govt", "utility"):
                    for p in brand.patterns:
                        hit = seg.search(p)
                        if hit:
                            return seg.quote(*hit)
        return None

    def targets(self) -> list[tuple[str, str]]:
        out: list[tuple[str, str]] = []
        for v in self.vpas:
            out.append(("upi_id", v))
        for p in self.phones:
            out.append(("phone", p))
        if self.sender_header:
            out.append(("sender_header", self.sender_header))
        for u in self.urls:
            out.append(("url", u.normalized))
        seen: set[tuple[str, str]] = set()
        return [t for t in out if not (t in seen or seen.add(t))]

    def flag(self, rule_id: str, evidence: str, params: dict | None = None, scam_type: str | None = None) -> Flag:
        rule = self.pack.rules[rule_id]
        text = self.pack.templates["flags"][rule_id]
        p = _SafeDict(params or {})
        return Flag(
            id=rule_id,
            severity=rule["severity"],
            weight=float(rule["weight"]),
            evidence=evidence,
            en=text["en"].format_map(p),
            hi=text["hi"].format_map(p),
            scam_type=scam_type if scam_type is not None else rule.get("scam_type"),
        )

    def amount_params(self) -> dict[str, str]:
        fill = self.pack.templates["fill"]["amount_unknown"]
        a = inr(self.amount) if self.amount else None
        return {"amount_en": a or fill["en"], "amount_hi": a or fill["hi"]}

    def scam_type_for(self, rule_id: str) -> str | None:
        rule = self.pack.rules[rule_id]
        if self.is_electricity and rule.get("electricity_scam_type"):
            return rule["electricity_scam_type"]
        if self.is_kyc and rule.get("kyc_scam_type"):
            return rule["kyc_scam_type"]
        return rule.get("scam_type")


# ---- message-text rules ------------------------------------------------------------------
def r_urgency(c: Ctx) -> Flag | None:
    ev = c.evidence("urgency")
    return c.flag("urgency", ev) if ev else None


def r_threat_block(c: Ctx) -> Flag | None:
    ev = c.evidence("threat_block")
    return c.flag("threat_block", ev, scam_type=c.scam_type_for("threat_block")) if ev else None


def r_kyc_request(c: Ctx) -> Flag | None:
    ev = c.evidence("kyc_request")
    return c.flag("kyc_request", ev) if ev else None


def r_kyc_with_link(c: Ctx) -> Flag | None:
    """KYC request + a risky link (short link, raw IP, .apk, brand look-alike) together. An official
    bank domain is not a risky link, so a real "complete KYC at onlinesbi.sbi" notice doesn't fire."""
    if not c.evidence("kyc_request"):
        return None
    link = r_suspicious_link(c)
    return c.flag("kyc_with_link", link.evidence) if link else None


def r_receive_by_scan(c: Ctx) -> Flag | None:
    # Bank warnings say "never approve a request to receive money": skip negated matches.
    ev = _request_not_warning(c, "receive_by_scan", c.segments)
    return c.flag("receive_by_scan", ev) if ev else None


def _negation_words(c: Ctx) -> set[str]:
    neg = c.pack.raw["keywords.json"]["negation"]
    words: set[str] = set()
    for key in ("en", "hi", "hinglish"):
        for w in neg.get(key, []):
            words.update(w.lower().split())
    words.discard("do")
    return words


_NOT_A_WARNING = {"worry", "worried", "tension", "problem", "panic", "fikar", "fikr", "chinta", "ghabraiye", "ghabrao", "चिंता", "घबराएं", "घबराइए", "फिक्र"}


def _request_not_warning(c: Ctx, key: str, segments: list[Text] | None = None) -> str | None:
    """Evidence for `key`, skipping warnings: a negation among the 2 words before
    (or inside) the match means "do not share / never approve", not a request."""
    neg = _negation_words(c)
    for seg in segments if segments is not None else c.main + ([c.note] if c.note else []):
        for p in c.pack.keywords[key]:
            for start, end, variant in seg.finditer(p):
                # Look 5 words back ("HDFC never asks you to approve…"), but "don't worry, just
                # share your OTP" is still a request: a negation followed by worry-words doesn't count.
                words = [w.strip(_PUNCT) for w in variant[:start].split()[-5:]]
                words += [w.strip(_PUNCT) for w in variant[start:end].split()]
                if any(w in neg and (i + 1 >= len(words) or words[i + 1] not in _NOT_A_WARNING)
                       for i, w in enumerate(words)):
                    continue
                return seg.quote(start, end)
    return None


def r_otp_pin_request(c: Ctx) -> Flag | None:
    ev = _request_not_warning(c, "otp_pin_request")
    return c.flag("otp_pin_request", ev) if ev else None


def r_approve_request(c: Ctx) -> Flag | None:
    """A message telling you to approve a UPI request (e.g. "approve the Rs 1 request to
    keep your pension"). Approving a request always sends your money out."""
    if c.inp.kind == "upi":
        return None  # the request itself is checked by collect_from_org
    ev = _request_not_warning(c, "approve_request")
    return c.flag("approve_request", ev) if ev else None


def r_job_offer(c: Ctx) -> Flag | None:
    ev = c.evidence("job_offer", c.main)
    return c.flag("job_offer", ev) if ev else None


def r_remote_access_app(c: Ctx) -> Flag | None:
    ev = c.evidence("remote_access_app")
    return c.flag("remote_access_app", ev) if ev else None


def r_prize_words(c: Ctx) -> Flag | None:
    ev = c.evidence("prize_words")
    return c.flag("prize_words", ev) if ev else None


def r_advance_fee(c: Ctx) -> Flag | None:
    ev = c.evidence("advance_fee")
    return c.flag("advance_fee", ev) if ev else None


def r_mistaken_credit_return(c: Ctx) -> Flag | None:
    credit = c.evidence("credit_words", c.main)
    ret = c.evidence("return_words", c.main)
    # The trick is "sent BY MISTAKE, send it back". A loan between friends ("sent 500, return it
    # tomorrow") has no mistake claim and must not fire.
    if credit and ret and c.find("mistake_words", c.main):
        ev = f'"{credit}" … "{ret}"' if credit != ret else f'"{ret}"'
        return c.flag("mistaken_credit_return", ev)
    return None


def r_fake_credit_format(c: Ctx) -> Flag | None:
    hit = c.find("credit_alert", c.main)
    if not hit:
        return None
    seg = hit[0]
    why = c.pack.templates["fill"]["credit_why"]
    if c.sender_kind == "phone":
        return c.flag(
            "fake_credit_format",
            f'"{seg.quote(hit[1], hit[2])}" from {c.sender}',
            {"why_en": why["mobile"]["en"], "why_hi": why["mobile"]["hi"]},
        )
    for m in REF_RE.finditer(seg.low):
        if len(m.group(1)) != 12:
            return c.flag(
                "fake_credit_format",
                seg.quote(m.start(), m.end()),
                {"why_en": why["ref"]["en"], "why_hi": why["ref"]["hi"]},
            )
    return None


# ---- sender rules -------------------------------------------------------------------------
def r_sender_mobile_claims_org(c: Ctx) -> Flag | None:
    if c.sender_kind != "phone":
        return None
    ev = c.org_claim(c.main)
    if not ev:
        return None
    return c.flag(
        "sender_mobile_claims_org",
        f'"{ev}" from {c.sender}',
        scam_type=c.scam_type_for("sender_mobile_claims_org"),
    )


def r_sender_header_unknown(c: Ctx) -> Flag | None:
    if c.sender_header and c.sender_header not in c.pack.headers:
        return c.flag("sender_header_unknown", c.sender or c.sender_header, {"header": c.sender_header})
    return None


def _without_ids(segments: list[Text]) -> list[Text]:
    """The same text with UPI IDs blanked out. A real HDFC alert paying "swiggy@icici" names
    ICICI only as the payee's bank, not as the sender, so it must not count as a bank mismatch."""
    return [Text(VPA_IN_TEXT_RE.sub(" ", s.raw), s.label) for s in segments]


def r_header_bank_mismatch(c: Ctx) -> Flag | None:
    if not c.sender_header or c.sender_header not in c.pack.headers:
        return None
    header_brand = c.pack.brand_by_id.get(c.pack.headers[c.sender_header])
    banks = c.brands_in(_without_ids(c.main), kinds=("bank",))
    if not header_brand or not banks or any(b.id == header_brand.id for b in banks):
        return None
    other = banks[0]
    return c.flag(
        "header_bank_mismatch",
        f"{c.sender} · \"{other.words[0].upper()}\"",
        {"header_bank": header_brand.name, "text_bank": other.name},
    )


# ---- link rules ---------------------------------------------------------------------------
def _brand_in_host(c: Ctx, host: str) -> Brand | None:
    if any(host.endswith(s) for s in c.pack.official_suffixes):
        return None
    name_part = host.rsplit(".", 1)[0]
    for brand in c.pack.brands:
        if any(ident_has_word(name_part, w) for w in brand.ident):
            if any(host == d or host.endswith("." + d) for d in brand.domains):
                return None
            return brand
    return None


def r_suspicious_link(c: Ctx) -> Flag | None:
    why = c.pack.templates["fill"]["link_why"]
    best: tuple[int, Url, str, Brand | None] | None = None
    order = ["apk", "raw_ip", "shortener", "brand_domain", "http"]
    for u in c.urls:
        reasons: list[tuple[str, Brand | None]] = []
        if u.path.lower().split("?")[0].endswith(".apk"):
            reasons.append(("apk", None))
        if u.is_ip:
            reasons.append(("raw_ip", None))
        host = u.host.removeprefix("www.")
        if host in c.pack.shorteners:
            reasons.append(("shortener", None))
        brand = None if u.is_ip else _brand_in_host(c, host)
        if brand:
            reasons.append(("brand_domain", brand))
        if u.is_http:
            reasons.append(("http", None))
        for reason, b in reasons:
            rank = order.index(reason)
            if best is None or rank < best[0]:
                best = (rank, u, reason, b)
    if not best:
        return None
    _, u, reason, brand = best
    brand_name = brand.name if brand else ""
    return c.flag(
        "suspicious_link",
        u.raw,
        {
            "why_en": why[reason]["en"].replace("{brand}", brand_name),
            "why_hi": why[reason]["hi"].replace("{brand}", brand_name),
        },
    )


# ---- UPI / QR rules -----------------------------------------------------------------------
def r_qr_debit_claims_credit(c: Ctx) -> Flag | None:
    u = c.valid_upi
    if not u or u.scheme != "pay":
        return None
    hit = c.find("credit_claim", c.main + ([c.tn] if c.tn else []))
    if not hit:
        return None
    quote = hit[0].quote(hit[1], hit[2], extra_words=2)
    am = f" am={u.params.get('am')}" if u.params.get("am") else ""
    return c.flag("qr_debit_claims_credit", f'upi://pay …{am} · "{quote}"', c.amount_params())


def r_mandate_qr(c: Ctx) -> Flag | None:
    u = c.valid_upi
    if not u or u.scheme != "mandate":
        return None
    am = f" am={u.params.get('am')}" if u.params.get("am") else ""
    return c.flag("mandate_qr", f"upi://mandate …{am} pa={u.pa}")


def r_collect_from_org(c: Ctx) -> Flag | None:
    if not c.is_collect or not c.payee:
        return None
    name = c.payee.split("@")[0]
    words = [w for w in c.pack.raw["keywords.json"]["collect_org_words"]["en"]]
    words += [w for b in c.pack.brands for w in b.ident]
    hit_word = next((w for w in words if ident_has_word(name, w)), None)
    scam_type = c.scam_type_for("collect_from_org")
    if hit_word:
        return c.flag("collect_from_org", f"collect request from {c.payee}", c.amount_params(), scam_type=scam_type)
    if c.note:
        ev = c.evidence("collect_org_words", [c.note]) or (
            c.org_claim([c.note]) if c.brands_in([c.note]) else None
        )
        if ev:
            return c.flag("collect_from_org", f'collect request · note "{ev}"', c.amount_params(), scam_type=scam_type)
    return None


def r_collect_request(c: Ctx) -> Flag | None:
    """Any collect request takes money out. Weak alone; collect_from_org covers the org case."""
    if not c.is_collect or not c.payee or r_collect_from_org(c):
        return None
    amt = f"{inr(c.amount)} " if c.amount else ""
    return c.flag("collect_request", f"collect request · {amt}to {c.payee}", c.amount_params())


def r_relation_claim(c: Ctx) -> Flag | None:
    ev = c.evidence("relation_claim")
    return c.flag("relation_claim", f'"{ev}"') if ev else None


def r_lookalike_handle(c: Ctx) -> Flag | None:
    fill = c.pack.templates["fill"]["app_unknown"]
    for vpa in c.vpas:
        name, _, handle = vpa.partition("@")
        for brand in c.pack.brands:
            if brand.kind == "utility" or (brand.kind == "company" and not brand.handles):
                continue
            if handle in brand.handles:
                continue
            if any(ident_has_word(name, w) for w in brand.ident):
                app = c.pack.psp.get(handle)
                return c.flag(
                    "lookalike_handle",
                    vpa,
                    {
                        "brand": brand.name,
                        "handle": handle,
                        "app_en": app or fill["en"],
                        "app_hi": app or fill["hi"],
                    },
                )
    return None


def r_unknown_psp_handle(c: Ctx) -> Flag | None:
    for vpa in c.vpas:
        handle = vpa.partition("@")[2]
        if handle not in c.pack.psp:
            return c.flag("unknown_psp_handle", vpa, {"handle": handle})
    return None


def r_name_not_verified(c: Ctx) -> Flag | None:
    if not c.valid_upi or not c.pn:
        return None
    if c.brands_in([c.pn]) or c.find("org_claim", [c.pn]) or c.find("collect_org_words", [c.pn]):
        return c.flag("name_not_verified", f'pn="{c.valid_upi.pn}"', {"name": c.valid_upi.pn})
    return None


def r_org_but_personal(c: Ctx) -> Flag | None:
    u = c.valid_upi
    if not u or u.scheme != "pay" or u.is_merchant:
        return None
    named = [s for s in (c.pn, c.tn) if s]
    brands = c.brands_in(named + c.main)
    claim = brands or c.org_claim(named + c.main)
    if not claim:
        return None
    unknown = c.pack.templates["fill"]["org_unknown"]
    org_en = brands[0].name if brands else unknown["en"]
    org_hi = brands[0].name if brands else unknown["hi"]
    mc = f"mc={u.mc}" if u.mc else "no merchant code"
    return c.flag("org_but_personal", f"{mc} · pa={u.pa}", {"org_en": org_en, "org_hi": org_hi})


def r_prefilled_amount_refund(c: Ctx) -> Flag | None:
    if not c.amount or c.amount <= 0:
        return None
    if not (c.valid_upi or c.is_collect):
        return None
    ev = c.evidence("refund_words")
    if not ev:
        return None
    return c.flag("prefilled_amount_refund", f'{inr(c.amount)} · "{ev}"', c.amount_params())


# ---- community rules ----------------------------------------------------------------------
def r_community(c: Ctx) -> Flag | None:
    reported: list[tuple[tuple[str, str], TargetInfo]] = []
    seen: list[tuple[tuple[str, str], TargetInfo]] = []
    for t in c.targets():
        info = c.community.get(t)
        if not info:
            continue
        (reported if info.status in ("community", "confirmed") else seen).append((t, info))
    if reported:
        (ttype, value), info = max(reported, key=lambda x: x[1].reports)
        return c.flag(
            "community_reported",
            f"{value} · {info.reports} reports",
            {"count": info.reports, "target": value},
            scam_type=info.top_scam_type,
        )
    if seen:
        (ttype, value), info = max(seen, key=lambda x: x[1].reports)
        return c.flag("community_seen", f"{value} · {info.reports} report(s)", {"target": value})
    return None


# ---- info flags (input couldn't be read / isn't a payment) --------------------------------
def r_info(c: Ctx) -> list[Flag]:
    out: list[Flag] = []
    inp = c.inp
    if inp.qr_unreadable:
        out.append(c.flag("qr_unreadable", "no QR code found in the image"))
    if inp.ocr_failed:
        out.append(c.flag("ocr_failed", "no readable text in the image"))
    if inp.kind in ("text", "screenshot") and inp.text and not inp.ocr_failed and not c.qr_raw:
        if Text(inp.text).alnum_count() < 8:
            out.append(c.flag("too_short", f'"{inp.text.strip()[:40]}"'))
    if c.qr_kind == "upi_invalid" and c.upi:
        out.append(c.flag("qr_invalid_upi", f"{c.qr_raw[:80]} ({c.upi.problem})"))
    elif c.qr_kind == "bharat":
        out.append(c.flag("bharat_qr", c.qr_raw[:40] + "…"))
    elif c.qr_kind == "url":
        out.append(c.flag("qr_website", c.qr_raw[:120]))
    elif c.qr_kind == "text":
        out.append(c.flag("qr_not_upi", c.qr_raw[:80]))
    if c.valid_upi and c.valid_upi.scheme == "pay" and c.valid_upi.pa:
        # A merchant QR (merchant code set) is a shop, not "a person you know".
        fid = "qr_pays_shop" if c.valid_upi.is_merchant else "qr_pays_out"
        out.append(c.flag(fid, f"upi://pay · pa={c.valid_upi.pa}", {**c.amount_params(), "payee": c.valid_upi.pa}))
    if c.valid_upi and c.valid_upi.sign:
        out.append(c.flag("qr_signed", "sign=…"))
    return out


RULES: list[Callable[[Ctx], Flag | None]] = [
    r_qr_debit_claims_credit,
    r_mandate_qr,
    r_collect_from_org,
    r_collect_request,
    r_receive_by_scan,
    r_approve_request,
    r_otp_pin_request,
    r_remote_access_app,
    r_mistaken_credit_return,
    r_lookalike_handle,
    r_org_but_personal,
    r_sender_mobile_claims_org,
    r_header_bank_mismatch,
    r_suspicious_link,
    r_kyc_request,
    r_kyc_with_link,
    r_prize_words,
    r_advance_fee,
    r_job_offer,
    r_relation_claim,
    r_fake_credit_format,
    r_threat_block,
    r_prefilled_amount_refund,
    r_name_not_verified,
    r_urgency,
    r_unknown_psp_handle,
    r_sender_header_unknown,
    r_community,
]


def run_rules(c: Ctx) -> list[Flag]:
    flags = [f for f in (rule(c) for rule in RULES) if f is not None]
    flags.extend(r_info(c))
    return flags
