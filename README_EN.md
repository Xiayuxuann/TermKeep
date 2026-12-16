<div align="center">

<img src="assets/icon.png" alt="TermKeep Logo" width="84" height="84" />

# TermKeep

**A free, open-source EN ⇄ ZH translator (Chrome/Edge Full-Page Bilingual Extension + Windows Desktop `.exe`) that preserves proper nouns and explains them on hover.**

[简体中文](README.md) · [English](README_EN.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

[![Release](https://img.shields.io/badge/Version-v0.2.0-2563eb.svg)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-3b82f6.svg)](LICENSE)
[![Glossary](https://img.shields.io/badge/Built--in%20Glossary-183%2B%20Terms-f59e0b.svg)](data/builtin_glossary.json)
[![Browser Extension](https://img.shields.io/badge/Chrome%20%2F%20Edge-MV3%20Extension-0ea5e9.svg)](#option-1-chrome--edge-browser-extension-translate-rendered-webpages-recommended)
[![Desktop](https://img.shields.io/badge/Windows-Desktop%20.exe-6366f1.svg)](#option-2-windows-desktop-termkeepexe-system-wide-selection)
[![Engine](https://img.shields.io/badge/Engine-Free%20%2B%20LLM%20Hybrid-10b981.svg)](#translation-engines)

</div>

---

## Why TermKeep?

Standard webpage translators constantly mangle proper nouns when translating between English and Chinese, while many glossary-aware or AI-powered browser extensions lock key features behind paid subscriptions. **TermKeep** is a **100% free, open-source, zero-config** translator offering both **full-page bilingual web reading** and **system-wide desktop selection translation**:

| Proper Noun | Typical Machine Translation | TermKeep Output |
| :--- | :--- | :--- |
| `Copilot` | 副驾驶 ("co-pilot") | Keeps **`Copilot`** highlighted + hover explanation card |
| `Transformer` | 变压器 ("electrical transformer") | Keeps **`Transformer`** highlighted + AI architecture explanation |
| `Cursor` | 光标 ("mouse cursor") | Keeps **`Cursor`** highlighted + AI code editor explanation |
| `Rust` | 生锈 ("iron rust") | Keeps **`Rust`** highlighted + systems language explanation |
| `Obsidian` | 黑曜石 ("volcanic glass") | Keeps **`Obsidian`** highlighted + Markdown knowledge base explanation |
| `DeepSeek-R1` | Split / mangled | Protects **`DeepSeek-R1`** intact with version suffix & parent glossary info |
| `` `npm install` `` | `npm 安装` | Automatically preserves inline code/commands in monospace pills |

---

## Live Demo

<div align="center">
  <img src="assets/demo.gif" alt="TermKeep Live Demo" width="520" />
</div>

> Demo flow: EN → ZH translation preserving `GitHub Copilot`, `Cursor`, `Transformer`, `RAG`, `Docker`, and `Rust` → interactive hover/click bilingual explanation cards → built-in glossary & LLM provider presets → ZH → EN translation preserving `Ollama`, `DeepSeek-R1`, and `Cursor`.

---

## Key Features

- **Direct Rendered-Webpage Translation (Chrome / Edge Manifest V3 Extension)**
  - **Viewport-First Lazy Translation**: Powered by `IntersectionObserver` + `MutationObserver` to handle dynamic SPA sites (GitHub, Reddit, X, docs) smoothly while skipping `<pre>` / `<code>` code blocks.
  - **Automatic Inline Code Protection**: Extracts inline `<code>` / `<kbd>` commands and identifiers inside paragraphs so snippets like `npm install` or `git push` stay verbatim in crisp monospace pills.
  - **Dominant Page Language Lock**: Auto-detects the webpage's main language and skips blocks already written in the target language.
  - **Bilingual Immersion & Replace Modes**: Press **`Alt + A`** to translate/restore any webpage, **`Alt + S`** to switch between bilingual and replace-in-place modes. Preserved proper nouns are highlighted directly inside the page with a **Shadow-DOM isolated hover explanation card** and inline glossary editor.
  - **Per-Site Rules & Selection Bubble**: One-click `Manual / Always Auto-Translate / Exclude Site` rules per domain in the toolbar popup, plus a floating `TK` selection bubble with one-click copy.
- **System-Wide Selection Translation on Windows (Desktop `.exe`)**
  - Highlight text in any app (browser, PDF viewer, VS Code, chat apps) and press **`Alt + Q`** to open the floating translator near your cursor, with automatic clipboard restore.
  - Includes **20-entry Recent History**, Always-on-Top toggle, Dark/Light themes, and System Tray background mode.
- **Proper-Noun Preservation + 183+ Built-in Glossary**
  - Ships with **183+ curated terms** covering AI models, agents, dev tools, frameworks, vector DBs, cloud platforms, and protocols with concise Chinese & English explanations.
  - Color-coded by source (**Inline Code**, **Custom Glossary**, **AI Context**, **Built-in Glossary**, **Heuristic Detection**) with 100% compatible JSON import/export across Desktop and Extension.
- **Hybrid Translation Engine (Truly Free)**
  - **Zero-Config Free Mode**: Resilient free fallback chain (Google → MyMemory with automatic cooldown) + placeholder protection — works out of the box with no API key.
  - **Optional Local & Cloud LLMs (OpenAI-Compatible)**: One-click presets for **Ollama** (100% local & free), **LM Studio**, **Google Gemini**, **DeepSeek**, **SiliconFlow**, and **Groq**. In LLM mode, unseen proper nouns outside your glossary are automatically preserved and explained in context.
  - **Hybrid Auto Mode (Recommended)**: Uses your configured LLM when reachable, and seamlessly falls back to the free engine in milliseconds if offline or unconfigured.

---

## Architecture

```mermaid
flowchart LR
    U1["Chrome / Edge Webpage<br/>(MV3 Extension)"] --> G["Proper-Noun Matcher<br/>183+ Built-in + Custom Glossary<br/>+ Version / CamelCase / Inline Code"]
    U2["Windows Desktop<br/>(Alt+Q WebView2)"] --> G
    G --> P["Placeholder Protector<br/>TK9000X / Keep-List"]
    P --> E{"Hybrid Router"}
    E -->|"Configured / Reachable"| LLM["OpenAI-Compat LLM<br/>Ollama / Gemini / DeepSeek"]
    E -->|"Zero-Config / Fallback"| FREE["Free Fallback Chain<br/>Google -> MyMemory"]
    LLM --> R["Restore Terms + Rich Segment Annotation"]
    FREE --> R
    R --> UI["Bilingual Render + Hover Tooltip Cards<br/>(Save / Edit Custom Glossary)"]
```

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
| **Free Zero-Config** (Google / MyMemory) | Free | None (out of the box) | 183+ built-in glossary + custom glossary + CamelCase / version / inline-code heuristics |
| **Ollama / LM Studio** (Local LLM) | 100% Free | Run locally, no API key | Context-aware detection & dynamic explanation of unseen proper nouns, 100% private |
| **Gemini / DeepSeek / SiliconFlow / Groq** | Free tier / low cost | Paste API key | Natural idiomatic translation + dynamic explanations for any domain |

### Quick Free LLM Setup

- **Local Ollama (100% Free & Offline)**:
  1. Install Ollama and pull a model: `ollama pull qwen2.5:7b` (or `deepseek-r1:8b`).
  2. For the **browser extension**, set the environment variable `OLLAMA_ORIGINS=*` and restart Ollama so the extension background worker can call `http://127.0.0.1:11434/v1`.
  3. Select the **`Ollama`** preset in TermKeep Settings, test connection, and save.
- **Cloud Free Tiers (Gemini / SiliconFlow / Groq)**:
  - Click any preset chip in Settings to auto-fill the `Base URL` and recommended model, paste your API key, and click **Test Connection**.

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

# Sync glossary, generate icons, and launch
.\.venv\Scripts\python.exe scripts\sync_glossary.py
.\.venv\Scripts\python.exe scripts\generate_icon.py
.\.venv\Scripts\python.exe run.py
```

Sync glossary, run tests, and build the standalone Windows `.exe` (~21 MB):

```powershell
powershell -ExecutionPolicy Bypass -File .\build_exe.ps1
```

The standalone executable will be generated at `dist\TermKeep.exe`.

---

## FAQ

<details>
<summary><strong>1. Can I sync custom glossaries between the Browser Extension and Desktop App?</strong></summary>

Yes! Both use the exact same JSON array schema. Export JSON from one side and import it into the other in seconds.
</details>

<details>
<summary><strong>2. Why does the Browser Extension fail to connect to local Ollama?</strong></summary>

Ollama blocks cross-origin requests from browser extensions by default. Set the environment variable `OLLAMA_ORIGINS=*` and restart Ollama.
</details>

<details>
<summary><strong>3. What if <code>Alt+A</code> or <code>Alt+Q</code> conflicts with another app?</strong></summary>

- In the Desktop app, change hotkeys directly in **Settings**.
- In Chrome/Edge, visit `chrome://extensions/shortcuts` or `edge://extensions/shortcuts` to rebind `Alt+A` / `Alt+S`.
</details>

---

## Project Structure

```text
TermKeep/
├── extension/                 # Chrome / Edge Manifest V3 Browser Extension (direct webpage translation)
│   ├── manifest.json          # MV3 manifest (context menus, Alt+A / Alt+S shortcuts)
│   ├── core/                  # ES modules: glossary matching, placeholder protection, language detection
│   ├── background/            # MV3 Service Worker: CORS-free hybrid translation, cache & host rules
│   ├── content/               # Viewport-first DOM translator + inline code protection + Shadow-DOM cards
│   ├── popup/                 # Toolbar popup (translate/restore, bilingual/replace, per-site rules)
│   └── options/               # Glossary CRUD, JSON import/export & LLM provider presets
├── core/                      # Windows Desktop Python core engine
│   ├── config.py              # Persistent config & LLM provider presets
│   ├── glossary.py            # Built-in/custom glossary & smart term matching
│   ├── protector.py           # Placeholder masking & rich segment annotation
│   ├── translator.py          # Hybrid engine (free fallback chain + OpenAI-compat LLM)
│   └── win_hotkey.py          # Native Win32 global hotkeys & selection capture
├── data/
│   └── builtin_glossary.json  # Single-source 183+ curated proper nouns
├── web/                       # Desktop WebView2 floating UI (with recent history)
├── scripts/                   # Icon generator, glossary sync & demo recorder
├── tests/                     # Python desktop tests + Node.js extension tests
├── CHANGELOG.md               # Release changelog
├── CONTRIBUTING.md            # Contribution guidelines
├── run.py                     # Windows desktop host (WebView2 + system tray)
├── termkeep.spec              # PyInstaller build specification
└── build_exe.ps1              # One-click sync, test & .exe build script
```

## Roadmap

- [x] Chrome / Edge Browser Extension (MV3 direct rendered-webpage translation, inline code protection, per-site rules, bilingual/replace modes, Shadow-DOM hover explanation cards)
- [x] Standalone Windows `.exe` (global hotkeys + recent history + system tray + WebView2 floating UI)
- [x] Hybrid translation engine (zero-config free chain + Ollama / Gemini / DeepSeek / OpenAI-compatible LLMs)
- [x] 183+ built-in glossary + custom JSON glossary import/export
- [ ] Community domain glossary packs (AI, medicine, finance, academia, gaming)
- [ ] Additional language pairs (Japanese, Korean, French, German)

## License

Released under the [MIT License](LICENSE). See [CONTRIBUTING.md](CONTRIBUTING.md) to add new proper nouns or submit PRs!
