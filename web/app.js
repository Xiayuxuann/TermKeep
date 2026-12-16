/* TermKeep Desktop UI Controller */

const state = {
  config: {},
  presets: {},
  glossary: [],
  glossaryFilter: "all",
  lastResult: null,
  activePopoverTerm: null,
  popoverCloseTimer: null,
  translating: false,
  ioMode: "export",
  history: [],
};

const HISTORY_STORAGE_KEY = "termkeep_desktop_history_v1";
const MAX_HISTORY = 20;

const SOURCE_LABELS = {
  custom: "自定义词库",
  ai: "AI 上下文释义",
  builtin: "内置词库",
  heuristic: "智能识别",
};

const SAMPLE_TEXTS = [
  "GitHub Copilot and Cursor use Transformer models with RAG and MCP to help developers build Rust, TypeScript, and Docker projects much faster.",
  "我想用本地的 Ollama 部署 DeepSeek-R1 模型，配合 Cursor 和 FastAPI 开发一个基于 RAG 的知识库工具。",
  "With WebView2 and Edge, you can ship lightweight Windows desktop tools without bundling Chromium like Electron.",
];
let sampleIdx = 0;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function getApi() {
  return window.pywebview && window.pywebview.api ? window.pywebview.api : null;
}

function showToast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.add("hidden"), 2200);
}

function applyTheme(theme) {
  const mode = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", mode);
}

function switchTab(tabName) {
  $$(".nav-tab").forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  $$(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `tab-${tabName}`);
  });
  hidePopover();
  if (tabName === "glossary") {
    loadGlossary();
  }
}

function updateCharCount() {
  const len = $("#source-input").value.length;
  $("#char-count").textContent = `${len} 字`;
}

async function runTranslate() {
  const api = getApi();
  if (!api || state.translating) return;

  const text = $("#source-input").value.trim();
  if (!text) {
    renderEmptyResult();
    return;
  }

  state.translating = true;
  $("#btn-translate").disabled = true;
  hidePopover();

  const body = $("#result-body");
  body.classList.remove("empty");
  body.innerHTML = `<div class="loading-state"><div class="spinner"></div><span>正在保留专有名词并翻译中...</span></div>`;
  $("#terms-strip").classList.add("hidden");
  $("#fallback-note").classList.add("hidden");

  try {
    const direction = $("#select-direction").value;
    const mode = $("#select-mode").value;
    const res = await api.translate(text, direction, mode);

    if (!res || !res.ok) {
      throw new Error((res && res.error) || "翻译请求失败");
    }

    state.lastResult = res;
    renderResult(res);
    pushHistory(res);
  } catch (err) {
    body.innerHTML = `<div class="error-box">翻译出错：${escapeHtml(err.message || String(err))}</div>`;
    $("#engine-badge").textContent = "翻译失败";
    $("#lang-badge").classList.add("hidden");
    $("#latency-badge").classList.add("hidden");
  } finally {
    state.translating = false;
    $("#btn-translate").disabled = false;
  }
}

function renderEmptyResult() {
  state.lastResult = null;
  const body = $("#result-body");
  body.classList.add("empty");
  body.innerHTML = `
    <div class="empty-state">
      <div class="empty-title">专有名词保留原文，悬停即看释义</div>
      <div class="empty-desc">例如 <span class="demo-pill">Copilot</span> 不再被翻成“副驾驶”，<span class="demo-pill">Transformer</span> 不再变成“变压器”。</div>
    </div>`;
  $("#lang-badge").classList.add("hidden");
  $("#latency-badge").classList.add("hidden");
  $("#engine-badge").textContent = "准备就绪";
  $("#terms-strip").classList.add("hidden");
  $("#fallback-note").classList.add("hidden");
}

