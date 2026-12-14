"""Record a clean, window-cropped live demo GIF & hero screenshot of TermKeep."""

from __future__ import annotations

import ctypes
import ctypes.wintypes as wt
import json
import os
import sys
import threading
import time
from pathlib import Path

from PIL import Image, ImageGrab
import webview

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from core.config import ConfigManager, get_resource_path
from core.glossary import GlossaryManager
from core.translator import HybridTranslator
from core.win_hotkey import bring_window_to_front, find_window_by_title
from run import TermKeepApp, TermKeepBridge

DEMO_TITLE = "TermKeep · 专有名词友好翻译"
WIN_W = 560
WIN_H = 660

DWMWA_EXTENDED_FRAME_BOUNDS = 9


def get_clean_window_bbox(hwnd: int) -> tuple[int, int, int, int]:
    """Return exact visible window bounds (excluding invisible Windows 11 shadow border)."""
    rect = wt.RECT()
    dwmapi = ctypes.windll.dwmapi
    hr = dwmapi.DwmGetWindowAttribute(
        wt.HWND(hwnd),
        wt.DWORD(DWMWA_EXTENDED_FRAME_BOUNDS),
        ctypes.byref(rect),
        ctypes.sizeof(rect),
    )
    if hr != 0:
        ctypes.windll.user32.GetWindowRect(hwnd, ctypes.byref(rect))
    return (int(rect.left), int(rect.top), int(rect.right), int(rect.bottom))


def capture_frame(bbox: tuple[int, int, int, int]) -> Image.Image:
    img = ImageGrab.grab(bbox=bbox)
    return img.convert("RGB")


