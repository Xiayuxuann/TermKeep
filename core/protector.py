"""Proper-noun masking/restoration and rich segment annotation."""

from __future__ import annotations

import html
import re
from dataclasses import dataclass
from typing import Any

from core.glossary import GlossaryEntry, TermMatch, _compile_term_pattern


@dataclass
class ProtectionPayload:
    plain_masked: str
    html_masked: str
    placeholders: dict[str, TermMatch]
    matches: list[TermMatch]


def protect_text(text: str, matches: list[TermMatch]) -> ProtectionPayload:
    """Build both plain-text placeholder and HTML notranslate payloads from sorted matches."""
    if not matches:
        return ProtectionPayload(
            plain_masked=text,
            html_masked=html.escape(text),
            placeholders={},
            matches=[],
        )

    plain_parts: list[str] = []
    html_parts: list[str] = []
    placeholders: dict[str, TermMatch] = {}
    cursor = 0

    for idx, match in enumerate(matches):
        chunk = text[cursor : match.start]
        plain_parts.append(chunk)
        html_parts.append(html.escape(chunk))

        token = f"TK{9000 + idx}X"
        placeholders[token] = match
        plain_parts.append(token)
        # Edge/Microsoft Translator natively honors class="notranslate" in HTML mode.
        html_parts.append(f'<span class="notranslate">{html.escape(match.matched_text)}</span>')
        cursor = match.end

    tail = text[cursor:]
    plain_parts.append(tail)
    html_parts.append(html.escape(tail))

    return ProtectionPayload(
        plain_masked="".join(plain_parts),
        html_masked="".join(html_parts),
        placeholders=placeholders,
        matches=matches,
    )


def restore_plain_text(translated: str, placeholders: dict[str, TermMatch]) -> str:
    """Restore alphanumeric placeholders back to their exact original terms."""
    result = translated
    for token, match in placeholders.items():
        # Handle occasional spacing or lowercasing inserted by MT engines.
        pattern = re.compile(rf"\b{re.escape(token)}\b", re.IGNORECASE)
        if pattern.search(result):
            result = pattern.sub(lambda _: match.matched_text, result)
        else:
            # Fallback if MT attached CJK characters directly around token without word boundary
            loose = re.compile(re.escape(token), re.IGNORECASE)
            result = loose.sub(lambda _: match.matched_text, result)
    return result


def strip_html_translation(translated_html: str) -> str:
    """Convert Edge HTML translation output cleanly back into plain text."""
    # Preserve line breaks if any <br> tags exist
    text = re.sub(r"<br\s*/?>", "\n", translated_html, flags=re.IGNORECASE)
    text = re.sub(r"</?span[^>]*>", "", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", "", text)
    return html.unescape(text)


def annotate_segments(
    translated_text: str,
    term_entries: list[GlossaryEntry],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Split translated text into plain text and highlighted proper-noun segments.

    Returns (segments, unique_terms_used).
    """
    if not translated_text:
        return [], []

    # Deduplicate entries by lowercase term, prioritizing custom > ai > builtin > heuristic
    priority = {"custom": 0, "ai": 1, "builtin": 2, "heuristic": 3}
    by_key: dict[str, GlossaryEntry] = {}
    for entry in term_entries:
        key = entry.term.strip().lower()
        if not key:
            continue
        existing = by_key.get(key)
        if existing is None or priority.get(entry.source, 9) < priority.get(existing.source, 9):
            by_key[key] = entry
        elif existing is not None and not existing.explanation_zh and entry.explanation_zh:
            by_key[key] = entry

    ordered_entries = sorted(by_key.values(), key=lambda e: len(e.term), reverse=True)
    occupied: list[tuple[int, int]] = []
    spans: list[tuple[int, int, str, GlossaryEntry]] = []

    def _overlaps(s: int, e: int) -> bool:
        for os_, oe in occupied:
            if s < oe and e > os_:
                return True
        return False

    for entry in ordered_entries:
        pattern = _compile_term_pattern(entry.term)
        for m in pattern.finditer(translated_text):
            s, e = m.span()
            if not _overlaps(s, e):
                occupied.append((s, e))
                spans.append((s, e, m.group(0), entry))

    spans.sort(key=lambda item: item[0])

    segments: list[dict[str, Any]] = []
    used_map: dict[str, dict[str, Any]] = {}
    cursor = 0

    for s, e, matched, entry in spans:
        if s > cursor:
            segments.append({"type": "text", "text": translated_text[cursor:s]})
        meta = entry.to_dict()
        segments.append({"type": "term", "text": matched, "meta": meta})
        key = entry.term.lower()
        if key not in used_map:
            used_map[key] = meta
        cursor = e

    if cursor < len(translated_text):
        segments.append({"type": "text", "text": translated_text[cursor:]})

    return segments, list(used_map.values())
