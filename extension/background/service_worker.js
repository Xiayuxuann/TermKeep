import { APP_NAME, APP_VERSION, DEFAULT_CONFIG, LLM_PRESETS } from "../core/config.js";
import { findMatches, mergeActiveEntries } from "../core/glossary.js";
import { annotateSegments, detectDirection, protectText, restorePlainText } from "../core/protector.js";

let builtinGlossaryCache = null;
const translationCache = new Map();
const MAX_CACHE = 800;
const providerCooldown = new Map();

async function getBuiltinGlossary() {
  if (builtinGlossaryCache) return builtinGlossaryCache;
  const url = chrome.runtime.getURL("data/builtin_glossary.json");
  const resp = await fetch(url);
  const data = await resp.json();
  builtinGlossaryCache = Array.isArray(data)
    ? data.map((item) => ({ ...item, source: "builtin", enabled: true }))
    : [];
  return builtinGlossaryCache;
}

async function getStorageState() {
  const raw = await chrome.storage.local.get(["config", "customGlossary"]);
  const config = { ...DEFAULT_CONFIG, ...(raw.config || {}) };
  const customGlossary = Array.isArray(raw.customGlossary) ? raw.customGlossary : [];
  return { config, customGlossary };
}

function clearTranslationCache() {
  translationCache.clear();
}

function cacheSet(key, val) {
  if (translationCache.size >= MAX_CACHE) {
    const firstKey = translationCache.keys().next().value;
    translationCache.delete(firstKey);
  }
  translationCache.set(key, val);
}

function isLocalUrl(url) {
  const lower = String(url || "").toLowerCase();
  return lower.includes("127.0.0.1") || lower.includes("localhost") || lower.includes("0.0.0.0");
}

function canTryLlmInHybrid(config) {
  const baseUrl = String(config.llm_base_url || "").trim();
  const model = String(config.llm_model || "").trim();
  const apiKey = String(config.llm_api_key || "").trim();
  if (!baseUrl || !model) return false;
  if (isLocalUrl(baseUrl)) return true;
  return Boolean(apiKey);
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function translateGoogleFree(text, src, tgt) {
  const sl = src === "zh" ? "zh-CN" : "en";
  const tl = tgt === "zh" ? "zh-CN" : "en";
  const url = new URL("https://translate.googleapis.com/translate_a/single");
  url.searchParams.set("client", "gtx");
  url.searchParams.set("sl", sl);
  url.searchParams.set("tl", tl);
  url.searchParams.set("dt", "t");
  url.searchParams.set("q", text);

  const resp = await fetchWithTimeout(url.toString(), { method: "GET" }, 9000);
  if (!resp.ok) throw new Error(`Google HTTP ${resp.status}`);
  const data = await resp.json();
  return (data[0] || [])
    .filter((seg) => seg && seg[0])
    .map((seg) => seg[0])
    .join("");
}

async function translateMyMemoryFree(text, src, tgt) {
  const pair = `${src === "zh" ? "zh-CN" : "en"}|${tgt === "zh" ? "zh-CN" : "en"}`;
  const url = new URL("https://api.mymemory.translated.net/get");
  url.searchParams.set("q", text);
  url.searchParams.set("langpair", pair);

  const resp = await fetchWithTimeout(url.toString(), { method: "GET" }, 12000);
  if (!resp.ok) throw new Error(`MyMemory HTTP ${resp.status}`);
  const data = await resp.json();
  const out = data?.responseData?.translatedText || "";
  if (!out) throw new Error("MyMemory 返回空译文");
  return out;
}

function extractJsonObject(rawText) {
  let text = String(rawText || "").trim();
  const fence = text.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/);
  if (fence) {
    text = fence[1].trim();
  } else {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end > start) {
      text = text.slice(start, end + 1);
    }
  }
  return JSON.parse(text);
}

