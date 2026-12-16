# Changelog

All notable changes to **TermKeep** will be documented in this file.

## [v0.2.0] - 2026-12-16

### Added
- **Chrome / Edge Browser Extension (Manifest V3)** in `extension/` for direct rendered-webpage translation:
  - Viewport-first lazy translation (`IntersectionObserver`) + dynamic SPA tracking (`MutationObserver`) skipping `<pre>` / `<code>` code blocks.
  - One-click **Bilingual Immersion** vs **Replace** display toggle (`Alt + S`) and page restore (`Alt + A`).
  - **Shadow-DOM isolated hover/click explanation cards** right inside webpages, with inline custom glossary saving/editing and one-click disable + re-translate.
  - **Inline `<code>` / `<kbd>` protection** inside paragraphs: automatically preserves commands and shortcuts (e.g., `npm install`, `git push`) verbatim in monospace highlight pills.
  - **Per-site host rules** in toolbar popup: one-click `手动` / `始终自动译` / `排除此站` per domain.
  - **Selection floating bubble (`TK`)** with one-click copy translation, plus right-click context menus.
  - Full extension Options page for custom glossary CRUD, JSON import/export (compatible with Desktop), and OpenAI-compatible LLM presets.
- **Expanded Built-in Glossary (133 → 183+ terms)** covering AI agents/inference (`Windsurf`, `Cline`, `Aider`, `OpenRouter`, `Mistral`, `Grok`, `Flux`, `ComfyUI`, `GGUF`, `llama.cpp`, `MLX`, `ONNX`, `TensorRT`, `Triton`), modern frameworks (`FastAPI`, `Svelte`, `Astro`, `Nuxt`, `Three.js`, `WebGPU`, `Bun`, `Deno`, `uv`, `Cargo`), and databases/infra (`ClickHouse`, `DuckDB`, `Milvus`, `Qdrant`, `Prometheus`, `Grafana`, `Kafka`, etc.).
- **Single-source glossary sync script** (`scripts/sync_glossary.py`) integrated into `build_exe.ps1`.
- **Desktop Translation History**: collapsible recent 20-entry history panel in the Windows desktop UI for instant recall.
- **Documentation & Governance**: added `CHANGELOG.md`, `CONTRIBUTING.md`, Mermaid architecture diagrams, LLM setup guides, and FAQ in both Chinese and English READMEs.

### Improved
- **Dominant Page Language Lock**: extension auto-detects a page's main language and skips paragraphs already written in the target language.
- **Mixed-Language Detection Accuracy**: improved Chinese-with-English-terms detection (e.g., `我用 Ollama 跑 DeepSeek-R1 和 Cursor。`) in both Desktop (`core/translator.py`) and Extension (`extension/core/protector.js`).
- **Node.js Automated Test Suite**: added `tests/test_extension_core.mjs` covering MV3 manifest validation, syntax checks, language detection, versioned/heuristic term matching, and placeholder round-tripping.

## [v0.1.0] - 2026-12-14

### Added
- Initial open-source release of **TermKeep** Windows Desktop Translator (`TermKeep.exe`, PyInstaller + Edge WebView2).
- 133 built-in tech/AI/dev proper nouns with Chinese & English explanations.
- Hybrid translation engine: zero-config free fallback chain (Google → MyMemory → Edge with cooldown) + OpenAI-compatible LLM presets (Ollama, LM Studio, Gemini, DeepSeek, SiliconFlow, Groq).
- Native Win32 global hotkeys (`Alt + Q` selection translate, `Alt + Shift + Q` show/hide), clipboard auto-restore, and system tray mode.
- Dark/Light themes, highlighted proper-noun pills, hover/click explanation cards, custom glossary CRUD, and JSON import/export.
- Bilingual `README.md` / `README_EN.md` and live-recorded demo GIF (`assets/demo.gif`).
