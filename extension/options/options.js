const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const state = {
  config: {},
  presets: {},
  glossary: [],
  filter: "all",
  ioMode: "export",
};

function sendBg(msg) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, (resp) => resolve(resp || { ok: false }));
  });
}

function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add("hidden"), 2400);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function switchSection(name) {
  $$(".nav-pill").forEach((b) => b.classList.toggle("active", b.dataset.section === name));
  $$(".section").forEach((s) => s.classList.toggle("active", s.id === `sec-${name}`));
}

async function loadGlossary() {
  const res = await sendBg({ type: "GET_GLOSSARY" });
  state.glossary = res && res.ok ? res.list : [];
  $("#count-badge").textContent = String(state.glossary.length);
  renderGlossary();
}

function renderGlossary() {
  const q = ($("#search-input").value || "").trim().toLowerCase();
  const grid = $("#glossary-grid");
  grid.innerHTML = "";

  const list = state.glossary.filter((item) => {
    if (state.filter !== "all" && item.source !== state.filter) return false;
    if (!q) return true;
    return (
      (item.term || "").toLowerCase().includes(q) ||
      (item.category || "").toLowerCase().includes(q) ||
      (item.explanation_zh || "").toLowerCase().includes(q) ||
      (item.explanation_en || "").toLowerCase().includes(q)
    );
  });

  if (!list.length) {
    grid.innerHTML = `<p class="hint">没有匹配的词条，点击右上角「+ 新增专有名词」即可添加。</p>`;
    return;
  }

  const frag = document.createDocumentFragment();
  for (const item of list) {
    const isCustom = item.source === "custom";
    const card = document.createElement("div");
    card.className = `term-card ${item.enabled ? "" : "disabled"}`;
    card.innerHTML = `
      <div>
        <div class="term-top">
          <span class="term-name">${escapeHtml(item.term)}</span>
          <div class="badges">
            <span class="badge">${escapeHtml(item.category || "专有名词")}</span>
            <span class="badge ${isCustom ? "custom" : ""}">${isCustom ? "自定义" : "内置"}</span>
          </div>
        </div>
        <p class="term-desc" style="margin-top:6px;">${escapeHtml(item.explanation_zh || item.explanation_en || "保留原文，暂无释义")}</p>
      </div>
      <div class="term-foot">
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#8b96aa;cursor:pointer;">
          <input type="checkbox" class="chk-enable" ${item.enabled ? "checked" : ""} />
          <span>${item.enabled ? "保护中" : "已停用"}</span>
        </label>
        <div>
          <button class="mini-btn btn-edit">编辑</button>
          ${isCustom ? `<button class="mini-btn danger btn-del">删除</button>` : ""}
        </div>
      </div>
    `;

    card.querySelector(".chk-enable").addEventListener("change", async (e) => {
      await sendBg({ type: "TOGGLE_TERM", term: item.term, enabled: e.target.checked });
      await loadGlossary();
      toast(e.target.checked ? `已启用保护：${item.term}` : `已停用保护：${item.term}`);
    });

    card.querySelector(".btn-edit").addEventListener("click", () => openTermModal(item));

    const del = card.querySelector(".btn-del");
    if (del) {
      del.addEventListener("click", async () => {
        await sendBg({ type: "DELETE_TERM", term: item.term });
        await loadGlossary();
        toast(`已删除：${item.term}`);
      });
    }

    frag.appendChild(card);
  }
  grid.appendChild(frag);
}

function openTermModal(item = null) {
  $("#m-title").textContent = item ? `编辑词条：${item.term}` : "新增专有名词";
  $("#m-term").value = item ? item.term || "" : "";
  $("#m-cat").value = item ? item.category || "自定义" : "自定义";
  $("#m-zh").value = item ? item.explanation_zh || "" : "";
  $("#m-en").value = item ? item.explanation_en || "" : "";
  $("#term-modal").classList.remove("hidden");
  $("#m-term").focus();
}

function renderPresets() {
  const wrap = $("#presets");
  wrap.innerHTML = "";
  const active = state.config.llm_preset || "ollama";
  for (const [key, p] of Object.entries(state.presets || {})) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `preset-btn ${key === active ? "active" : ""}`;
    btn.textContent = p.name;
    btn.addEventListener("click", () => {
      state.config.llm_preset = key;
      $("#cfg-url").value = p.base_url || "";
      $("#cfg-model").value = p.model || "";
      $("#cfg-key").placeholder = p.api_key_hint || "填入 API Key";
      renderPresets();
    });
    wrap.appendChild(btn);
  }
}

function fillSettings(cfg) {
  $("#cfg-mode").value = cfg.engine_mode || "hybrid";
  $("#cfg-free").value = cfg.free_provider || "auto";
  $("#cfg-style").value = cfg.display_style || "bilingual";
  $("#cfg-dir").value = cfg.direction || "auto";
  $("#cfg-heuristic").checked = cfg.heuristic_protect !== false;
  $("#cfg-bubble").checked = cfg.selection_bubble !== false;
  $("#cfg-url").value = cfg.llm_base_url || "";
  $("#cfg-model").value = cfg.llm_model || "";
  $("#cfg-key").value = cfg.llm_api_key || "";
  renderPresets();
}