async function translateOpenAICompat({
  text,
  src,
  tgt,
  baseUrl,
  apiKey,
  model,
  knownTerms,
  timeoutMs,
}) {
  const cleanUrl = String(baseUrl || "").trim().replace(/\/+$/, "");
  const endpoint = cleanUrl.endsWith("/chat/completions")
    ? cleanUrl
    : `${cleanUrl}/chat/completions`;

  const targetLabel = tgt === "zh" ? "简体中文" : "natural idiomatic English";
  const sourceLabel = src === "en" ? "English" : "Chinese";
  const keepHint = knownTerms.length ? knownTerms.slice(0, 30).join(", ") : "无";

  const systemPrompt =
    "You are TermKeep, a precision EN<->ZH web translator specialized in preserving proper nouns.\n" +
    "Rules:\n" +
    `1. Translate the user's ${sourceLabel} text into fluent, natural ${targetLabel}.\n` +
    "2. NEVER translate proper nouns: software/product/brand names (e.g., Copilot, Cursor, Docker, React, Transformer, Rust, Edge, Azure, Obsidian), AI models, frameworks, protocols, technical acronyms, code identifiers, or organization/project names. Always keep their exact original spelling.\n" +
    "3. For every proper noun preserved in the translation, provide a concise explanation in both Chinese (explanation_zh) and English (explanation_en) plus a short category.\n" +
    '4. Respond ONLY with valid JSON: {"translation": "...", "terms": [{"term": "Copilot", "category": "AI 工具", "explanation_zh": "...", "explanation_en": "..."}]}';

  const userPrompt = `Known terms that MUST stay untranslated if present: ${keepHint}\n\nText to translate:\n${text}`;

  const headers = { "Content-Type": "application/json" };
  if (String(apiKey || "").trim()) {
    headers.Authorization = `Bearer ${String(apiKey).trim()}`;
  }

  const resp = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: String(model || "").trim(),
        temperature: 0.1,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    },
    timeoutMs
  );

  if (!resp.ok) {
    const errBody = await resp.text().catch(() => "");
    throw new Error(`LLM HTTP ${resp.status}${errBody ? `: ${errBody.slice(0, 140)}` : ""}`);
  }

  const data = await resp.json();
  let content = data?.choices?.[0]?.message?.content;
  if (Array.isArray(content)) {
    content = content.map((p) => p?.text || "").join("");
  }

  try {
    const parsed = extractJsonObject(content);
    const translation = String(parsed.translation || "").trim();
    const aiTerms = Array.isArray(parsed.terms)
      ? parsed.terms
          .filter((item) => item && String(item.term || "").trim())
          .map((item) => ({
            term: String(item.term).trim(),
            category: String(item.category || "AI 识别").trim(),
            explanation_zh: String(item.explanation_zh || "").trim(),
            explanation_en: String(item.explanation_en || "").trim(),
            source: "ai",
            enabled: true,
          }))
      : [];
    if (!translation) throw new Error("LLM JSON 缺少 translation 字段");
    return { translation, aiTerms };
  } catch {
    const fallback = String(content || "").trim();
    if (!fallback) throw new Error("LLM 返回空内容");
    return { translation: fallback, aiTerms: [] };
  }
}

async function translateWithFreeChain(payload, src, tgt, preferred) {
  const baseOrder =
    preferred === "auto"
      ? ["google", "mymemory"]
      : [preferred, ...["google", "mymemory"].filter((p) => p !== preferred)];

  const now = Date.now();
  const order =
    preferred === "auto"
      ? [
          ...baseOrder.filter((p) => (providerCooldown.get(p) || 0) <= now),
          ...baseOrder.filter((p) => (providerCooldown.get(p) || 0) > now),
        ]
      : baseOrder;

  const errors = [];
  for (const provider of order) {
    try {
      if (provider === "google") {
        const raw = await translateGoogleFree(payload.plainMasked, src, tgt);
        providerCooldown.delete("google");
        return {
          text: restorePlainText(raw, payload.placeholders),
          engineUsed: "Google 免费引擎",
        };
      }
      if (provider === "mymemory") {
        const raw = await translateMyMemoryFree(payload.plainMasked, src, tgt);
        providerCooldown.delete("mymemory");
        return {
          text: restorePlainText(raw, payload.placeholders),
          engineUsed: "MyMemory 免费引擎",
        };
      }
    } catch (err) {
      providerCooldown.set(provider, now + 5 * 60 * 1000);
      errors.push(`${provider}: ${err.message || err}`);
    }
  }
  throw new Error(`免费翻译引擎暂不可用（${errors.join(" | ")}）`);
}

