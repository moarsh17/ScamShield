"""UPI link parsing (upi://pay and upi://mandate).

Key fact: scanning a upi://pay QR always sends money FROM the person scanning.
There is no such thing as "scan to receive".

Fields: pa payee UPI ID (required), pn payee name (NOT verified: typed by whoever made the QR),
am amount, cu currency, tn note, mc merchant code (missing/0000 = personal account),
tr/tid references, sign (signed QR; we can't verify it -> info only).
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from urllib.parse import unquote_plus

VPA_RE = re.compile(r"^[a-z0-9][a-z0-9.\-_]{0,255}@[a-z][a-z0-9]{1,63}$")
UPI_PREFIX_RE = re.compile(r"^upi:/{0,2}([a-z]+)/?\??(.*)$", re.IGNORECASE | re.DOTALL)
AMOUNT_RE = re.compile(r"^\d{1,9}(\.\d{1,2})?$")


@dataclass
class UpiLink:
    scheme: str  # pay | mandate | <other>
    valid: bool
    pa: str | None = None
    pn: str | None = None
    am: float | None = None
    cu: str | None = None
    tn: str | None = None
    mc: str | None = None
    tr: str | None = None
    tid: str | None = None
    sign: str | None = None
    params: dict[str, str] = field(default_factory=dict)
    problem: str | None = None

    @property
    def is_merchant(self) -> bool:
        return bool(self.mc) and self.mc != "0000"


def is_valid_vpa(value: str) -> bool:
    return bool(VPA_RE.match((value or "").strip().lower()))


def _parse_query(query: str) -> dict[str, str]:
    params: dict[str, str] = {}
    for part in query.split("&"):
        if not part:
            continue
        key, _, value = part.partition("=")
        key = unquote_plus(key).strip().lower()
        if key and key not in params:  # first occurrence wins
            params[key] = unquote_plus(value).strip()
    return params


def parse_upi(text: str | None) -> UpiLink | None:
    """Parse a upi:// link. Returns None if the text is not a upi:// link at all;
    returns UpiLink(valid=False, problem=...) if it is one but is broken."""
    if not text:
        return None
    s = text.strip()
    m = UPI_PREFIX_RE.match(s)
    if not m:
        return None
    scheme = m.group(1).lower()
    params = _parse_query(m.group(2))
    link = UpiLink(scheme=scheme, valid=True, params=params)
    link.pa = (params.get("pa") or "").lower() or None
    link.pn = params.get("pn") or None
    link.cu = (params.get("cu") or "").upper() or None
    link.tn = params.get("tn") or None
    link.mc = params.get("mc") or None
    link.tr = params.get("tr") or None
    link.tid = params.get("tid") or None
    link.sign = params.get("sign") or None
    am = params.get("am")
    if am:
        if AMOUNT_RE.match(am):
            link.am = float(am)
        else:
            link.problem = "bad_amount"
    if scheme not in ("pay", "mandate"):
        link.valid, link.problem = False, "unknown_scheme"
    elif not link.pa:
        link.valid, link.problem = False, "missing_payee"
    elif not is_valid_vpa(link.pa):
        link.valid, link.problem = False, "bad_payee"
    return link
