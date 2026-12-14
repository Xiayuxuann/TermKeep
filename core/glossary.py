"""Built-in & custom proper-noun glossary management and smart term matching."""

from __future__ import annotations

import json
import re
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

from core.config import ConfigManager, get_resource_path, get_user_data_dir

# Common all-caps English words that should NOT be treated as technical acronyms by heuristics.
COMMON_UPPER_STOPWORDS = {
    "A", "I", "AM", "AN", "AS", "AT", "BE", "BY", "DO", "GO", "HE", "IF", "IN", "IS", "IT",
    "ME", "MY", "NO", "OF", "ON", "OR", "SO", "TO", "UP", "US", "WE",
    "ALL", "AND", "ANY", "ARE", "BAD", "BIG", "BUT", "CAN", "DAY", "DID", "END", "FAR",
    "FEW", "FOR", "GET", "GOT", "HAD", "HAS", "HER", "HIM", "HIS", "HOW", "ITS", "LET",
    "LOW", "MAN", "MAP", "MAY", "NEW", "NOT", "NOW", "OFF", "OLD", "ONE", "OUR", "OUT",
    "OWN", "PAY", "PRO", "PUT", "RAN", "RAW", "RED", "RUN", "SAW", "SAY", "SEE", "SET",
    "SHE", "THE", "TOO", "TOP", "TRY", "TWO", "USE", "WAY", "WHO", "WHY", "WIN", "YES",
    "YET", "YOU",
    "ALSO", "AUTO", "BACK", "BEST", "BOTH", "CALL", "CODE", "COME", "COPY", "DATA",
    "DOES", "DONE", "DOWN", "EACH", "EASY", "EDIT", "ELSE", "EVEN", "EVER", "FAST",
    "FILE", "FIND", "FINE", "FREE", "FROM", "FULL", "GIVE", "GOOD", "HAVE", "HELP",
    "HERE", "HIGH", "HOME", "INFO", "INTO", "JUST", "KEEP", "KNOW", "LAST", "LEFT",
    "LESS", "LIKE", "LINE", "LINK", "LIST", "LIVE", "LOAD", "LONG", "LOOK", "MADE",
    "MAKE", "MANY", "MENU", "MODE", "MORE", "MOST", "MOVE", "MUCH", "MUST", "NAME",
    "NEED", "NEXT", "NONE", "NOTE", "ONLY", "OPEN", "OVER", "PAGE", "PART", "PASS",
    "PATH", "PLAY", "PLUS", "POST", "PULL", "PUSH", "READ", "REAL", "RUNS", "SAFE",
    "SAID", "SAME", "SAVE", "SEND", "SHOW", "SIDE", "SIZE", "SOME", "SOON", "STOP",
    "SUCH", "SURE", "TAKE", "TALK", "TASK", "TEAM", "TELL", "TERM", "TEST", "TEXT",
    "THAN", "THAT", "THEM", "THEN", "THEY", "THIS", "TIME", "TIPS", "TOOL", "TRUE",
    "TURN", "TYPE", "UNIT", "USER", "USES", "VERY", "VIEW", "WAIT", "WANT", "WARN",
    "WEEK", "WELL", "WERE", "WHAT", "WHEN", "WILL", "WITH", "WORD", "WORK", "YEAR",
    "YOUR", "ZERO",
    "ABOUT", "AFTER", "AGAIN", "BUILD", "CHECK", "CLEAN", "CLICK", "CLOSE", "ERROR",
    "FIRST", "FIXED", "FOUND", "GREAT", "HELLO", "IMAGE", "INDEX", "INPUT", "ISSUE",
    "LABEL", "LEARN", "LOCAL", "LOGIN", "MATCH", "MODEL", "NEVER", "NOTES", "ORDER",
    "OTHER", "PANEL", "PATCH", "PAUSE", "PLACE", "PLAIN", "POINT", "POWER", "PRESS",
    "PRINT", "QUERY", "QUICK", "QUOTE", "RANGE", "READY", "REPLY", "RESET", "RIGHT",
    "ROUTE", "RULES", "SCALE", "SCOPE", "SCORE", "SETUP", "SHARE", "SHIFT", "SHORT",
    "SHOWN", "SINCE", "SLIDE", "SMALL", "SMART", "SOLID", "SOLVE", "SOUND", "SPACE",
    "SPEED", "SPLIT", "STACK", "STAGE", "START", "STATE", "STATS", "STILL", "STORE",
    "STYLE", "SUPER", "TABLE", "THANK", "THEIR", "THERE", "THESE", "THING", "THINK",
    "THIRD", "THOSE", "THREE", "TITLE", "TODAY", "TOKEN", "TOOLS", "TOTAL", "TOUCH",
    "TRACK", "TRAIN", "TREND", "TRUST", "TRUTH", "UNDER", "UNION", "UNITY", "UNTIL",
    "UPPER", "USAGE", "USERS", "USING", "USUAL", "VALID", "VALUE", "VIDEO", "VISIT",
    "VOICE", "WATCH", "WATER", "WHERE", "WHICH", "WHILE", "WHITE", "WHOLE", "WHOSE",
    "WIDTH", "WORDS", "WORKS", "WORLD", "WORTH", "WOULD", "WRITE", "WRONG", "WROTE",
}