async function handleTranslate(text, overrides = {}) {
  const cleaned = String(text || "").trim();
  if (!cleaned) {
    return { ok: true, translated_text: "", segments: [], terms: [], engine_used: "" };
  }

  const { config, customGlossary } = await getStorageState();
  const directionPref = overrides.direction || config.direction || "auto";
  const mode = overrides.engine_mode || config.engine_mode || "hybrid";
  const { src, tgt } = detectDirection(cleaned, directionPref);

  const extraTerms = Array.isArray(overrides.extraTerms)
    ? overrides.extraTerms
        .map((t) => String(t || "").trim())
        .filter((t) => t.length >= 2 && t.length <= 80)
    : [];

  const cacheKey = `${mode}|${src}|${tgt}|${config.heuristic_protect}|${extraTerms.join(",")}|${cleaned}`;
  if (!overrides.bypassCache && translationCache.has(cacheKey)) {
    return { ...translationCache.get(cacheKey), cached: true };
  }

  const started = performance.now();
  const builtin = await getBuiltinGlossary();
  const codeEntries = extraTerms.map((term) => ({
    term,
    category: "行内代码",
    explanation_zh: "网页段落中的行内代码、命令或快捷键片段，已自动保留原文防止机翻破坏。",
    explanation_en: "Inline code, command, or shortcut inside the paragraph preserved verbatim.",
    source: "code",
    enabled: true,
  }));
  const baseEntries = mergeActiveEntries(builtin, customGlossary, config.disabled_builtin_terms);
  const activeEntries = [...codeEntries, ...baseEntries].sort((a, b) => b.term.length - a.term.length);
  const matches = findMatches(cleaned, activeEntries, {
    heuristic: Boolean(config.heuristic_protect),
    disabledBuiltinTerms: config.disabled_builtin_terms,
  });

  const payload = protectText(cleaned, matches);
  const matchedEntries = matches.map((m) => m.entry);
  const knownTerms = Array.from(new Set(matches.map((m) => m.matchedText)));

  let translatedText = "";
  let engineUsed = "";
  let fallbackNote = "";
  let aiTerms = [];

  if (mode === "llm" || (mode === "hybrid" && canTryLlmInHybrid(config))) {
    const localFast = mode === "hybrid" && isLocalUrl(config.llm_base_url);
    const timeoutMs = localFast ? 3500 : Math.max(5000, Number(config.llm_timeout || 25) * 1000);
    try {
      const llmRes = await translateOpenAICompat({
        text: cleaned,
        src,
        tgt,
        baseUrl: config.llm_base_url,
        apiKey: config.llm_api_key,
        model: config.llm_model,
        knownTerms,
        timeoutMs,
      });
      translatedText = llmRes.translation;
      aiTerms = llmRes.aiTerms;
      engineUsed = `大模型 · ${config.llm_model}`;
    } catch (err) {
      if (mode === "llm") {
        return { ok: false, error: `大模型翻译失败：${err.message || err}` };
      }
      fallbackNote = "大模型暂不可达，已自动回退免费引擎";
    }
  }

  if (!translatedText) {
    try {
      const freeRes = await translateWithFreeChain(payload, src, tgt, config.free_provider || "auto");
      translatedText = freeRes.text;
      engineUsed = freeRes.engineUsed;
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  }

  // Merge custom/builtin definitions with AI-discovered terms
  const lookupMap = new Map();
  for (const b of builtin) lookupMap.set(b.term.toLowerCase(), b);
  for (const c of customGlossary) lookupMap.set(c.term.toLowerCase(), { ...c, source: "custom" });

  const enriched = [];
  for (const ai of aiTerms) {
    const existing = lookupMap.get(ai.term.toLowerCase());
    if (existing && existing.source === "custom") {
      enriched.push(existing);
    } else {
      enriched.push({
        ...ai,
        explanation_zh: ai.explanation_zh || existing?.explanation_zh || "",
        explanation_en: ai.explanation_en || existing?.explanation_en || "",
      });
    }
  }
  enriched.push(...matchedEntries);

  const { segments, terms } = annotateSegments(translatedText, enriched);
  const result = {
    ok: true,
    source_text: cleaned,
    translated_text: translatedText,
    source_lang: src,
    target_lang: tgt,
    engine_used: engineUsed,
    fallback_note: fallbackNote,
    segments,
    terms,
    latency_ms: Math.round(performance.now() - started),
  };

  cacheSet(cacheKey, result);
  return result;
}

async function listCombinedGlossary() {
  const { config, customGlossary } = await getStorageState();
  const builtin = await getBuiltinGlossary();
  const disabled = new Set((config.disabled_builtin_terms || []).map((t) => String(t).toLowerCase()));
  const customKeys = new Set(customGlossary.map((c) => c.term.toLowerCase()));

  const result = customGlossary.map((c) => ({
    ...c,
    source: "custom",
    enabled: c.enabled !== false,
  }));

  for (const b of builtin) {
    const key = b.term.toLowerCase();
    if (customKeys.has(key)) continue;
    result.push({
      ...b,
      source: "builtin",
      enabled: !disabled.has(key),
    });
  }
  return result;
}

async function upsertCustomTerm({ term, explanation_zh = "", explanation_en = "", category = "自定义", enabled = true }) {
  const cleanTerm = String(term || "").trim();
  if (!cleanTerm) throw new Error("词条名称不能为空");

  const { customGlossary } = await getStorageState();
  const key = cleanTerm.toLowerCase();
  const nextEntry = {
    term: cleanTerm,
    category: String(category || "自定义").trim(),
    explanation_zh: String(explanation_zh || "").trim(),
    explanation_en: String(explanation_en || "").trim(),
    enabled: Boolean(enabled),
  };

  const idx = customGlossary.findIndex((item) => item.term.toLowerCase() === key);
  if (idx >= 0) {
    customGlossary[idx] = nextEntry;
  } else {
    customGlossary.unshift(nextEntry);
  }
  await chrome.storage.local.set({ customGlossary });
  clearTranslationCache();
  return { ...nextEntry, source: "custom" };
}

async function deleteCustomTerm(term) {
  const key = String(term || "").trim().toLowerCase();
  const { customGlossary } = await getStorageState();
  const filtered = customGlossary.filter((item) => item.term.toLowerCase() !== key);
  await chrome.storage.local.set({ customGlossary: filtered });
  clearTranslationCache();
  return filtered.length !== customGlossary.length;
}

async function toggleTerm(term, enabled) {
  const key = String(term || "").trim().toLowerCase();
  const { config, customGlossary } = await getStorageState();
  const customIdx = customGlossary.findIndex((item) => item.term.toLowerCase() === key);
  if (customIdx >= 0) {
    customGlossary[customIdx].enabled = Boolean(enabled);
    await chrome.storage.local.set({ customGlossary });
    clearTranslationCache();
    return { ...customGlossary[customIdx], source: "custom" };
  }

  const disabled = new Set((config.disabled_builtin_terms || []).map((t) => String(t).toLowerCase()));
  if (enabled) {
    disabled.delete(key);
  } else {
    disabled.add(key);
  }
  config.disabled_builtin_terms = Array.from(disabled).sort();
  await chrome.storage.local.set({ config });
  clearTranslationCache();
  return { term, enabled: Boolean(enabled) };
}

// Context menus & keyboard commands
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "termkeep-toggle-page",
      title: "TermKeep：翻译 / 还原当前网页",
      contexts: ["page", "frame"],
    });
    chrome.contextMenus.create({
      id: "termkeep-translate-selection",
      title: "TermKeep：翻译选中文字",
      contexts: ["selection"],
    });
  });
});