function renderResult(res) {
  const body = $("#result-body");
  body.classList.remove("empty");
  body.innerHTML = "";

  const srcLabel = res.source_lang === "zh" ? "中文" : "EN";
  const tgtLabel = res.target_lang === "zh" ? "中文" : "EN";
  $("#lang-badge").textContent = `${srcLabel} → ${tgtLabel}`;
  $("#lang-badge").classList.remove("hidden");
  $("#engine-badge").textContent = res.engine_used || "已完成";
  $("#latency-badge").textContent = `${res.latency_ms}ms`;
  $("#latency-badge").classList.remove("hidden");

  const noteEl = $("#fallback-note");
  if (res.fallback_note) {
    noteEl.textContent = res.fallback_note;
    noteEl.classList.remove("hidden");
  } else {
    noteEl.classList.add("hidden");
  }

  const frag = document.createDocumentFragment();
  (res.segments || []).forEach((seg) => {
    if (seg.type === "term" && seg.meta) {
      const span = document.createElement("span");
      span.className = `term-token source-${seg.meta.source || "builtin"}`;
      span.textContent = seg.text;
      span.tabIndex = 0;
      attachTermTrigger(span, seg.meta);
      frag.appendChild(span);
    } else {
      frag.appendChild(document.createTextNode(seg.text || ""));
    }
  });
  body.appendChild(frag);

  const terms = res.terms || [];
  const strip = $("#terms-strip");
  const chips = $("#terms-chips");
  chips.innerHTML = "";

  if (terms.length > 0) {
    terms.forEach((meta) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `term-chip-btn source-${meta.source || "builtin"}`;
      btn.textContent = meta.term;
      attachTermTrigger(btn, meta);
      chips.appendChild(btn);
    });
    strip.classList.remove("hidden");
  } else {
    strip.classList.add("hidden");
  }
}

function attachTermTrigger(el, meta) {
  el.addEventListener("mouseenter", () => {
    clearTimeout(state.popoverCloseTimer);
    showPopover(el, meta);
  });
  el.addEventListener("mouseleave", () => {
    scheduleHidePopover();
  });
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    clearTimeout(state.popoverCloseTimer);
    showPopover(el, meta);
  });
}

