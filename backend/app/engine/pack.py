"""Loads app/data/*.json once and pre-compiles every keyword pattern.

The pack version is a short hash of the data files: it changes whenever the rules data changes.
"""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DATA_FILES = [
    "rules.json",
    "keywords.json",
    "psp_handles.json",
    "brand_words.json",
    "sender_headers.json",
    "allowlist.json",
    "templates.json",
    "links.json",
]
_LATIN_RE = re.compile(r"^[\x00-\x7f]+$")


def compile_keyword(kw: str) -> re.Pattern:
    """Plain keyword -> whole-word/phrase pattern; 're:...' -> regex as written."""
    if kw.startswith("re:"):
        return re.compile(kw[3:])
    kw = kw.strip().lower()
    body = re.escape(kw).replace(r"\ ", r"\s+")
    if _LATIN_RE.match(kw):
        return re.compile(rf"(?<![a-z0-9]){body}(?![a-z0-9'])")
    return re.compile(body)


def _keyword_list(entry: dict[str, Any]) -> list[str]:
    out: list[str] = []
    for key in ("en", "hi", "hinglish"):
        out.extend(entry.get(key, []))
    return out


@dataclass
class Brand:
    id: str
    name: str
    kind: str
    words: list[str]
    ident: list[str]
    handles: set[str]
    domains: list[str]
    patterns: list[re.Pattern]


@dataclass
class Pack:
    version: str
    rules: dict[str, dict[str, Any]]
    keywords: dict[str, list[re.Pattern]]
    psp: dict[str, str]
    brands: list[Brand]
    brand_by_id: dict[str, Brand]
    official_suffixes: list[str]
    headers: dict[str, str]  # HEADER -> brand id
    allowlist: dict[str, dict[str, Any]]  # vpa -> entry
    templates: dict[str, Any]
    shorteners: set[str]
    bare_tlds: set[str]
    raw: dict[str, Any]

    def rule(self, rule_id: str) -> dict[str, Any]:
        return self.rules[rule_id]


def _read(name: str) -> tuple[bytes, Any]:
    data = (DATA_DIR / name).read_bytes()
    return data, json.loads(data.decode("utf-8"))


@lru_cache
def get_pack() -> Pack:
    digest = hashlib.sha256()
    raw: dict[str, Any] = {}
    for name in DATA_FILES:
        data, parsed = _read(name)
        digest.update(name.encode())
        digest.update(data)
        raw[name] = parsed

    keywords = {
        name: [compile_keyword(k) for k in _keyword_list(entry)]
        for name, entry in raw["keywords.json"].items()
        if not name.startswith("_")
    }
    brands = []
    for b in raw["brand_words.json"]["brands"]:
        brands.append(
            Brand(
                id=b["id"],
                name=b["name"],
                kind=b["kind"],
                words=b["words"],
                ident=b["ident"],
                handles=set(b["handles"]),
                domains=b["domains"],
                patterns=[compile_keyword(w) for w in b["words"]],
            )
        )
    links = raw["links.json"]
    return Pack(
        version=digest.hexdigest()[:8],
        rules=raw["rules.json"]["rules"],
        keywords=keywords,
        psp=raw["psp_handles.json"]["handles"],
        brands=brands,
        brand_by_id={b.id: b for b in brands},
        official_suffixes=raw["brand_words.json"].get("official_suffixes", []),
        headers={h["header"].upper(): h["brand"] for h in raw["sender_headers.json"]["headers"]},
        allowlist={e["vpa"].lower(): e for e in raw["allowlist.json"]["entries"]},
        templates=raw["templates.json"],
        shorteners=set(links["shorteners"]),
        bare_tlds=set(links["bare_tlds"]),
        raw=raw,
    )
