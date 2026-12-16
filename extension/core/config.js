export const APP_NAME = "TermKeep";
export const APP_VERSION = "0.2.0";

export const LLM_PRESETS = {
  ollama: {
    name: "Ollama (本地免费)",
    base_url: "http://127.0.0.1:11434/v1",
    model: "qwen2.5:7b",
    api_key_hint: "本地免填 (可留空)",
  },
  lmstudio: {
    name: "LM Studio (本地免费)",
    base_url: "http://127.0.0.1:1234/v1",
    model: "local-model",
    api_key_hint: "本地免填 (可留空)",
  },
  gemini: {
    name: "Google Gemini (OpenAI 兼容)",
    base_url: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.5-flash",
    api_key_hint: "填入 Google AI Studio API Key",
  },
  deepseek: {
    name: "DeepSeek",
    base_url: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
    api_key_hint: "填入 DeepSeek API Key",
  },
  siliconflow: {
    name: "硅基流动 SiliconFlow (含免费模型)",
    base_url: "https://api.siliconflow.cn/v1",
    model: "Qwen/Qwen2.5-7B-Instruct",
    api_key_hint: "填入 SiliconFlow API Key",
  },
  groq: {
    name: "Groq (超高速免费层级)",
    base_url: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    api_key_hint: "填入 Groq API Key",
  },
  custom: {
    name: "自定义 OpenAI 兼容接口",
    base_url: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    api_key_hint: "填入 API Key",
  },
};

export const DEFAULT_CONFIG = {
  engine_mode: "hybrid", // "hybrid" | "free" | "llm"
  free_provider: "auto", // "auto" | "google" | "mymemory"
  display_style: "bilingual", // "bilingual" | "replace"
  direction: "auto", // "auto" | "en2zh" | "zh2en"
  heuristic_protect: true,
  selection_bubble: true,
  llm_preset: "ollama",
  llm_base_url: "http://127.0.0.1:11434/v1",
  llm_api_key: "",
  llm_model: "qwen2.5:7b",
  llm_timeout: 25,
  disabled_builtin_terms: [],
  auto_translate_hosts: [],
  excluded_hosts: [],
};