function showPopover(anchorEl, meta) {
  state.activePopoverTerm = meta;
  const pop = $("#term-popover");

  $("#pop-term").textContent = meta.term;
  $("#pop-category").textContent = meta.category || "专有名词";
  $("#pop-source").textContent = SOURCE_LABELS[meta.source] || "词库";
  $("#pop-zh").textContent = meta.explanation_zh || "暂无中文释义，你可以点击下方按钮补充自定义说明。";

  const enEl = $("#pop-en");
  if (meta.explanation_en) {
    enEl.textContent = meta.explanation_en;
    enEl.classList.remove("hidden");
  } else {
    enEl.classList.add("hidden");
  }

  $("#pop-btn-save").textContent = meta.source === "custom" ? "编辑自定义释义" : "收藏到自定义词库";

  pop.classList.remove("hidden");

  // Position smartly inside viewport
  const rect = anchorEl.getBoundingClientRect();
  const popRect = pop.getBoundingClientRect();
  const pad = 12;

  let left = rect.left;
  if (left + popRect.width > window.innerWidth - pad) {
    left = window.innerWidth - popRect.width - pad;
  }
  left = Math.max(pad, left);

  let top = rect.bottom + 8;
  if (top + popRect.height > window.innerHeight - pad) {
    top = rect.top - popRect.height - 8;
  }
  top = Math.max(pad, top);

  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

function scheduleHidePopover() {
  clearTimeout(state.popoverCloseTimer);
  state.popoverCloseTimer = setTimeout(() => hidePopover(), 210);
}

function hidePopover() {
  clearTimeout(state.popoverCloseTimer);
  $("#term-popover").classList.add("hidden");
}

/* Glossary Management */
async function loadGlossary() {
  const api = getApi();
  if (!api) return;
  const list = await api.get_glossary();
  state.glossary = Array.isArray(list) ? list : [];
  $("#glossary-badge").textContent = String(state.glossary.length);
  renderGlossaryList();
}

function renderGlossaryList() {
  const query = ($("#glossary-search").value || "").trim().toLowerCase();
  const filter = state.glossaryFilter;
  const container = $("#glossary-list");
  container.innerHTML = "";

  const filtered = state.glossary.filter((item) => {
    if (filter !== "all" && item.source !== filter) return false;
    if (!query) return true;
    return (
      (item.term || "").toLowerCase().includes(query) ||
      (item.category || "").toLowerCase().includes(query) ||
      (item.explanation_zh || "").toLowerCase().includes(query) ||
      (item.explanation_en || "").toLowerCase().includes(query)
    );
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state" style="margin: 32px auto;"><div class="empty-title">没有匹配的词条</div><div class="empty-desc">点击右上角“+ 新增词条”即可添加任意专有名词保护规则。</div></div>`;
    return;
  }

  const frag = document.createDocumentFragment();
  filtered.forEach((item) => {
    const card = document.createElement("div");
    card.className = `glossary-item ${item.enabled ? "" : "disabled"}`;

    const isCustom = item.source === "custom";
    card.innerHTML = `
      <div class="glossary-item-main">
        <div class="glossary-item-head">
          <span class="glossary-term">${escapeHtml(item.term)}</span>
          <span class="glossary-badge">${escapeHtml(item.category || "专有名词")}</span>
          <span class="glossary-badge ${isCustom ? "custom" : ""}">${isCustom ? "自定义" : "内置"}</span>
        </div>
        <div class="glossary-desc">${escapeHtml(item.explanation_zh || item.explanation_en || "保留原文，暂无释义")}</div>
      </div>
      <div class="glossary-item-actions">
        <label title="开启/关闭对此专有名词的保护" style="display:flex;align-items:center;gap:5px;font-size:11.5px;color:var(--text-muted);cursor:pointer;">
          <input type="checkbox" class="term-toggle" ${item.enabled ? "checked" : ""} />
          <span>${item.enabled ? "保护中" : "已停用"}</span>
        </label>
        <div class="glossary-btn-row">
          <button class="text-btn btn-edit-term">编辑</button>
          ${isCustom ? `<button class="text-btn btn-del-term" style="color:var(--danger)">删除</button>` : ""}
        </div>
      </div>
    `;

    card.querySelector(".term-toggle").addEventListener("change", async (e) => {
      const api = getApi();
      if (!api) return;
      await api.toggle_term(item.term, e.target.checked);
      await loadGlossary();
      showToast(e.target.checked ? `已启用保护：${item.term}` : `已停用保护：${item.term}`);
    });

    card.querySelector(".btn-edit-term").addEventListener("click", () => {
      openTermModal(item);
    });

    const delBtn = card.querySelector(".btn-del-term");
    if (delBtn) {
      delBtn.addEventListener("click", async () => {
        const api = getApi();
        if (!api) return;
        await api.delete_term(item.term);
        await loadGlossary();
        showToast(`已删除自定义词条：${item.term}`);
      });
    }

    frag.appendChild(card);
  });

  container.appendChild(frag);
}

function openTermModal(prefill = null) {
  hidePopover();
  $("#modal-title").textContent = prefill ? `编辑词条：${prefill.term}` : "新增专有名词";
  $("#m-term").value = prefill ? prefill.term || "" : "";
  $("#m-category").value = prefill ? prefill.category || "自定义" : "自定义";
  $("#m-zh").value = prefill ? prefill.explanation_zh || "" : "";
  $("#m-en").value = prefill ? prefill.explanation_en || "" : "";
  $("#term-modal").classList.remove("hidden");
  setTimeout(() => $("#m-term").focus(), 20);
}

function closeTermModal() {
  $("#term-modal").classList.add("hidden");
}

async function saveTermFromModal() {
  const api = getApi();
  if (!api) return;
  const term = $("#m-term").value.trim();
  if (!term) {
    showToast("请填写专有名词原文");
    $("#m-term").focus();
    return;
  }
  const res = await api.upsert_term(
    term,
    $("#m-zh").value.trim(),
    $("#m-en").value.trim(),
    $("#m-category").value.trim() || "自定义",
    true
  );
  if (res && res.ok) {
    closeTermModal();
    await loadGlossary();
    showToast(`已保存到自定义词库：${term}`);
    // Refresh current translation if we have text so the new explanation shows up immediately
    if ($("#source-input").value.trim() && state.lastResult) {
      runTranslate();
    }
  } else {
    showToast((res && res.error) || "保存失败");
  }
}

/* Settings */
function renderPresets() {
  const wrap = $("#preset-chips");
  wrap.innerHTML = "";
  const activeKey = state.config.llm_preset || "ollama";
  Object.entries(state.presets || {}).forEach(([key, preset]) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `preset-chip ${key === activeKey ? "active" : ""}`;
    btn.textContent = preset.name;
    btn.addEventListener("click", () => {
      state.config.llm_preset = key;
      $("#cfg-llm-url").value = preset.base_url || "";
      $("#cfg-llm-model").value = preset.model || "";
      $("#cfg-llm-key").placeholder = preset.api_key_hint || "填入 API Key";
      renderPresets();
    });
    wrap.appendChild(btn);
  });
}

function populateSettingsUI(cfg) {
  $("#select-direction").value = cfg.direction || "auto";
  $("#select-mode").value = cfg.engine_mode || "hybrid";
  $("#hk-label").textContent = cfg.hotkey_translate || "Alt+Q";
  $("#btn-pin").classList.toggle("active", Boolean(cfg.always_on_top));
  applyTheme(cfg.theme || "dark");

  $("#cfg-engine-mode").value = cfg.engine_mode || "hybrid";
  $("#cfg-free-provider").value = cfg.free_provider || "auto";
  $("#cfg-llm-url").value = cfg.llm_base_url || "";
  $("#cfg-llm-model").value = cfg.llm_model || "";
  $("#cfg-llm-key").value = cfg.llm_api_key || "";
  $("#cfg-heuristic").checked = Boolean(cfg.heuristic_protect);
  $("#cfg-restore-clip").checked = Boolean(cfg.restore_clipboard);
  $("#cfg-hk-translate").value = cfg.hotkey_translate || "Alt+Q";
  $("#cfg-hk-toggle").value = cfg.hotkey_toggle || "Alt+Shift+Q";

  const preset = (state.presets || {})[cfg.llm_preset || "ollama"];
  if (preset && preset.api_key_hint) {
    $("#cfg-llm-key").placeholder = preset.api_key_hint;
  }
  renderPresets();
}

function showHotkeyErrors(errors) {
  const banner = $("#hotkey-alert");
  const msgs = Object.values(errors || {}).filter(Boolean);
  if (msgs.length > 0) {
    banner.textContent = `⚠ ${msgs.join("；")}`;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
}

async function saveSettings() {
  const api = getApi();
  if (!api) return;
  const patch = {
    engine_mode: $("#cfg-engine-mode").value,
    free_provider: $("#cfg-free-provider").value,
    llm_preset: state.config.llm_preset || "ollama",
    llm_base_url: $("#cfg-llm-url").value.trim(),
    llm_model: $("#cfg-llm-model").value.trim(),
    llm_api_key: $("#cfg-llm-key").value.trim(),
    heuristic_protect: $("#cfg-heuristic").checked,
    restore_clipboard: $("#cfg-restore-clip").checked,
    hotkey_translate: $("#cfg-hk-translate").value.trim() || "Alt+Q",
    hotkey_toggle: $("#cfg-hk-toggle").value.trim() || "Alt+Shift+Q",
  };
  const res = await api.save_config(patch);
  if (res && res.ok) {
    state.config = res.config;
    populateSettingsUI(res.config);
    showHotkeyErrors(res.hotkey_errors);
    showToast("设置已保存");
  }
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function loadHistory() {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) || "[]");
    state.history = Array.isArray(raw) ? raw.slice(0, MAX_HISTORY) : [];
  } catch {
    state.history = [];
  }
  renderHistory();
}

