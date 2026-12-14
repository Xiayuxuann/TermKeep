"""Persistent configuration management for TermKeep."""

from __future__ import annotations

import json
import os
import sys
from copy import deepcopy
from pathlib import Path
from typing import Any


APP_NAME = "TermKeep"
APP_VERSION = "0.1.0"

LLM_PRESETS: dict[str, dict[str, str]] = {
    "ollama": {
        "name": "Ollama (本地免费)",
        "base_url": "http://127.0.0.1:11434/v1",
        "model": "qwen2.5:7b",
        "api_key_hint": "本地免填 (可留空)",
    },
    "lmstudio": {
        "name": "LM Studio (本地免费)",
        "base_url": "http://127.0.0.1:1234/v1",
        "model": "local-model",
        "api_key_hint": "本地免填 (可留空)",
    },
    "gemini": {
        "name": "Google Gemini (OpenAI 兼容)",
        "base_url": "https://generativelanguage.googleapis.com/v1beta/openai",
        "model": "gemini-2.5-flash",
        "api_key_hint": "填入 Google AI Studio API Key",
    },
    "deepseek": {
        "name": "DeepSeek",
        "base_url": "https://api.deepseek.com/v1",
        "model": "deepseek-chat",
        "api_key_hint": "填入 DeepSeek API Key",
    },
    "siliconflow": {
        "name": "硅基流动 SiliconFlow (含免费模型)",
        "base_url": "https://api.siliconflow.cn/v1",
        "model": "Qwen/Qwen2.5-7B-Instruct",
        "api_key_hint": "填入 SiliconFlow API Key",
    },
    "groq": {
        "name": "Groq (超高速免费层级)",
        "base_url": "https://api.groq.com/openai/v1",
        "model": "llama-3.3-70b-versatile",
        "api_key_hint": "填入 Groq API Key",
    },
    "custom": {
        "name": "自定义 OpenAI 兼容接口",
        "base_url": "https://api.openai.com/v1",
        "model": "gpt-4o-mini",
        "api_key_hint": "填入 API Key",
    },
}

DEFAULT_CONFIG: dict[str, Any] = {
    "engine_mode": "hybrid",  # "free" | "llm" | "hybrid"
    "free_provider": "auto",  # "auto" | "edge" | "google" | "mymemory"
    "llm_preset": "ollama",
    "llm_base_url": "http://127.0.0.1:11434/v1",
    "llm_api_key": "",
    "llm_model": "qwen2.5:7b",
    "llm_timeout": 25,
    "direction": "auto",  # "auto" | "en2zh" | "zh2en"
    "heuristic_protect": True,  # Protect CamelCase / ALLCAPS / dotted product names
    "always_on_top": True,
    "theme": "dark",  # "dark" | "light"
    "hotkey_translate": "Alt+Q",
    "hotkey_toggle": "Alt+Shift+Q",
    "restore_clipboard": True,
    "disabled_builtin_terms": [],
}


def get_resource_path(relative_path: str) -> Path:
    """Resolve bundled data/web paths both in dev mode and PyInstaller onefile/onedir mode."""
    base = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent))
    return base / relative_path


def get_user_data_dir() -> Path:
    """Return per-user writable data directory (%APPDATA%\\TermKeep on Windows)."""
    appdata = os.environ.get("APPDATA")
    if appdata:
        path = Path(appdata) / APP_NAME
    else:
        path = Path.home() / f".{APP_NAME.lower()}"
    path.mkdir(parents=True, exist_ok=True)
    return path


class ConfigManager:
    """Load and save JSON config safely."""

    def __init__(self, config_path: Path | None = None) -> None:
        self.path = config_path or (get_user_data_dir() / "config.json")
        self._data = deepcopy(DEFAULT_CONFIG)
        self.load()

    def load(self) -> dict[str, Any]:
        if self.path.exists():
            try:
                raw = json.loads(self.path.read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    merged = deepcopy(DEFAULT_CONFIG)
                    merged.update(raw)
                    self._data = merged
            except Exception:
                self._data = deepcopy(DEFAULT_CONFIG)
        return self.get_all()

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(
            json.dumps(self._data, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    def get(self, key: str, default: Any = None) -> Any:
        return self._data.get(key, default)

    def get_all(self) -> dict[str, Any]:
        return deepcopy(self._data)

    def update(self, patch: dict[str, Any]) -> dict[str, Any]:
        for k, v in patch.items():
            if k in DEFAULT_CONFIG:
                self._data[k] = v
        self.save()
        return self.get_all()
