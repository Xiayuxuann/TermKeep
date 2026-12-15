<div align="center">

<img src="assets/icon.png" alt="TermKeep Logo" width="84" height="84" />

# TermKeep

**A free, open-source EN ⇄ ZH translator (Chrome/Edge Full-Page Bilingual Extension + Windows Desktop `.exe`) that preserves proper nouns and explains them on hover.**

[简体中文](README.md) · [English](README_EN.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-3b82f6.svg)](LICENSE)
[![Browser Extension](https://img.shields.io/badge/Chrome%20%2F%20Edge-MV3%20Extension-0ea5e9.svg)](#option-1-chrome--edge-browser-extension-translate-rendered-webpages-recommended)
[![Desktop](https://img.shields.io/badge/Windows-Desktop%20.exe-6366f1.svg)](#option-2-windows-desktop-termkeepexe-system-wide-selection)
[![Engine](https://img.shields.io/badge/Engine-Free%20%2B%20LLM%20Hybrid-10b981.svg)](#translation-engines)

</div>

---

## Why TermKeep?

Standard webpage translators constantly mangle proper nouns when translating between English and Chinese, while many glossary-aware or AI-powered browser extensions lock key features behind paid subscriptions. **TermKeep** is a **100% free, open-source, zero-config** desktop translator built to solve this exact annoyance:

| Proper Noun | Typical Machine Translation | TermKeep Output |
| :--- | :--- | :--- |
| `Copilot` | 副驾驶 ("co-pilot") | Keeps **`Copilot`** highlighted + hover explanation card |
| `Transformer` | 变压器 ("electrical transformer") | Keeps **`Transformer`** highlighted + AI architecture explanation |
| `Cursor` | 光标 ("mouse cursor") | Keeps **`Cursor`** highlighted + AI code editor explanation |
| `Rust` | 生锈 ("iron rust") | Keeps **`Rust`** highlighted + systems language explanation |
| `Obsidian` | 黑曜石 ("volcanic glass") | Keeps **`Obsidian`** highlighted + Markdown knowledge base explanation |
| `DeepSeek-R1` | Split / mangled | Protects **`DeepSeek-R1`** intact with version suffix & parent glossary info |

---

## Live Demo

<div align="center">
  <img src="assets/demo.gif" alt="TermKeep Live Demo" width="520" />
</div>

> Demo flow: EN → ZH translation preserving `GitHub Copilot`, `Cursor`, `Transformer`, `RAG`, `Docker`, and `Rust` → interactive hover/click bilingual explanation cards → built-in 130+ glossary & LLM provider presets → ZH → EN translation preserving `Ollama`, `DeepSeek-R1`, and `Cursor`.

---

## Key Features

- **Proper-Noun Preservation + Hover Explanation Cards**
  - Ships with a curated **130+ built-in glossary** covering AI models, dev tools, frameworks, cloud platforms, and protocols with concise Chinese & English explanations.
  - Preserved terms are color-coded by source (**Built-in Glossary**, **Custom Glossary**, **AI Context Explanation**, **Heuristic Detection**). Hover or click any highlighted term to open a floating explanation card.
  - One-click **Save / Edit in Custom Glossary** or **Stop Protecting Term** directly from the tooltip card.
- **Hybrid Translation Engine (Truly Free)**
  - **Zero-Config Free Mode**: Uses a resilient multi-backend free translation chain (Google → MyMemory → Edge with automatic cooldown on failures) combined with placeholder protection — works out of the box with no API key.
  - **Optional Local & Cloud LLMs (OpenAI-Compatible)**: One-click presets for **Ollama** (100% local & free), **LM Studio**, **Google Gemini**, **DeepSeek**, **SiliconFlow**, and **Groq**. In LLM mode, newly encountered proper nouns outside your glossary are automatically preserved and explained in context.
  - **Hybrid Auto Mode (Recommended)**: Uses your configured LLM when reachable, and seamlessly falls back to the free engine in milliseconds if offline or unconfigured.
- **Direct Rendered-Webpage Translation (Chrome / Edge Manifest V3 Extension)**
  - **Viewport-First Lazy Translation**: Powered by `IntersectionObserver` + `MutationObserver` to handle dynamic SPA sites (GitHub, Reddit, X, docs) smoothly while skipping `<pre>` / `<code>` blocks.
  - **Bilingual Immersion & Replace Modes**: Press **`Alt + A`** to translate/restore any webpage, **`Alt + S`** to switch between side-by-side bilingual and replace-in-place modes. Preserved proper nouns are highlighted directly inside the page with a **Shadow-DOM isolated hover explanation card** and inline glossary editor.
  - **Selection Floating Bubble & Context Menus**: Highlight any snippet on a webpage to translate instantly.
- **System-Wide Selection Translation on Windows (Desktop `.exe`)**
  - Highlight text in any app (browser, PDF viewer, VS Code, chat apps) and press **`Alt + Q`** to open the floating translator near your cursor.
  - Automatically restores your previous clipboard contents after capturing the selection.
  - Includes Always-on-Top toggle, Dark/Light themes, and System Tray background mode.
- **Custom Glossary Manager & JSON Import/Export**
  - Add, edit, toggle, search, and share custom proper-noun glossaries as clean JSON files.

---

## Keyboard Shortcuts

| Target | Shortcut | Action |
| :--- | :--- | :--- |
| Browser Extension | `Alt + A` | Translate / restore the active webpage |
| Browser Extension | `Alt + S` | Toggle Bilingual vs. Replace display mode |
| Windows Desktop | `Alt + Q` | Translate currently selected text in any Windows app (customizable) |
| Windows Desktop | `Alt + Shift + Q` | Show / hide the TermKeep floating window |
| Windows Desktop | `Ctrl + Enter` | Translate text in the input box |
| Both | `Esc` | Dismiss tooltip/modal or hide window |

---

## Translation Engines

| Mode | Cost | Setup | Proper-Noun Intelligence |
| :--- | :--- | :--- | :--- |
| **Free Zero-Config** (Google / MyMemory) | Free | None (out of the box) | 130+ built-in glossary + custom glossary + CamelCase / version / acronym heuristics |
| **Ollama / LM Studio** (Local LLM) | 100% Free | Run locally, no API key | Context-aware detection & dynamic explanation of unseen proper nouns, 100% private |
| **Gemini / DeepSeek / SiliconFlow / Groq** | Free tier / low cost | Paste API key | Natural idiomatic translation + dynamic explanations for any domain |

---

## Quick Start

### Option 1: Chrome / Edge Browser Extension (Translate Rendered Webpages, Recommended)

Zero build step required — install in 10 seconds:

1. Clone or download this repository, then open your browser's Extensions page:
   - **Edge**: `edge://extensions`
   - **Chrome**: `chrome://extensions`
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the **`extension`** folder inside this repository.
4. Visit any English or Chinese webpage and click the TermKeep toolbar icon (or press **`Alt + A`**) for full-page bilingual translation with highlighted proper nouns and hover explanation cards!

### Option 2: Windows Desktop `TermKeep.exe` (System-Wide Selection)

Download `TermKeep.exe` from [Releases](https://github.com/Xiayuxuann/TermKeep/releases) (or build it below) and double-click to run. Powered by Windows 10/11's built-in Edge WebView2 — no Python or Electron runtime required.

### Option 3: Run or Build from Source

```powershell
git clone https://github.com/Xiayuxuann/TermKeep.git
cd TermKeep

# Create virtual environment and install dependencies
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Generate app icons and launch
.\.venv\Scripts\python.exe scripts\generate_icon.py
.\.venv\Scripts\python.exe run.py
```

Run tests and build the standalone Windows `.exe` (~21 MB):

```powershell
powershell -ExecutionPolicy Bypass -File .\build_exe.ps1
```

The standalone executable will be generated at `dist\TermKeep.exe`.

---

## Project Structure

```text
TermKeep/
├── extension/                 # Chrome / Edge Manifest V3 Browser Extension (direct webpage translation)
│   ├── manifest.json          # MV3 manifest (context menus, Alt+A / Alt+S shortcuts)
│   ├── core/                  # ES modules: glossary matching, placeholder protection, language detection
│   ├── background/            # MV3 Service Worker: CORS-free hybrid translation, caching & storage
│   ├── content/               # Viewport-first DOM translator + Shadow-DOM hover cards + selection bubble
│   ├── popup/                 # Toolbar popup (one-click translate/restore, bilingual/replace toggle)
│   └── options/               # Glossary CRUD, JSON import/export & LLM provider presets
├── core/                      # Windows Desktop Python core engine
│   ├── config.py              # Persistent config & LLM provider presets
│   ├── glossary.py            # Built-in/custom glossary & smart term matching
│   ├── protector.py           # Placeholder masking & rich segment annotation
│   ├── translator.py          # Hybrid engine (free fallback chain + OpenAI-compat LLM)
│   └── win_hotkey.py          # Native Win32 global hotkeys & selection capture
├── data/
│   └── builtin_glossary.json  # 130+ curated tech/AI/dev proper nouns
├── web/                       # Desktop WebView2 floating UI
├── tests/                     # Python desktop tests + Node.js extension tests
├── run.py                     # Windows desktop host (WebView2 + system tray)
├── termkeep.spec              # PyInstaller build specification
└── build_exe.ps1              # One-click test & .exe build script
```

## Roadmap

- [x] Chrome / Edge Browser Extension (MV3 direct rendered-webpage translation, bilingual/replace modes, Shadow-DOM hover explanation cards, selection bubble)
- [x] Standalone Windows `.exe` (global hotkeys + system tray + WebView2 floating UI)
- [x] Hybrid translation engine (zero-config free chain + Ollama / Gemini / DeepSeek / OpenAI-compatible LLMs)
- [x] Highlighted proper nouns + hover explanation cards + custom JSON glossary import/export
- [ ] Community domain glossary packs (AI, medicine, finance, academia, gaming)

## License

Released under the [MIT License](LICENSE). Issues, PRs, and glossary contributions are very welcome!