async function init() {
  const boot = await sendBg({ type: "GET_BOOTSTRAP" });
  if (boot && boot.ok) {
    state.config = boot.config || {};
    state.presets = boot.presets || {};
    fillSettings(state.config);
  }
  await loadGlossary();

  if (location.hash === "#settings") {
    switchSection("settings");
  }

  $$(".nav-pill").forEach((b) => {
    b.addEventListener("click", () => switchSection(b.dataset.section));
  });

  $("#search-input").addEventListener("input", renderGlossary);
  $$(".filter-btn").forEach((b) => {
    b.addEventListener("click", () => {
      $$(".filter-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.filter = b.dataset.filter;
      renderGlossary();
    });
  });

  $("#btn-add").addEventListener("click", () => openTermModal(null));
  $("#m-cancel").addEventListener("click", () => $("#term-modal").classList.add("hidden"));
  $("#m-save").addEventListener("click", async () => {
    const term = $("#m-term").value.trim();
    if (!term) return toast("请输入专有名词原文");
    const res = await sendBg({
      type: "UPSERT_TERM",
      payload: {
        term,
        category: $("#m-cat").value.trim() || "自定义",
        explanation_zh: $("#m-zh").value.trim(),
        explanation_en: $("#m-en").value.trim(),
        enabled: true,
      },
    });
    if (res && res.ok) {
      $("#term-modal").classList.add("hidden");
      await loadGlossary();
      toast(`已保存到自定义词库：${term}`);
    } else {
      toast((res && res.error) || "保存失败");
    }
  });

  $("#btn-export").addEventListener("click", async () => {
    const res = await sendBg({ type: "EXPORT_CUSTOM_GLOSSARY" });
    state.ioMode = "export";
    $("#io-title").textContent = "导出自定义词库 (JSON)";
    $("#io-hint").textContent = "格式与 TermKeep Windows 桌面版完全兼容，可直接互导。";
    $("#io-text").value = (res && res.json) || "[]";
    $("#io-ok").textContent = "复制 JSON";
    $("#io-modal").classList.remove("hidden");
  });

  $("#btn-import").addEventListener("click", () => {
    state.ioMode = "import";
    $("#io-title").textContent = "导入自定义词库 (JSON)";
    $("#io-hint").textContent = '粘贴 JSON 数组，例如：[{"term":"Cursor","category":"开发工具","explanation_zh":"AI 代码编辑器"}]';
    $("#io-text").value = "";
    $("#io-ok").textContent = "开始导入";
    $("#io-modal").classList.remove("hidden");
  });

  $("#io-close").addEventListener("click", () => $("#io-modal").classList.add("hidden"));
  $("#io-ok").addEventListener("click", async () => {
    if (state.ioMode === "export") {
      await navigator.clipboard.writeText($("#io-text").value);
      toast("已复制 JSON 到剪贴板");
      $("#io-modal").classList.add("hidden");
    } else {
      const res = await sendBg({ type: "IMPORT_CUSTOM_GLOSSARY", raw_json: $("#io-text").value });
      if (res && res.ok) {
        await loadGlossary();
        toast(`成功导入 ${res.count} 条自定义词条`);
        $("#io-modal").classList.add("hidden");
      } else {
        toast(`导入失败：${(res && res.error) || "JSON 格式错误"}`);
      }
    }
  });

  $("#btn-test").addEventListener("click", async () => {
    const msg = $("#test-msg");
    msg.textContent = "正在测试连接...";
    msg.style.color = "#8b96aa";
    const res = await sendBg({
      type: "TEST_LLM",
      base_url: $("#cfg-url").value.trim(),
      api_key: $("#cfg-key").value.trim(),
      model: $("#cfg-model").value.trim(),
    });
    if (res && res.ok) {
      msg.textContent = `✓ 连接成功 (${res.latency_ms}ms) · 示例：${res.sample}`;
      msg.style.color = "#6ee7b7";
    } else {
      msg.textContent = `✗ ${(res && res.error) || "连接失败"}`;
      msg.style.color = "#f87171";
    }
  });

  $("#btn-save").addEventListener("click", async () => {
    const res = await sendBg({
      type: "SAVE_CONFIG",
      patch: {
        engine_mode: $("#cfg-mode").value,
        free_provider: $("#cfg-free").value,
        display_style: $("#cfg-style").value,
        direction: $("#cfg-dir").value,
        heuristic_protect: $("#cfg-heuristic").checked,
        selection_bubble: $("#cfg-bubble").checked,
        llm_preset: state.config.llm_preset || "ollama",
        llm_base_url: $("#cfg-url").value.trim(),
        llm_model: $("#cfg-model").value.trim(),
        llm_api_key: $("#cfg-key").value.trim(),
      },
    });
    if (res && res.ok) {
      state.config = res.config;
      toast("设置已保存");
    }
  });
}

init();