class RecorderApp(TermKeepApp):
    """Subclass of TermKeepApp with no global hotkeys/tray, driven deterministically for demo recording."""

    def __init__(self) -> None:
        self.config = ConfigManager(config_path=ROOT / "build" / "demo_config.json")
        self.config.update({"engine_mode": "free", "theme": "dark", "always_on_top": True})
        self.glossary = GlossaryManager(self.config, custom_path=ROOT / "build" / "demo_custom.json")
        self.translator = HybridTranslator(self.config, self.glossary)
        self.hotkey_errors = {}
        self.bridge = TermKeepBridge(self)
        self.window = None
        self.tray = None
        self._is_visible = True
        self._quitting = False
        self._hwnd = 0
        self.frames: list[tuple[Image.Image, int]] = []  # (image, duration_ms)

    def _run_script(self) -> None:
        time.sleep(1.2)
        hwnd = find_window_by_title(DEMO_TITLE)
        if not hwnd:
            print("ERROR: Could not find demo window HWND")
            os._exit(1)
        bring_window_to_front(hwnd, always_on_top=True)
        time.sleep(0.5)
        bbox = get_clean_window_bbox(hwnd)
        print("Recording bbox:", bbox)

        def snap(duration_ms: int = 120) -> Image.Image:
            img = capture_frame(bbox)
            self.frames.append((img, duration_ms))
            return img

        def eval_js(code: str) -> None:
            if self.window:
                self.window.evaluate_js(code)

        # Scene 1: Initial empty dark state
        snap(850)

        # Scene 2: Smoothly fill English sentence with proper nouns
        en_text = (
            "GitHub Copilot and Cursor use Transformer models with RAG and Docker "
            "to speed up Rust development."
        )
        words = en_text.split(" ")
        accum = ""
        for idx, word in enumerate(words):
            accum = (accum + " " + word).strip()
            eval_js(
                f"document.getElementById('source-input').value = {json.dumps(accum)};"
                "document.getElementById('source-input').dispatchEvent(new Event('input'));"
            )
            if idx % 2 == 1 or idx == len(words) - 1:
                time.sleep(0.08)
                snap(90)

        # Click Translate and wait cleanly until highlighted proper-noun tokens render
        eval_js("document.getElementById('btn-translate').click();")
        for step in range(90):
            time.sleep(0.15)
            count = self.window.evaluate_js(
                "document.querySelectorAll('#result-body .term-token').length"
            )
            if isinstance(count, (int, float)) and count > 0:
                break
            if step % 3 == 0:
                snap(120)

        time.sleep(0.35)
        snap(1600)

        # Scene 3: Click 'GitHub Copilot' pill to show explanation card
        eval_js(
            "(() => {"
            "  const el = Array.from(document.querySelectorAll('#result-body .term-token'))"
            "    .find(x => x.textContent.includes('Copilot'));"
            "  if (el) el.click();"
            "})();"
        )
        time.sleep(0.4)
        hero_img = snap(2300)
        hero_img.save(ROOT / "assets" / "screenshot_translate.png", format="PNG")

        # Scene 4: Click 'Transformer' pill to show explanation card
        eval_js(
            "(() => {"
            "  const el = Array.from(document.querySelectorAll('#result-body .term-token'))"
            "    .find(x => x.textContent.includes('Transformer'));"
            "  if (el) el.click();"
            "})();"
        )
        time.sleep(0.4)
        snap(2200)

        # Scene 5: Switch to Glossary tab
        eval_js("document.querySelector('.nav-tab[data-tab=\"glossary\"]').click();")
        time.sleep(0.45)
        snap(1600)

        # Scene 6: Switch to Settings tab (LLM presets)
        eval_js("document.querySelector('.nav-tab[data-tab=\"settings\"]').click();")
        time.sleep(0.45)
        snap(1700)

        # Scene 7: Back to Translate + ZH -> EN demo with DeepSeek-R1 & Ollama
        eval_js("document.querySelector('.nav-tab[data-tab=\"translate\"]').click();")
        time.sleep(0.25)
        zh_text = "我想用本地的 Ollama 运行 DeepSeek-R1，再配合 Cursor 写代码。"
        eval_js(
            f"document.getElementById('source-input').value = {json.dumps(zh_text)};"
            "document.getElementById('source-input').dispatchEvent(new Event('input'));"
            "document.getElementById('btn-translate').click();"
        )
        for _ in range(90):
            time.sleep(0.15)
            ready = self.window.evaluate_js(
                "document.getElementById('lang-badge').textContent.includes('中文 → EN') && "
                "document.querySelectorAll('#result-body .term-token').length > 0"
            )
            if ready:
                break
        time.sleep(0.35)
        snap(1400)

        # Click 'DeepSeek-R1' pill to show versioned proper-noun explanation
        eval_js(
            "(() => {"
            "  const el = Array.from(document.querySelectorAll('#result-body .term-token'))"
            "    .find(x => x.textContent.includes('DeepSeek'));"
            "  if (el) el.click();"
            "})();"
        )
        time.sleep(0.4)
        snap(2300)

        # Export optimized animated GIF
        self._save_gif()
        if self.window:
            self.window.destroy()
        os._exit(0)

    def _save_gif(self) -> None:
        if not self.frames:
            return
        out_path = ROOT / "assets" / "demo.gif"
        # Resize slightly to crisp 520px width for fast GitHub README loading
        target_w = 520
        paletted: list[Image.Image] = []
        durations: list[int] = []
        for img, dur in self.frames:
            w, h = img.size
            if w > target_w:
                new_h = int(h * (target_w / w))
                img = img.resize((target_w, new_h), Image.Resampling.LANCZOS)
            paletted.append(img.quantize(colors=256, method=Image.Quantize.MEDIANCUT))
            durations.append(dur)

        paletted[0].save(
            out_path,
            save_all=True,
            append_images=paletted[1:],
            duration=durations,
            loop=0,
            optimize=True,
        )
        size_kb = out_path.stat().st_size / 1024
        print(f"Saved {out_path} ({len(paletted)} frames, {size_kb:.1f} KB)")

    def run_recorder(self) -> None:
        html_path = get_resource_path("web/index.html")
        self.window = webview.create_window(
            title=DEMO_TITLE,
            url=html_path.as_uri(),
            js_api=self.bridge,
            width=WIN_W,
            height=WIN_H,
            x=120,
            y=80,
            on_top=True,
            background_color="#0f1117",
        )
        self.window.events.loaded += lambda: threading.Thread(target=self._run_script, daemon=True).start()
        webview.start(gui="edgechromium", debug=False)


if __name__ == "__main__":
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        pass
    RecorderApp().run_recorder()
