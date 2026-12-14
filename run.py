"""TermKeep Desktop Application Entry Point (Windows WebView2 + System Tray + Global Hotkeys)."""

from __future__ import annotations

import json
import os
import sys
import threading
import time
from typing import Any

import pystray
import webview
from PIL import Image

from core.config import APP_NAME, APP_VERSION, LLM_PRESETS, ConfigManager, get_resource_path
from core.glossary import GlossaryManager
from core.translator import HybridTranslator
from core.win_hotkey import (
    GlobalHotkeyManager,
    bring_window_to_front,
    capture_selected_text,
    find_window_by_title,
    get_clipboard_text,
    get_popup_position,
    set_clipboard_text,
    set_window_topmost,
)

WINDOW_TITLE = f"{APP_NAME} · 专有名词友好翻译"
DEFAULT_WIDTH = 560
DEFAULT_HEIGHT = 650

HK_TRANSLATE_SELECTION = 101
HK_TOGGLE_WINDOW = 102


class TermKeepBridge:
    """JavaScript <-> Python API bridge exposed to the WebView2 UI."""

    def __init__(self, app: "TermKeepApp") -> None:
        # Prefix with underscore so pywebview does NOT introspect internal Python/WinForms objects.
        self._app = app

    def get_bootstrap(self) -> dict[str, Any]:
        return {
            "app_name": APP_NAME,
            "version": APP_VERSION,
            "config": self._app.config.get_all(),
            "presets": LLM_PRESETS,
            "hotkey_errors": self._app.hotkey_errors,
            "glossary_count": len(self._app.glossary.list_all()),
        }

    def translate(self, text: str, direction: str = "auto", mode_override: str = "") -> dict[str, Any]:
        try:
            return self._app.translator.translate(
                text=text,
                direction=direction or None,
                mode_override=mode_override or None,
            )
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def get_glossary(self) -> list[dict[str, Any]]:
        return self._app.glossary.list_all()

    def upsert_term(
        self,
        term: str,
        explanation_zh: str = "",
        explanation_en: str = "",
        category: str = "自定义",
        enabled: bool = True,
    ) -> dict[str, Any]:
        try:
            entry = self._app.glossary.upsert_custom(
                term=term,
                explanation_zh=explanation_zh,
                explanation_en=explanation_en,
                category=category,
                enabled=enabled,
            )
            return {"ok": True, "entry": entry}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def delete_term(self, term: str) -> dict[str, Any]:
        ok = self._app.glossary.delete_custom(term)
        return {"ok": ok}

    def toggle_term(self, term: str, enabled: bool) -> dict[str, Any]:
        entry = self._app.glossary.toggle_term(term, enabled)
        return {"ok": True, "entry": entry}

    def export_custom_glossary(self) -> dict[str, Any]:
        return {"ok": True, "json": self._app.glossary.export_custom_json()}

    def import_custom_glossary(self, raw_json: str) -> dict[str, Any]:
        try:
            count = self._app.glossary.import_custom_json(raw_json)
            return {"ok": True, "count": count}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def save_config(self, patch: dict[str, Any]) -> dict[str, Any]:
        old_hk_t = self._app.config.get("hotkey_translate")
        old_hk_w = self._app.config.get("hotkey_toggle")
        updated = self._app.config.update(patch)

        if "always_on_top" in patch:
            self._app.apply_topmost(bool(updated.get("always_on_top", True)))

        if (
            updated.get("hotkey_translate") != old_hk_t
            or updated.get("hotkey_toggle") != old_hk_w
        ):
            self._app.register_hotkeys()

        return {
            "ok": True,
            "config": updated,
            "hotkey_errors": self._app.hotkey_errors,
        }

    def test_llm_connection(self, base_url: str, api_key: str, model: str) -> dict[str, Any]:
        try:
            return self._app.translator.llm.test_connection(base_url, api_key, model)
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def copy_text(self, text: str) -> dict[str, Any]:
        ok = set_clipboard_text(text)
        return {"ok": ok}

    def toggle_topmost(self) -> dict[str, Any]:
        new_val = not bool(self._app.config.get("always_on_top", True))
        self._app.config.update({"always_on_top": new_val})
        self._app.apply_topmost(new_val)
        return {"ok": True, "always_on_top": new_val}

    def hide_window(self) -> dict[str, Any]:
        self._app.hide_window()
        return {"ok": True}

    def quit_app(self) -> dict[str, Any]:
        threading.Thread(target=self._app.quit, daemon=True).start()
        return {"ok": True}