function pushHistory(res) {
  if (!res || !res.source_text || !res.translated_text) return;
  const src = res.source_text.trim();
  state.history = [
    res,
    ...state.history.filter((item) => item && item.source_text !== src),
  ].slice(0, MAX_HISTORY);
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(state.history));
  } catch {
    // Ignore storage quota errors
  }
  renderHistory();
}

function renderHistory() {
  const countEl = $("#history-count");
  if (countEl) {
    countEl.textContent = state.history.length ? `(${state.history.length})` : "";
  }
  const list = $("#history-list");
  if (!list) return;
  list.innerHTML = "";
  if (!state.history.length) {
    list.innerHTML = `<div class="muted-text" style="padding:12px;">暂无翻译历史</div>`;
    return;
  }
  const frag = document.createDocumentFragment();
  state.history.forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "history-item";
    btn.innerHTML = `
      <span class="history-src">${escapeHtml(item.source_text)}</span>
      <span class="history-tgt">${escapeHtml(item.translated_text)}</span>
    `;
    btn.addEventListener("click", () => {
      $("#source-input").value = item.source_text || "";
      updateCharCount();
      state.lastResult = item;
      renderResult(item);
      $("#history-panel").classList.add("hidden");
    });
    frag.appendChild(btn);
  });
  list.appendChild(frag);
}

