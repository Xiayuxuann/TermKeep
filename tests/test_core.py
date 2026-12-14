"""Automated tests for TermKeep core glossary, protector, and hybrid translator."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from core.config import ConfigManager
from core.glossary import GlossaryManager
from core.protector import annotate_segments, protect_text, restore_plain_text, strip_html_translation
from core.translator import HybridTranslator, OpenAICompatLLMBackend, detect_direction
from core.win_hotkey import parse_hotkey


class TestTermKeepCore(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        tmp_path = Path(self.tmp.name)
        self.config = ConfigManager(config_path=tmp_path / "config.json")
        self.glossary = GlossaryManager(
            config=self.config,
            builtin_path=ROOT / "data" / "builtin_glossary.json",
            custom_path=tmp_path / "custom_glossary.json",
        )

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_direction_detection(self) -> None:
        self.assertEqual(detect_direction("GitHub Copilot helps developers."), ("en", "zh"))
        self.assertEqual(detect_direction("我用 Cursor 和 Ollama 写代码。"), ("zh", "en"))
        self.assertEqual(detect_direction("Hello world", "zh2en"), ("zh", "en"))
        self.assertEqual(detect_direction("你好世界", "en2zh"), ("en", "zh"))

    def test_longest_match_and_word_boundaries(self) -> None:
        text = "GitHub Copilot is a digital assistant using rapid APIs and Docker."
        matches = self.glossary.find_matches(text, heuristic=True)
        matched_texts = [m.matched_text for m in matches]
        self.assertIn("GitHub Copilot", matched_texts)
        self.assertNotIn("Git", matched_texts)  # must not match inside "digital"
        self.assertNotIn("API", matched_texts)  # must not match inside "rapid"
        self.assertIn("Docker", matched_texts)

    def test_heuristic_proper_nouns(self) -> None:
        text = "We use FastAPI, Three.js, and DeepSeek-R1 for FREE deployment."
        matches = self.glossary.find_matches(text, heuristic=True)
        matched_texts = [m.matched_text for m in matches]
        self.assertIn("FastAPI", matched_texts)
        self.assertIn("Three.js", matched_texts)
        self.assertIn("DeepSeek-R1", matched_texts)
        self.assertNotIn("FREE", matched_texts)  # stopword must not be flagged

    def test_custom_glossary_crud_and_io(self) -> None:
        self.glossary.upsert_custom(
            term="TermKeep",
            explanation_zh="开源免费的专有名词友好翻译器",
            explanation_en="Open-source proper-noun-preserving translator",
            category="开源项目",
        )
        found = self.glossary.lookup("termkeep")
        self.assertIsNotNone(found)
        self.assertEqual(found.source, "custom")

        exported = self.glossary.export_custom_json()
        self.assertIn("TermKeep", exported)

        self.assertTrue(self.glossary.delete_custom("TermKeep"))
        self.assertIsNone(self.glossary.lookup("TermKeep"))

        imported_count = self.glossary.import_custom_json(exported)
        self.assertEqual(imported_count, 1)
        self.assertIsNotNone(self.glossary.lookup("TermKeep"))

    def test_protection_and_restoration(self) -> None:
        text = "Copilot uses Transformer and RAG."
        matches = self.glossary.find_matches(text, heuristic=True)
        payload = protect_text(text, matches)

        self.assertIn('<span class="notranslate">Copilot</span>', payload.html_masked)
        self.assertIn('<span class="notranslate">Transformer</span>', payload.html_masked)
        self.assertNotIn("Copilot", payload.plain_masked)

        fake_mt = payload.plain_masked.replace("uses", "使用").replace("and", "和")
        restored = restore_plain_text(fake_mt, payload.placeholders)
        self.assertIn("Copilot", restored)
        self.assertIn("Transformer", restored)
        self.assertIn("RAG", restored)

        stripped = strip_html_translation(
            '<span class="notranslate">Copilot</span> 使用 <span class="notranslate">Transformer</span>。'
        )
        self.assertEqual(stripped, "Copilot 使用 Transformer。")

        segments, terms = annotate_segments(stripped, [m.entry for m in matches])
        term_segs = [s["text"] for s in segments if s["type"] == "term"]
        self.assertEqual(term_segs, ["Copilot", "Transformer"])
        self.assertEqual(len(terms), 2)

    def test_llm_json_extractor(self) -> None:
        raw = '```json\n{"translation": "Copilot 很实用。", "terms": [{"term": "Copilot", "category": "AI 工具", "explanation_zh": "AI 助手", "explanation_en": "AI assistant"}]}\n```'
        parsed = OpenAICompatLLMBackend._extract_json(raw)
        self.assertEqual(parsed["translation"], "Copilot 很实用。")
        self.assertEqual(parsed["terms"][0]["term"], "Copilot")

    def test_hotkey_parser(self) -> None:
        mods, vk = parse_hotkey("Alt+Q")
        self.assertTrue(mods > 0)
        self.assertEqual(vk, ord("Q"))
        with self.assertRaises(ValueError):
            parse_hotkey("Q")

    def test_live_free_translation_preserves_proper_nouns(self) -> None:
        """Smoke test against live free engine to verify Copilot/Transformer/Docker stay untouched."""
        self.config.update({"engine_mode": "free"})
        translator = HybridTranslator(self.config, self.glossary)

        en_res = translator.translate(
            "GitHub Copilot and Cursor use Transformer models with Docker to speed up Rust development."
        )
        self.assertTrue(en_res["ok"])
        translated_zh = en_res["translated_text"]
        print("\n[LIVE EN->ZH]", en_res["engine_used"], "=>", translated_zh)
        for must_keep in ("GitHub Copilot", "Cursor", "Transformer", "Docker", "Rust"):
            self.assertIn(must_keep, translated_zh)
        self.assertNotIn("副驾驶", translated_zh)
        self.assertNotIn("变压器", translated_zh)

        zh_res = translator.translate("我喜欢在本地用 Ollama 运行 DeepSeek，并配合 Cursor 写代码。")
        self.assertTrue(zh_res["ok"])
        translated_en = zh_res["translated_text"]
        print("[LIVE ZH->EN]", zh_res["engine_used"], "=>", translated_en)
        for must_keep in ("Ollama", "DeepSeek", "Cursor"):
            self.assertIn(must_keep, translated_en)


if __name__ == "__main__":
    unittest.main(verbosity=2)