# Heuristic patterns for uncatalogued proper nouns:
# 1) Dotted product/framework names like Next.js, Vue.js, ASP.NET, Three.js
# 2) CamelCase / mixed-case brand/tech names like FastAPI, PyTorch, WebGPU, ChatGLM, iPhone, macOS, OpenRouter
# 3) Technical acronyms with digits or uppercase 2-6 chars like GPT-4o, Llama-3, H100, K8s, SDK, MCP
HEURISTIC_PATTERN = re.compile(
    r"""
    (?<![A-Za-z0-9_])
    (
        (?:[A-Za-z][A-Za-z0-9]*\.(?:js|ts|py|io|ai|net|NET|dev|app|css|rs))   # Dotted tech names
        |
        (?:[A-Z][a-z]+[A-Z][A-Za-z0-9]*)                                       # PascalCamel e.g. DeepSeek, FastAPI
        |
        (?:[a-z]+[A-Z][A-Za-z0-9]*)                                            # lowerCamel e.g. macOS, iPhone, vLLM, gRPC
        |
        (?:[A-Z]{2,}[a-z]+[A-Za-z0-9]*)                                        # PrefixAcronym e.g. ChatGLM, PyTorch, OpenAI
        |
        (?:[A-Z][A-Za-z0-9]*-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)                   # Versioned models e.g. GPT-4o, DeepSeek-R1
        |
        (?:[A-Z]{2,6}(?:\d[A-Za-z0-9]*)?)                                      # ALLCAPS acronyms e.g. RAG, MCP, GPU, K8S
    )
    (?![A-Za-z0-9_])
    """,
    re.VERBOSE,
)


@dataclass
class GlossaryEntry:
    term: str
    category: str = "专有名词"
    explanation_zh: str = ""
    explanation_en: str = ""
    source: str = "builtin"  # "builtin" | "custom" | "ai" | "heuristic"
    enabled: bool = True

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class TermMatch:
    start: int
    end: int
    matched_text: str
    entry: GlossaryEntry


def _is_ascii_word(text: str) -> bool:
    return bool(text) and all(ord(ch) < 128 for ch in text)


def _compile_term_pattern(term: str) -> re.Pattern[str]:
    escaped = re.escape(term)
    if _is_ascii_word(term):
        prefix = r"(?<![A-Za-z0-9_])" if re.match(r"^[A-Za-z0-9_]", term) else ""
        suffix = r"(?![A-Za-z0-9_])" if re.search(r"[A-Za-z0-9_]$", term) else ""
        # Short 2-3 char uppercase acronyms match case-sensitively to avoid false positives like "go" / "ai" / "ui"
        flags = 0 if (len(term) <= 3 and term.isupper()) else re.IGNORECASE
        return re.compile(f"{prefix}{escaped}{suffix}", flags)
    return re.compile(escaped)