/* Global callbacks triggered by Python (hotkey selection capture) */
window.__termkeepReceiveText = function (text) {
  switchTab("translate");
  const input = $("#source-input");
  input.value = text || "";
  updateCharCount();
  runTranslate();
};

window.__termkeepFocusInput = function () {
  switchTab("translate");
  const input = $("#source-input");
  input.focus();
  input.select();
};

function bindEvents() {
  $$(".nav-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  $("#source-input").addEventListener("input", updateCharCount);
  $("#source-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      runTranslate();
    }
  });

  $("#btn-translate").addEventListener("click", runTranslate);
  $("#btn-retranslate").addEventListener("click", runTranslate);

  $("#btn-sample").addEventListener("click", () => {
    const sample = SAMPLE_TEXTS[sampleIdx % SAMPLE_TEXTS.length];
    sampleIdx += 1;
    $("#source-input").value = sample;
    updateCharCount();
    runTranslate();
  });

  $("#btn-clear").addEventListener("click", () => {
    $("#source-input").value = "";
    updateCharCount();
    renderEmptyResult();
    $("#source-input").focus();
  });

  $("#btn-history").addEventListener("click", () => {
    $("#history-panel").classList.toggle("hidden");
    renderHistory();
  });

  $("#btn-clear-history").addEventListener("click", () => {
    state.history = [];
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore
    }
    renderHistory();
    showToast("翻译历史已清空");
  });

  $("#btn-copy").addEventListener("click", async () => {
    const api = getApi();
    if (!api || !state.lastResult || !state.lastResult.translated_text) {
      showToast("暂无可复制的译文");
      return;
    }
    await api.copy_text(state.lastResult.translated_text);
    showToast("译文已复制到剪贴板");
  });

  $("#select-direction").addEventListener("change", async (e) => {
    const api = getApi();
    if (api) await api.save_config({ direction: e.target.value });
    if ($("#source-input").value.trim()) runTranslate();
  });

  $("#select-mode").addEventListener("change", async (e) => {
    const api = getApi();
    if (api) {
      const res = await api.save_config({ engine_mode: e.target.value });
      if (res && res.config) {
        state.config = res.config;
        $("#cfg-engine-mode").value = res.config.engine_mode;
      }
    }
    if ($("#source-input").value.trim()) runTranslate();
  });

  $("#btn-pin").addEventListener("click", async () => {
    const api = getApi();
    if (!api) return;
    const res = await api.toggle_topmost();
    if (res && res.ok) {
      $("#btn-pin").classList.toggle("active", Boolean(res.always_on_top));
      showToast(res.always_on_top ? "窗口已置顶" : "已取消置顶");
    }
  });

  $("#btn-theme").addEventListener("click", async () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    const api = getApi();
    if (api) await api.save_config({ theme: next });
  });

  $("#btn-hide").addEventListener("click", async () => {
    const api = getApi();
    if (api) await api.hide_window();
  });

  // Popover hover persistence & actions
  const pop = $("#term-popover");
  pop.addEventListener("mouseenter", () => clearTimeout(state.popoverCloseTimer));
  pop.addEventListener("mouseleave", () => scheduleHidePopover());

  $("#pop-btn-save").addEventListener("click", () => {
    if (state.activePopoverTerm) {
      openTermModal(state.activePopoverTerm);
    }
  });

  $("#pop-btn-disable").addEventListener("click", async () => {
    const api = getApi();
    const meta = state.activePopoverTerm;
    if (!api || !meta) return;
    await api.toggle_term(meta.term, false);
    hidePopover();
    await loadGlossary();
    showToast(`已取消保护「${meta.term}」，正在重新翻译`);
    runTranslate();
  });

  document.addEventListener("click", (e) => {
    if (!pop.contains(e.target) && !e.target.closest(".term-token") && !e.target.closest(".term-chip-btn")) {
      hidePopover();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!$("#term-modal").classList.contains("hidden")) {
        closeTermModal();
      } else if (!$("#io-modal").classList.contains("hidden")) {
        $("#io-modal").classList.add("hidden");
      } else if (!pop.classList.contains("hidden")) {
        hidePopover();
      } else {
        const api = getApi();
        if (api) api.hide_window();
      }
    }
  });

  // Glossary controls
  $("#glossary-search").addEventListener("input", renderGlossaryList);
  $$(".filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      $$(".filter-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      state.glossaryFilter = pill.dataset.filter;
      renderGlossaryList();
    });
  });

  $("#btn-add-term").addEventListener("click", () => openTermModal(null));
  $("#modal-close").addEventListener("click", closeTermModal);
  $("#modal-cancel").addEventListener("click", closeTermModal);
  $("#modal-save").addEventListener("click", saveTermFromModal);

  // Import / Export JSON
  $("#btn-export-glossary").addEventListener("click", async () => {
    const api = getApi();
    if (!api) return;
    const res = await api.export_custom_glossary();
    state.ioMode = "export";
    $("#io-modal-title").textContent = "导出自定义词库 (JSON)";
    $("#io-modal-hint").textContent = "可复制保存或分享给他人，下次可直接导入。";
    $("#io-textarea").value = (res && res.json) || "[]";
    $("#io-modal-confirm").textContent = "复制 JSON";
    $("#io-modal").classList.remove("hidden");
  });

  $("#btn-import-glossary").addEventListener("click", () => {
    state.ioMode = "import";
    $("#io-modal-title").textContent = "导入自定义词库 (JSON)";
    $("#io-modal-hint").textContent = '粘贴词条数组 JSON，例如：[{"term":"Cursor","category":"开发工具","explanation_zh":"AI 代码编辑器"}]';
    $("#io-textarea").value = "";
    $("#io-modal-confirm").textContent = "开始导入";
    $("#io-modal").classList.remove("hidden");
  });

  $("#io-modal-close").addEventListener("click", () => $("#io-modal").classList.add("hidden"));
  $("#io-modal-cancel").addEventListener("click", () => $("#io-modal").classList.add("hidden"));
  $("#io-modal-confirm").addEventListener("click", async () => {
    const api = getApi();
    if (!api) return;
    if (state.ioMode === "export") {
      await api.copy_text($("#io-textarea").value);
      showToast("已复制自定义词库 JSON");
      $("#io-modal").classList.add("hidden");
    } else {
      const res = await api.import_custom_glossary($("#io-textarea").value);
      if (res && res.ok) {
        await loadGlossary();
        showToast(`成功导入 ${res.count} 条自定义专有名词`);
        $("#io-modal").classList.add("hidden");
      } else {
        showToast(`导入失败：${(res && res.error) || "JSON 格式错误"}`);
      }
    }
  });

  // Settings controls
  $("#btn-toggle-key").addEventListener("click", () => {
    const input = $("#cfg-llm-key");
    const isPwd = input.type === "password";
    input.type = isPwd ? "text" : "password";
    $("#btn-toggle-key").textContent = isPwd ? "隐藏" : "显示";
  });

  $("#btn-test-llm").addEventListener("click", async () => {
    const api = getApi();
    if (!api) return;
    const status = $("#test-llm-status");
    status.textContent = "正在测试连接...";
    status.style.color = "var(--text-secondary)";
    const res = await api.test_llm_connection(
      $("#cfg-llm-url").value.trim(),
      $("#cfg-llm-key").value.trim(),
      $("#cfg-llm-model").value.trim()
    );
    if (res && res.ok) {
      status.textContent = `✓ 连接成功 (${res.latency_ms}ms) · 示例：${res.sample}`;
      status.style.color = "var(--term-heuristic-text)";
    } else {
      status.textContent = `✗ ${(res && res.error) || "连接失败"}`;
      status.style.color = "var(--danger)";
    }
  });

  $("#btn-save-settings").addEventListener("click", saveSettings);
  $("#btn-quit-app").addEventListener("click", async () => {
    const api = getApi();
    if (api) await api.quit_app();
  });
}

async function initApp() {
  bindEvents();
  loadHistory();
  const api = getApi();
  if (!api) return;

  const boot = await api.get_bootstrap();
  state.config = boot.config || {};
  state.presets = boot.presets || {};
  $("#glossary-badge").textContent = String(boot.glossary_count || 0);
  populateSettingsUI(state.config);
  showHotkeyErrors(boot.hotkey_errors);
}

window.addEventListener("pywebviewready", initApp);
if (window.pywebview && window.pywebview.api) {
  initApp();
}
