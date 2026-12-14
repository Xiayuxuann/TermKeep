"""Hybrid EN<->ZH translation engine with zero-config free backends + OpenAI-compatible LLMs."""

from __future__ import annotations

import json
import re
import time
from typing import Any

import httpx

from core.config import ConfigManager
from core.glossary import GlossaryEntry, GlossaryManager
from core.protector import (
    annotate_segments,
    protect_text,
    restore_plain_text,
    strip_html_translation,
)

CJK_RE = re.compile(r"[\u4e00-\u9fff]")
LATIN_RE = re.compile(r"[A-Za-z]")


def detect_direction(text: str, preference: str = "auto") -> tuple[str, str]:
    """Return (source_lang, target_lang) as ('en', 'zh') or ('zh', 'en')."""
    if preference == "en2zh":
        return "en", "zh"
    if preference == "zh2en":
        return "zh", "en"

    cjk_count = len(CJK_RE.findall(text))
    latin_count = len(LATIN_RE.findall(text))
    # Even when a Chinese sentence contains several English proper nouns, 2+ CJK chars with >=25% weight implies Chinese.
    if cjk_count > 0 and (cjk_count * 2 >= latin_count or cjk_count >= 6):
        return "zh", "en"
    return "en", "zh"


class EdgeFreeBackend:
    """Microsoft Edge free translator backend supporting native HTML class='notranslate'."""

    AUTH_URL = "https://edge.microsoft.com/translate/auth"
    TRANSLATE_URL = "https://api-edge.cognitive.microsofttranslator.com/translate"
    USER_AGENT = (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0"
    )

    def __init__(self) -> None:
        self._token: str = ""
        self._token_expires_at: float = 0.0

    def _get_token(self, client: httpx.Client) -> str:
        now = time.time()
        if self._token and now < self._token_expires_at:
            return self._token
        resp = client.get(self.AUTH_URL, headers={"User-Agent": self.USER_AGENT})
        resp.raise_for_status()
        token = resp.text.strip()
        if not token:
            raise RuntimeError("Edge 翻译鉴权返回空令牌")
        self._token = token
        self._token_expires_at = now + 480  # ~8 minutes cache
        return token

    def translate_html(self, html_text: str, src: str, tgt: str, timeout: float = 10.0) -> str:
        edge_src = "zh-Hans" if src == "zh" else "en"
        edge_tgt = "zh-Hans" if tgt == "zh" else "en"
        with httpx.Client(timeout=timeout, trust_env=True, follow_redirects=True) as client:
            token = self._get_token(client)
            resp = client.post(
                self.TRANSLATE_URL,
                params={
                    "from": edge_src,
                    "to": edge_tgt,
                    "api-version": "3.0",
                    "textType": "html",
                },
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json",
                    "User-Agent": self.USER_AGENT,
                },
                json=[{"Text": html_text}],
            )
            if resp.status_code == 401:
                self._token = ""
                token = self._get_token(client)
                resp = client.post(
                    self.TRANSLATE_URL,
                    params={
                        "from": edge_src,
                        "to": edge_tgt,
                        "api-version": "3.0",
                        "textType": "html",
                    },
                    headers={
                        "Authorization": f"Bearer {token}",
                        "Content-Type": "application/json",
                        "User-Agent": self.USER_AGENT,
                    },
                    json=[{"Text": html_text}],
                )
            resp.raise_for_status()
            data = resp.json()
            translated_html = data[0]["translations"][0]["text"]
            return strip_html_translation(translated_html)


class GoogleFreeBackend:
    """Google Translate public gtx endpoint (works when accessible)."""

    URL = "https://translate.googleapis.com/translate_a/single"

    def translate_plain(self, text: str, src: str, tgt: str, timeout: float = 8.0) -> str:
        sl = "zh-CN" if src == "zh" else "en"
        tl = "zh-CN" if tgt == "zh" else "en"
        with httpx.Client(timeout=timeout, trust_env=True, follow_redirects=True) as client:
            resp = client.get(
                self.URL,
                params={
                    "client": "gtx",
                    "sl": sl,
                    "tl": tl,
                    "dt": "t",
                    "q": text,
                },
                headers={"User-Agent": "Mozilla/5.0"},
            )
            resp.raise_for_status()
            data = resp.json()
            chunks = [seg[0] for seg in data[0] if seg and seg[0]]
            return "".join(chunks)


