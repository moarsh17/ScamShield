"""Finding and normalising 'targets' (things people can report): UPI IDs, phones, sender headers, links.

Normalising (plan section 6): UPI IDs lower-case and trimmed; phones as +91XXXXXXXXXX;
headers upper-case without the 'XX-' prefix (and without a '-S/-T/-P/-G' suffix);
links with a lower-case host, no scheme, no trailing slash.
"""
from __future__ import annotations

import ipaddress
import re
from dataclasses import dataclass

from .upi import is_valid_vpa

TARGET_TYPES = ("upi_id", "phone", "sender_header", "url")

HEADER_RE = re.compile(r"^(?:[A-Z]{2}-)?([A-Z0-9]{6})(?:-[STPG])?$")
PHONE_SENDER_RE = re.compile(r"^[+\d\s\-()Xx•*]{10,20}$")
PHONE_IN_TEXT_RE = re.compile(r"(?<![\d])(?:\+?91[\s-]?|0)?([6-9]\d{4}[\s-]?\d{5})(?!\d)")
VPA_IN_TEXT_RE = re.compile(r"(?<![\w.\-])([A-Za-z0-9][\w.\-]{0,255}@[A-Za-z][\w.\-]{1,63})")
URL_RE = re.compile(
    r"(?i)(?<![@\w.\-/])((?:https?://)?"
    r"(?:\d{1,3}(?:\.\d{1,3}){3}|(?:[a-z0-9](?:[a-z0-9\-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})"
    r"(?::\d{2,5})?(?:/[^\s<>\"']*)?)"
)


def normalize_phone(value: str) -> str | None:
    digits = re.sub(r"\D", "", value or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) == 10 and digits[0] in "6789":
        return "+91" + digits
    return None


def normalize_header(value: str) -> str | None:
    m = HEADER_RE.match((value or "").strip().upper())
    if m and re.search(r"[A-Z]", m.group(1)):
        return m.group(1)
    return None


def sender_kind(sender: str | None) -> str | None:
    """'phone' (personal mobile number, possibly masked with X), 'header' (bank-style ID) or None."""
    if not sender or not sender.strip():
        return None
    s = sender.strip()
    if PHONE_SENDER_RE.match(s) and sum(c.isdigit() or c in "Xx•*" for c in s) >= 10:
        return "phone"
    if normalize_header(s):
        return "header"
    return None


@dataclass
class Url:
    raw: str
    host: str
    path: str
    has_scheme: bool
    is_http: bool

    @property
    def normalized(self) -> str:
        return (self.host + self.path).rstrip("/")

    @property
    def is_ip(self) -> bool:
        try:
            ipaddress.ip_address(self.host)
            return True
        except ValueError:
            return False


def parse_url(raw: str, bare_tlds: set[str] | None = None) -> Url | None:
    raw = raw.strip().rstrip(".,;:!?)]}'\"")
    m = re.match(r"(?i)^(https?)://(.*)$", raw)
    scheme = m.group(1).lower() if m else None
    rest = m.group(2) if m else raw
    host, slash, path = rest.partition("/")
    host = host.split(":")[0].lower().strip(".")
    if not host or "." not in host:
        return None
    if not scheme and bare_tlds is not None:
        tld = host.rsplit(".", 1)[-1]
        is_ip = re.match(r"^\d{1,3}(\.\d{1,3}){3}$", host)
        if not is_ip and tld not in bare_tlds:
            return None
        if not is_ip and re.match(r"^\d", host.split(".")[0]) and len(host.split(".")[0]) < 3:
            return None
    path = ("/" + path) if slash else ""
    return Url(raw=raw, host=host, path=path, has_scheme=bool(scheme), is_http=scheme == "http")


def normalize_url(value: str) -> str | None:
    u = parse_url(value)
    return u.normalized if u else None


def find_urls(text: str, bare_tlds: set[str]) -> list[Url]:
    out: list[Url] = []
    for m in URL_RE.finditer(text):
        u = parse_url(m.group(1), bare_tlds)
        if u and all(u.normalized != o.normalized for o in out):
            out.append(u)
    return out


def find_vpas(text: str) -> list[str]:
    out: list[str] = []
    for m in VPA_IN_TEXT_RE.finditer(text):
        value = m.group(1).rstrip(".-_").lower()
        name, _, handle = value.partition("@")
        if "." in handle:  # an email address, not a UPI ID
            continue
        if is_valid_vpa(value) and value not in out:
            out.append(value)
    return out


def find_phones(text: str) -> list[str]:
    out: list[str] = []
    for m in PHONE_IN_TEXT_RE.finditer(text):
        p = normalize_phone(m.group(0))
        if p and p not in out:
            out.append(p)
    return out


def normalize_target(target_type: str, value: str) -> str | None:
    """Normalise a reported target. None = not a valid value of that type."""
    value = (value or "").strip()
    if not value:
        return None
    if target_type == "upi_id":
        v = value.lower()
        return v if is_valid_vpa(v) else None
    if target_type == "phone":
        return normalize_phone(value)
    if target_type == "sender_header":
        return normalize_header(value)
    if target_type == "url":
        return normalize_url(value)
    return None