class TermKeepApp:
    """Main desktop coordinator owning WebView2 window, system tray, and global hotkeys."""

    def __init__(self) -> None:
        self.config = ConfigManager()
        self.glossary = GlossaryManager(self.config)
        self.translator = HybridTranslator(self.config, self.glossary)
        self.hotkeys = GlobalHotkeyManager()
        self.hotkey_errors: dict[int, str] = {}
        self.bridge = TermKeepBridge(self)

        self.window: webview.Window | None = None
        self.tray: pystray.Icon | None = None
        self._is_visible = True
        self._quitting = False
        self._hwnd = 0

    def _resolve_hwnd(self) -> int:
        if not self._hwnd:
            self._hwnd = find_window_by_title(WINDOW_TITLE)
        return self._hwnd

    def apply_topmost(self, on_top: bool) -> None:
        if self.window:
            try:
                self.window.on_top = on_top
            except Exception:
                pass
        hwnd = self._resolve_hwnd()
        if hwnd:
            set_window_topmost(hwnd, on_top)

    def show_window(self, near_cursor: bool = False) -> None:
        if not self.window:
            return
        if near_cursor:
            try:
                x, y = get_popup_position(DEFAULT_WIDTH, DEFAULT_HEIGHT)
                self.window.move(x, y)
            except Exception:
                pass
        try:
            self.window.show()
            self.window.restore()
        except Exception:
            pass
        self._is_visible = True
        hwnd = self._resolve_hwnd()
        if hwnd:
            bring_window_to_front(hwnd, bool(self.config.get("always_on_top", True)))

    def hide_window(self) -> None:
        if not self.window:
            return
        try:
            self.window.hide()
        except Exception:
            pass
        self._is_visible = False

    def toggle_window(self) -> None:
        if self._is_visible:
            self.hide_window()
        else:
            self.show_window(near_cursor=False)

    def push_text_to_ui(self, text: str) -> None:
        if not self.window:
            return
        payload = json.dumps(text, ensure_ascii=False)
        try:
            self.window.evaluate_js(f"window.__termkeepReceiveText && window.__termkeepReceiveText({payload});")
        except Exception:
            pass

    def handle_translate_selection(self) -> None:
        restore = bool(self.config.get("restore_clipboard", True))
        selected = capture_selected_text(restore_clipboard=restore)
        self.show_window(near_cursor=True)
        if selected:
            # Tiny delay ensures WebView2 receives focus and updates cleanly
            time.sleep(0.05)
            self.push_text_to_ui(selected)
        else:
            try:
                if self.window:
                    self.window.evaluate_js("window.__termkeepFocusInput && window.__termkeepFocusInput();")
            except Exception:
                pass

    def handle_translate_clipboard(self) -> None:
        clip = get_clipboard_text().strip()
        self.show_window(near_cursor=False)
        if clip:
            time.sleep(0.05)
            self.push_text_to_ui(clip)

    def register_hotkeys(self) -> None:
        hk_translate = str(self.config.get("hotkey_translate", "Alt+Q"))
        hk_toggle = str(self.config.get("hotkey_toggle", "Alt+Shift+Q"))
        self.hotkey_errors = self.hotkeys.start(
            {
                HK_TRANSLATE_SELECTION: (hk_translate, self.handle_translate_selection),
                HK_TOGGLE_WINDOW: (hk_toggle, self.toggle_window),
            }
        )

    def _load_tray_image(self) -> Image.Image:
        png_path = get_resource_path("assets/icon.png")
        if png_path.exists():
            return Image.open(png_path)
        return Image.new("RGBA", (64, 64), (59, 130, 246, 255))

    def _start_tray(self) -> None:
        image = self._load_tray_image()
        menu = pystray.Menu(
            pystray.MenuItem("打开 TermKeep 翻译窗", lambda _icon, _item: self.show_window(False), default=True),
            pystray.MenuItem("翻译剪贴板内容", lambda _icon, _item: self.handle_translate_clipboard()),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem(
                "窗口置顶",
                lambda _icon, _item: self.bridge.toggle_topmost(),
                checked=lambda _item: bool(self.config.get("always_on_top", True)),
            ),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("退出 TermKeep", lambda _icon, _item: self.quit()),
        )
        self.tray = pystray.Icon(APP_NAME, image, f"{APP_NAME} (划词翻译: {self.config.get('hotkey_translate', 'Alt+Q')})", menu)
        threading.Thread(target=self.tray.run, name="TermKeepTray", daemon=True).start()

    def _on_closing(self) -> bool:
        # Minimize to system tray when user clicks the window close button (X), unless explicitly quitting.
        if self._quitting:
            return True
        self.hide_window()
        return False

    def _on_loaded(self) -> None:
        self._resolve_hwnd()
        self.apply_topmost(bool(self.config.get("always_on_top", True)))

    def quit(self) -> None:
        if self._quitting:
            return
        self._quitting = True
        self.hotkeys.stop()
        if self.tray:
            try:
                self.tray.stop()
            except Exception:
                pass
        if self.window:
            try:
                self.window.destroy()
            except Exception:
                pass
        os._exit(0)

    def run(self) -> None:
        self.register_hotkeys()
        self._start_tray()

        html_path = get_resource_path("web/index.html")
        self.window = webview.create_window(
            title=WINDOW_TITLE,
            url=html_path.as_uri(),
            js_api=self.bridge,
            width=DEFAULT_WIDTH,
            height=DEFAULT_HEIGHT,
            min_size=(420, 480),
            on_top=bool(self.config.get("always_on_top", True)),
            text_select=True,
            background_color="#0f1117" if self.config.get("theme", "dark") == "dark" else "#f8fafc",
        )
        self.window.events.closing += self._on_closing
        self.window.events.loaded += self._on_loaded

        webview.start(gui="edgechromium", debug=False)
        self.hotkeys.stop()


def main() -> None:
    # Ensure crisp HiDPI rendering on Windows
    try:
        import ctypes

        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        try:
            import ctypes

            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:
            pass

    app = TermKeepApp()
    app.run()


if __name__ == "__main__":
    main()