async function sendToActiveTab(message) {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab || !tab.id) return null;
  try {
    return await chrome.tabs.sendMessage(tab.id, message);
  } catch {
    return null;
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;
  if (info.menuItemId === "termkeep-toggle-page") {
    chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_PAGE_TRANSLATE" }).catch(() => {});
  } else if (info.menuItemId === "termkeep-translate-selection" && info.selectionText) {
    chrome.tabs
      .sendMessage(tab.id, { type: "TRANSLATE_SELECTION_TEXT", text: info.selectionText })
      .catch(() => {});
  }
});

chrome.commands.onCommand.addListener((command) => {
  if (command === "toggle-page-translate") {
    sendToActiveTab({ type: "TOGGLE_PAGE_TRANSLATE" });
  } else if (command === "toggle-display-style") {
    sendToActiveTab({ type: "TOGGLE_DISPLAY_STYLE" });
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      switch (msg?.type) {
        case "GET_BOOTSTRAP": {
          const { config } = await getStorageState();
          const glossary = await listCombinedGlossary();
          sendResponse({
            ok: true,
            app_name: APP_NAME,
            version: APP_VERSION,
            config,
            presets: LLM_PRESETS,
            glossary_count: glossary.length,
          });
          break;
        }
        case "TRANSLATE_TEXT": {
          const res = await handleTranslate(msg.text, msg.overrides || {});
          sendResponse(res);
          break;
        }
        case "SAVE_CONFIG": {
          const { config } = await getStorageState();
          const next = { ...config, ...(msg.patch || {}) };
          await chrome.storage.local.set({ config: next });
          clearTranslationCache();
          sendResponse({ ok: true, config: next });
          break;
        }
        case "SET_HOST_RULE": {
          const host = String(msg.host || "").trim().toLowerCase();
          const rule = msg.rule || "none"; // "auto" | "exclude" | "none"
          const { config } = await getStorageState();
          const autoSet = new Set((config.auto_translate_hosts || []).map((h) => String(h).toLowerCase()));
          const exclSet = new Set((config.excluded_hosts || []).map((h) => String(h).toLowerCase()));
          if (host) {
            autoSet.delete(host);
            exclSet.delete(host);
            if (rule === "auto") autoSet.add(host);
            if (rule === "exclude") exclSet.add(host);
          }
          const next = {
            ...config,
            auto_translate_hosts: Array.from(autoSet).sort(),
            excluded_hosts: Array.from(exclSet).sort(),
          };
          await chrome.storage.local.set({ config: next });
          sendResponse({ ok: true, config: next });
          break;
        }
        case "GET_GLOSSARY": {
          const list = await listCombinedGlossary();
          sendResponse({ ok: true, list });
          break;
        }
        case "UPSERT_TERM": {
          const entry = await upsertCustomTerm(msg.payload || {});
          sendResponse({ ok: true, entry });
          break;
        }
        case "DELETE_TERM": {
          const ok = await deleteCustomTerm(msg.term);
          sendResponse({ ok });
          break;
        }
        case "TOGGLE_TERM": {
          const entry = await toggleTerm(msg.term, msg.enabled);
          sendResponse({ ok: true, entry });
          break;
        }
        case "EXPORT_CUSTOM_GLOSSARY": {
          const { customGlossary } = await getStorageState();
          sendResponse({ ok: true, json: JSON.stringify(customGlossary, null, 2) });
          break;
        }
        case "IMPORT_CUSTOM_GLOSSARY": {
          const parsed = JSON.parse(msg.raw_json || "[]");
          if (!Array.isArray(parsed)) throw new Error("导入的 JSON 必须是词条数组");
          let count = 0;
          for (const item of parsed) {
            if (!item || !String(item.term || "").trim()) continue;
            await upsertCustomTerm(item);
            count += 1;
          }
          sendResponse({ ok: true, count });
          break;
        }
        case "TEST_LLM": {
          const started = performance.now();
          const res = await translateOpenAICompat({
            text: "GitHub Copilot helps developers write code faster.",
            src: "en",
            tgt: "zh",
            baseUrl: msg.base_url,
            apiKey: msg.api_key,
            model: msg.model,
            knownTerms: ["GitHub Copilot"],
            timeoutMs: 15000,
          });
          sendResponse({
            ok: true,
            latency_ms: Math.round(performance.now() - started),
            sample: res.translation,
            terms_detected: res.aiTerms.map((t) => t.term),
          });
          break;
        }
        default:
          sendResponse({ ok: false, error: `Unknown message type: ${msg?.type}` });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || String(err) });
    }
  })();
  return true; // keep async message channel open
});
