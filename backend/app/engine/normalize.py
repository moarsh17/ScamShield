"""Text normalising for matching. The original text is kept for evidence.

Steps: NFKC -> remove zero-width characters -> collapse spaced/dotted single letters
("K.Y.C", "S B I" -> "kyc", "sbi") -> lower-case. A second copy maps look-alike digits
(0->o, 1->l, 3->e, 5->s) so "susp3nded" still matches "suspended".
Every character of the normalised copy maps back to a position in the clean original,
so evidence is always quoted from what the user actually sent.
"""
from __future__ import annotations

import re
import unicodedata

ZERO_WIDTH_RE = re.compile("[­᠎​-‏‪-‮⁠-⁤﻿]")
_LETTER = r"[^\W\d_]"
_SEP = r"(?:\s*[.\-_*•]\s*|\s+)"
# 3+ single letters separated by dots/spaces, e.g. "K.Y.C", "S B I", "O-T-P"
SPACED_LETTERS_RE = re.compile(rf"(?<!\w)(?:{_LETTER}{_SEP}){{2,}}{_LETTER}(?!\w)")
TEXT_LOOKALIKE = str.maketrans({"0": "o", "1": "l", "3": "e", "5": "s"})


def clean(raw: str) -> str:
    return ZERO_WIDTH_RE.sub("", unicodedata.normalize("NFKC", raw or ""))


def _lower_char(ch: str) -> str:
    low = ch.lower()
    return low if len(low) == 1 else ch


class Text:
    """A piece of input text with normalised copies that map back to the original."""

    def __init__(self, raw: str, label: str = "text"):
        self.raw = raw or ""
        self.label = label
        self.clean = clean(self.raw)
        chars: list[str] = []
        index: list[int] = []
        pos = 0
        for m in SPACED_LETTERS_RE.finditer(self.clean):
            for i in range(pos, m.start()):
                chars.append(_lower_char(self.clean[i]))
                index.append(i)
            for i in range(m.start(), m.end()):
                if self.clean[i].isalpha():
                    chars.append(_lower_char(self.clean[i]))
                    index.append(i)
            pos = m.end()
        for i in range(pos, len(self.clean)):
            chars.append(_lower_char(self.clean[i]))
            index.append(i)
        self.low = "".join(chars)
        self.look = self.low.translate(TEXT_LOOKALIKE)
        self._map = index

    def finditer(self, pattern: re.Pattern):
        """Yield (start, end, variant) for matches in the normalised copy, then the look-alike copy."""
        seen: set[tuple[int, int]] = set()
        for variant in (self.low, self.look):
            for m in pattern.finditer(variant):
                if m.end() > m.start() and (m.start(), m.end()) not in seen:
                    seen.add((m.start(), m.end()))
                    yield m.start(), m.end(), variant

    def search(self, pattern: re.Pattern) -> tuple[int, int] | None:
        for start, end, _ in self.finditer(pattern):
            return start, end
        return None

    def quote(self, start: int, end: int, max_len: int = 100, extra_words: int = 0) -> str:
        """Original text for a span of the normalised copy, widened to whole words
        (plus `extra_words` more words on the right, for context)."""
        if not self._map:
            return ""
        a = self._map[min(start, len(self._map) - 1)]
        b = self._map[min(end, len(self._map)) - 1] + 1
        steps = 0
        while a > 0 and self.clean[a - 1].isalnum() and steps < 25:
            a -= 1
            steps += 1
        steps = 0
        while b < len(self.clean) and (self.clean[b].isalnum() or unicodedata.category(self.clean[b]).startswith("M")) and steps < 25:
            b += 1
            steps += 1
        if extra_words:
            m = re.match(r"(?:\s+[^\s]+){1,%d}" % extra_words, self.clean[b:])
            if m:
                b += m.end()
        out = " ".join(self.clean[a:b].split()).rstrip(".,;:!?")
        return out if len(out) <= max_len else out[: max_len - 1] + "…"

    def words_before(self, start: int, n: int = 2) -> list[str]:
        return re.findall(r"[\w']+", self.low[:start])[-n:]

    def alnum_count(self) -> int:
        return sum(1 for ch in self.clean if ch.isalnum())


def ident_variants(value: str) -> set[str]:
    """Look-alike copies of an identifier (UPI ID name part, link host) for brand matching.

    0->o, 3->e, 5->s, 4->a, rn->m, and 1 as both 'l' and 'i'.
    """
    v = value.lower()
    base = {"0": "o", "3": "e", "5": "s", "4": "a", "8": "b", "@": "a", "$": "s"}
    a = v.translate(str.maketrans({**base, "1": "l"})).replace("rn", "m").replace("vv", "w")
    b = v.translate(str.maketrans({**base, "1": "i"})).replace("rn", "m").replace("vv", "w")
    return {v, a, b}


def ident_has_word(value: str, word: str) -> bool:
    """True if a brand word appears in an identifier like 'sbi-kyc-update' or 'hdfcrefund'.

    Words of 4+ letters match anywhere; shorter ones (sbi, rbi, pnb) must start a token,
    so 'herbie' doesn't match 'rbi'.
    """
    word = word.lower().replace(" ", "")
    for variant in ident_variants(value):
        tokens = [t for t in re.split(r"[.\-_\s]+", variant) if t]
        if len(word) >= 4:
            if word in "".join(tokens):
                return True
        elif any(t.startswith(word) for t in tokens):
            return True
    return False