class GlossaryManager:
    """Manages built-in and custom proper-noun dictionaries and finds protected terms in text."""

    def __init__(
        self,
        config: ConfigManager,
        builtin_path: Path | None = None,
        custom_path: Path | None = None,
    ) -> None:
        self.config = config
        self.builtin_path = builtin_path or get_resource_path("data/builtin_glossary.json")
        self.custom_path = custom_path or (get_user_data_dir() / "custom_glossary.json")
        self._builtin: list[GlossaryEntry] = []
        self._custom: list[GlossaryEntry] = []
        self.reload()

    def reload(self) -> None:
        self._builtin = self._load_json_entries(self.builtin_path, source="builtin")
        self._custom = self._load_json_entries(self.custom_path, source="custom")

    @staticmethod
    def _load_json_entries(path: Path, source: str) -> list[GlossaryEntry]:
        if not path.exists():
            return []
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            return []
        entries: list[GlossaryEntry] = []
        if isinstance(raw, list):
            for item in raw:
                if not isinstance(item, dict):
                    continue
                term = str(item.get("term", "")).strip()
                if not term:
                    continue
                entries.append(
                    GlossaryEntry(
                        term=term,
                        category=str(item.get("category") or ("自定义" if source == "custom" else "专有名词")).strip(),
                        explanation_zh=str(item.get("explanation_zh", "")).strip(),
                        explanation_en=str(item.get("explanation_en", "")).strip(),
                        source=source,
                        enabled=bool(item.get("enabled", True)),
                    )
                )
        return entries

    def _save_custom(self) -> None:
        self.custom_path.parent.mkdir(parents=True, exist_ok=True)
        payload = [
            {
                "term": e.term,
                "category": e.category,
                "explanation_zh": e.explanation_zh,
                "explanation_en": e.explanation_en,
                "enabled": e.enabled,
            }
            for e in self._custom
        ]
        self.custom_path.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    def _disabled_builtin_set(self) -> set[str]:
        items = self.config.get("disabled_builtin_terms", []) or []
        return {str(t).lower() for t in items}

    def list_all(self) -> list[dict[str, Any]]:
        disabled = self._disabled_builtin_set()
        custom_map = {e.term.lower(): e for e in self._custom}
        result: list[dict[str, Any]] = []

        for entry in self._custom:
            result.append(entry.to_dict())

        for entry in self._builtin:
            key = entry.term.lower()
            if key in custom_map:
                continue
            item = entry.to_dict()
            item["enabled"] = key not in disabled
            result.append(item)

        return result

    def get_active_entries(self) -> list[GlossaryEntry]:
        disabled = self._disabled_builtin_set()
        merged: dict[str, GlossaryEntry] = {}

        for entry in self._builtin:
            key = entry.term.lower()
            if key not in disabled:
                merged[key] = entry

        for entry in self._custom:
            key = entry.term.lower()
            if entry.enabled:
                merged[key] = entry
            else:
                merged.pop(key, None)

        # Longest terms first so multi-word terms like "GitHub Copilot" win over "Copilot".
        return sorted(merged.values(), key=lambda e: len(e.term), reverse=True)

    def lookup(self, term: str) -> GlossaryEntry | None:
        key = term.strip().lower()
        for entry in self._custom:
            if entry.term.lower() == key:
                return entry
        for entry in self._builtin:
            if entry.term.lower() == key:
                return entry
        return None

    def upsert_custom(
        self,
        term: str,
        explanation_zh: str = "",
        explanation_en: str = "",
        category: str = "自定义",
        enabled: bool = True,
    ) -> dict[str, Any]:
        clean_term = term.strip()
        if not clean_term:
            raise ValueError("词条名称不能为空")
        key = clean_term.lower()
        new_entry = GlossaryEntry(
            term=clean_term,
            category=(category or "自定义").strip(),
            explanation_zh=explanation_zh.strip(),
            explanation_en=explanation_en.strip(),
            source="custom",
            enabled=bool(enabled),
        )
        replaced = False
        for i, existing in enumerate(self._custom):
            if existing.term.lower() == key:
                self._custom[i] = new_entry
                replaced = True
                break
        if not replaced:
            self._custom.insert(0, new_entry)
        self._save_custom()
        return new_entry.to_dict()

    def delete_custom(self, term: str) -> bool:
        key = term.strip().lower()
        before = len(self._custom)
        self._custom = [e for e in self._custom if e.term.lower() != key]
        changed = len(self._custom) != before
        if changed:
            self._save_custom()
        return changed

    def toggle_term(self, term: str, enabled: bool) -> dict[str, Any]:
        key = term.strip().lower()
        for entry in self._custom:
            if entry.term.lower() == key:
                entry.enabled = bool(enabled)
                self._save_custom()
                return entry.to_dict()

        disabled = self._disabled_builtin_set()
        if enabled:
            disabled.discard(key)
        else:
            disabled.add(key)
        self.config.update({"disabled_builtin_terms": sorted(disabled)})
        found = self.lookup(term)
        if found:
            d = found.to_dict()
            d["enabled"] = bool(enabled)
            return d
        return {"term": term, "enabled": bool(enabled)}

    def export_custom_json(self) -> str:
        payload = [
            {
                "term": e.term,
                "category": e.category,
                "explanation_zh": e.explanation_zh,
                "explanation_en": e.explanation_en,
                "enabled": e.enabled,
            }
            for e in self._custom
        ]
        return json.dumps(payload, ensure_ascii=False, indent=2)

    def import_custom_json(self, raw_json: str) -> int:
        data = json.loads(raw_json)
        if not isinstance(data, list):
            raise ValueError("导入的 JSON 必须是词条数组")
        count = 0
        for item in data:
            if not isinstance(item, dict):
                continue
            term = str(item.get("term", "")).strip()
            if not term:
                continue
            self.upsert_custom(
                term=term,
                explanation_zh=str(item.get("explanation_zh", "")),
                explanation_en=str(item.get("explanation_en", "")),
                category=str(item.get("category") or "自定义"),
                enabled=bool(item.get("enabled", True)),
            )
            count += 1
        return count

    def find_matches(self, text: str, heuristic: bool = True) -> list[TermMatch]:
        """Find non-overlapping proper-noun spans in text (glossary first, then heuristics)."""
        if not text:
            return []

        occupied: list[tuple[int, int]] = []
        matches: list[TermMatch] = []

        def _overlaps(s: int, e: int) -> bool:
            for os_, oe in occupied:
                if s < oe and e > os_:
                    return True
            return False

        # 1. Exact glossary matches (longest first)
        version_suffix_re = re.compile(r"^(?:-[A-Za-z0-9.]+)+")
        for entry in self.get_active_entries():
            pattern = _compile_term_pattern(entry.term)
            for m in pattern.finditer(text):
                s, e = m.span()
                matched_text = m.group(0)
                matched_entry = entry

                # Extend glossary match across attached version/variant suffixes (e.g. DeepSeek-R1, Gemini-2.5-Flash)
                if _is_ascii_word(entry.term) and e < len(text) and text[e] == "-":
                    tail_m = version_suffix_re.match(text[e:])
                    if tail_m:
                        suffix = tail_m.group(0)
                        if any(ch.isdigit() or ch.isupper() for ch in suffix):
                            e += len(suffix)
                            matched_text = text[s:e]
                            matched_entry = GlossaryEntry(
                                term=matched_text,
                                category=entry.category,
                                explanation_zh=entry.explanation_zh,
                                explanation_en=entry.explanation_en,
                                source=entry.source,
                                enabled=entry.enabled,
                            )

                if not _overlaps(s, e):
                    occupied.append((s, e))
                    matches.append(TermMatch(start=s, end=e, matched_text=matched_text, entry=matched_entry))

        # 2. Optional heuristic matches for uncatalogued technical terms / CamelCase / acronyms
        if heuristic:
            disabled = self._disabled_builtin_set()
            for m in HEURISTIC_PATTERN.finditer(text):
                token = m.group(1)
                s, e = m.span(1)
                if _overlaps(s, e):
                    continue
                if token.lower() in disabled:
                    continue
                if token.isupper() and token in COMMON_UPPER_STOPWORDS:
                    continue
                # Ignore pure numbers or single letters
                if len(token) < 2 or token.isdigit():
                    continue
                # Avoid hyphenated regular words like "Well-known" where only first letter is uppercase
                if "-" in token and not any(ch.isupper() for ch in token[1:]) and not any(ch.isdigit() for ch in token):
                    continue
                occupied.append((s, e))
                matches.append(
                    TermMatch(
                        start=s,
                        end=e,
                        matched_text=token,
                        entry=GlossaryEntry(
                            term=token,
                            category="智能识别",
                            explanation_zh="智能规则识别的专有名词或技术缩写，已保留原文避免误译。可在卡片中一键添加到自定义词库并补充释义。",
                            explanation_en="Heuristically detected proper noun or technical term preserved as-is. Save it to your custom glossary to add a custom explanation.",
                            source="heuristic",
                            enabled=True,
                        ),
                    )
                )

        matches.sort(key=lambda item: item.start)
        return matches