class MyMemoryFreeBackend:
    """MyMemory public free translation API fallback."""

    URL = "https://api.mymemory.translated.net/get"

    def translate_plain(self, text: str, src: str, tgt: str, timeout: float = 10.0) -> str:
        pair = f"{'zh-CN' if src == 'zh' else 'en'}|{'zh-CN' if tgt == 'zh' else 'en'}"
        with httpx.Client(timeout=timeout, trust_env=True, follow_redirects=True) as client:
            resp = client.get(self.URL, params={"q": text, "langpair": pair})
            resp.raise_for_status()
            data = resp.json()
            translated = data.get("responseData", {}).get("translatedText", "")
            if not translated:
                raise RuntimeError("MyMemory 返回空译文")
            return translated


class OpenAICompatLLMBackend:
    """OpenAI-compatible LLM backend (Ollama, LM Studio, Gemini, DeepSeek, SiliconFlow, Groq, etc.)."""

    @staticmethod
    def _build_endpoint(base_url: str) -> str:
        clean = base_url.strip().rstrip("/")
        if clean.endswith("/chat/completions"):
            return clean
        return f"{clean}/chat/completions"

    @staticmethod
    def _extract_json(raw_text: str) -> dict[str, Any]:
        text = raw_text.strip()
        # Strip markdown fences if present
        fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text, flags=re.DOTALL)
        if fence_match:
            text = fence_match.group(1).strip()
        else:
            start = text.find("{")
            end = text.rfind("}")
            if start != -1 and end != -1 and end > start:
                text = text[start : end + 1]
        return json.loads(text)

    def translate(
        self,
        text: str,
        src: str,
        tgt: str,
        base_url: str,
        api_key: str,
        model: str,
        known_terms: list[str],
        timeout: float = 25.0,
        connect_timeout: float = 3.0,
    ) -> tuple[str, list[GlossaryEntry]]:
        target_label = "简体中文" if tgt == "zh" else "natural idiomatic English"
        source_label = "English" if src == "en" else "Chinese"
        keep_hint = ", ".join(known_terms[:30]) if known_terms else "无"

        system_prompt = (
            "You are TermKeep, a precision EN<->ZH translator specialized in preserving proper nouns.\n"
            "Rules:\n"
            f"1. Translate the user's {source_label} text into fluent, natural {target_label}.\n"
            "2. NEVER translate proper nouns: software/product/brand names (e.g., Copilot, Cursor, Docker, React, "
            "Transformer, Rust, Edge, Azure, Obsidian), AI models, frameworks, protocols, technical acronyms, "
            "code identifiers, or organization/project names. Always keep them in their exact original spelling.\n"
            "3. Preserve line breaks and formatting.\n"
            "4. For every proper noun or key technical term preserved in the translation, provide a concise, "
            "helpful explanation in both Chinese (explanation_zh) and English (explanation_en), plus a short category.\n"
            "5. Respond with ONLY valid JSON matching this exact schema (no extra prose):\n"
            '{"translation": "...", "terms": [{"term": "Copilot", "category": "AI 工具", '
            '"explanation_zh": "一句简明中文解释", "explanation_en": "One concise English explanation"}]}'
        )
        user_prompt = (
            f"Known terms that MUST stay untranslated if present: {keep_hint}\n\n"
            f"Text to translate:\n{text}"
        )

        endpoint = self._build_endpoint(base_url)
        headers = {"Content-Type": "application/json"}
        if api_key.strip():
            headers["Authorization"] = f"Bearer {api_key.strip()}"

        payload: dict[str, Any] = {
            "model": model.strip(),
            "temperature": 0.1,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }

        timeout_cfg = httpx.Timeout(timeout=timeout, connect=connect_timeout)
        with httpx.Client(timeout=timeout_cfg, trust_env=True, follow_redirects=True) as client:
            resp = client.post(endpoint, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()

        content = data["choices"][0]["message"]["content"]
        if isinstance(content, list):
            content = "".join(part.get("text", "") for part in content if isinstance(part, dict))

        try:
            parsed = self._extract_json(str(content))
            translation = str(parsed.get("translation", "")).strip()
            raw_terms = parsed.get("terms", [])
            ai_entries: list[GlossaryEntry] = []
            if isinstance(raw_terms, list):
                for item in raw_terms:
                    if not isinstance(item, dict):
                        continue
                    term = str(item.get("term", "")).strip()
                    if not term:
                        continue
                    ai_entries.append(
                        GlossaryEntry(
                            term=term,
                            category=str(item.get("category") or "AI 识别").strip(),
                            explanation_zh=str(item.get("explanation_zh", "")).strip(),
                            explanation_en=str(item.get("explanation_en", "")).strip(),
                            source="ai",
                            enabled=True,
                        )
                    )
            if not translation:
                raise ValueError("LLM 返回的 JSON 缺少 translation 字段")
            return translation, ai_entries
        except Exception:
            # Graceful degradation if a small local model ignores JSON format
            fallback_text = str(content).strip()
            if not fallback_text:
                raise
            return fallback_text, []

    def test_connection(self, base_url: str, api_key: str, model: str) -> dict[str, Any]:
        started = time.perf_counter()
        translation, terms = self.translate(
            text="GitHub Copilot helps developers write code faster.",
            src="en",
            tgt="zh",
            base_url=base_url,
            api_key=api_key,
            model=model,
            known_terms=["GitHub Copilot"],
            timeout=15.0,
            connect_timeout=5.0,
        )
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        return {
            "ok": True,
            "latency_ms": elapsed_ms,
            "sample": translation,
            "terms_detected": [t.term for t in terms],
        }


class HybridTranslator:
    """Orchestrates glossary protection, free translation engines, and optional LLM engines."""

    def __init__(self, config: ConfigManager, glossary: GlossaryManager) -> None:
        self.config = config
        self.glossary = glossary
        self.edge = EdgeFreeBackend()
        self.google = GoogleFreeBackend()
        self.mymemory = MyMemoryFreeBackend()
        self.llm = OpenAICompatLLMBackend()
        self._provider_cooldown: dict[str, float] = {}

    def _is_local_url(self, url: str) -> bool:
        lowered = (url or "").lower()
        return "127.0.0.1" in lowered or "localhost" in lowered or "0.0.0.0" in lowered

    def _can_try_llm_in_hybrid(self) -> bool:
        base_url = str(self.config.get("llm_base_url", "")).strip()
        model = str(self.config.get("llm_model", "")).strip()
        api_key = str(self.config.get("llm_api_key", "")).strip()
        if not base_url or not model:
            return False
        if self._is_local_url(base_url):
            return True
        return bool(api_key)

    def _translate_free(
        self,
        text: str,
        src: str,
        tgt: str,
        payload,
    ) -> tuple[str, str]:
        preferred = str(self.config.get("free_provider", "auto"))
        base_order = (
            ["google", "mymemory", "edge"]
            if preferred == "auto"
            else [preferred] + [p for p in ("google", "mymemory", "edge") if p != preferred]
        )

        # Push recently failed providers to the end in auto mode for snappy latency
        now = time.monotonic()
        if preferred == "auto":
            healthy = [p for p in base_order if self._provider_cooldown.get(p, 0.0) <= now]
            cooling = [p for p in base_order if self._provider_cooldown.get(p, 0.0) > now]
            order = healthy + cooling
        else:
            order = base_order

        errors: list[str] = []
        for provider in order:
            try:
                if provider == "google":
                    raw = self.google.translate_plain(payload.plain_masked, src, tgt)
                    self._provider_cooldown.pop(provider, None)
                    return restore_plain_text(raw, payload.placeholders), "Google 免费引擎"
                if provider == "mymemory":
                    raw = self.mymemory.translate_plain(payload.plain_masked, src, tgt)
                    self._provider_cooldown.pop(provider, None)
                    return restore_plain_text(raw, payload.placeholders), "MyMemory 免费引擎"
                if provider == "edge":
                    translated = self.edge.translate_html(payload.html_masked, src, tgt)
                    self._provider_cooldown.pop(provider, None)
                    return translated, "Edge 免费引擎"
            except Exception as exc:
                self._provider_cooldown[provider] = now + 300.0
                errors.append(f"{provider}: {exc}")

        raise RuntimeError("所有免费翻译引擎均不可用：" + " | ".join(errors))

    def translate(
        self,
        text: str,
        direction: str | None = None,
        mode_override: str | None = None,
    ) -> dict[str, Any]:
        cleaned = text.strip()
        if not cleaned:
            return {
                "ok": True,
                "source_text": "",
                "translated_text": "",
                "source_lang": "en",
                "target_lang": "zh",
                "engine_used": "",
                "fallback_note": "",
                "segments": [],
                "terms": [],
                "latency_ms": 0,
            }

        started = time.perf_counter()
        pref_dir = direction or str(self.config.get("direction", "auto"))
        src, tgt = detect_direction(cleaned, pref_dir)
        heuristic_on = bool(self.config.get("heuristic_protect", True))
        matches = self.glossary.find_matches(cleaned, heuristic=heuristic_on)
        payload = protect_text(cleaned, matches)
        matched_entries = [m.entry for m in matches]
        known_term_names = list(dict.fromkeys(m.matched_text for m in matches))

        mode = mode_override or str(self.config.get("engine_mode", "hybrid"))
        engine_used = ""
        fallback_note = ""
        ai_entries: list[GlossaryEntry] = []
        translated_text = ""

        if mode == "llm" or (mode == "hybrid" and self._can_try_llm_in_hybrid()):
            base_url = str(self.config.get("llm_base_url", "")).strip()
            api_key = str(self.config.get("llm_api_key", "")).strip()
            model = str(self.config.get("llm_model", "")).strip()
            timeout = float(self.config.get("llm_timeout", 25))
            connect_timeout = 0.8 if (mode == "hybrid" and self._is_local_url(base_url)) else 5.0
            try:
                translated_text, ai_entries = self.llm.translate(
                    text=cleaned,
                    src=src,
                    tgt=tgt,
                    base_url=base_url,
                    api_key=api_key,
                    model=model,
                    known_terms=known_term_names,
                    timeout=timeout,
                    connect_timeout=connect_timeout,
                )
                engine_used = f"大模型 · {model}"
            except Exception as exc:
                if mode == "llm":
                    raise RuntimeError(f"大模型翻译失败：{exc}") from exc
                fallback_note = f"大模型暂不可用，已自动回退免费引擎"

        if not translated_text:
            translated_text, engine_used = self._translate_free(cleaned, src, tgt, payload)

        # Merge matched glossary entries + AI-discovered terms (custom glossary still takes highest precedence)
        enriched_entries: list[GlossaryEntry] = []
        for ai_e in ai_entries:
            existing = self.glossary.lookup(ai_e.term)
            if existing and existing.source == "custom":
                enriched_entries.append(existing)
            else:
                # Keep AI contextual explanation, or fill in built-in if AI left one blank
                if existing and not ai_e.explanation_zh:
                    ai_e.explanation_zh = existing.explanation_zh
                if existing and not ai_e.explanation_en:
                    ai_e.explanation_en = existing.explanation_en
                enriched_entries.append(ai_e)
        enriched_entries.extend(matched_entries)

        segments, terms_used = annotate_segments(translated_text, enriched_entries)
        latency_ms = int((time.perf_counter() - started) * 1000)

        return {
            "ok": True,
            "source_text": cleaned,
            "translated_text": translated_text,
            "source_lang": src,
            "target_lang": tgt,
            "engine_used": engine_used,
            "fallback_note": fallback_note,
            "segments": segments,
            "terms": terms_used,
            "latency_ms": latency_ms,
        }
