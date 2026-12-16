const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

let activeTabId = null;
let activeHost = "";
let pageActive = false;

function sendBg(msg) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, (resp) => resolve(resp || { ok: false }));
  });
}

function sendTab(msg) {
  return new Promise((resolve) => {
    if (!activeTabId) return resolve(null);
    chrome.tabs.sendMessage(activeTabId, msg, (resp) => {
      if (chrome.runtime.lastError) return resolve(null);
      resolve(resp || null);
    });
  });
}

function updateToggleUI(active, count = 0) {
  pageActive = Boolean(active);
  const btn = $("#btn-toggle-page");
  btn.classList.toggle("active", pageActive);
  $("#cta-text").textContent = pageActive ? "还原当前网页" : "翻译当前网页";
  $("#page-status").textContent = pageActive
    ? `正在翻译当前网页（已译 ${count} 段），悬停高亮专有名词可看释义`
    : "点击即可双语翻译网页，自动保留 Copilot 等专有名词";
}

function setStyleButtons(style) {
  $$("#seg-style .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.style === style);
  });
}

function setHostRuleButtons(rule) {
  $$("#seg-host-rule .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.rule === rule);
  });
}

async function init() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  activeTabId = tab?.id || null;
  try {
    if (tab?.url && /^https?:\/\//i.test(tab.url)) {
      activeHost = new URL(tab.url).hostname.toLowerCase();
    }
  } catch {
    activeHost = "";
  }

  const hostBox = $("#site-rule-box");
  if (activeHost) {
    $("#site-host").textContent = activeHost;
  } else {
    hostBox.style.display = "none";
  }

  const boot = await sendBg({ type: "GET_BOOTSTRAP" });
  if (boot && boot.ok) {
    const cfg = boot.config || {};
    $("#glossary-count").textContent = String(boot.glossary_count || 0);
    $("#sel-direction").value = cfg.direction || "auto";
    $("#sel-mode").value = cfg.engine_mode || "hybrid";
    $("#chk-bubble").checked = cfg.selection_bubble !== false;
    setStyleButtons(cfg.display_style || "bilingual");

    if (activeHost) {
      const autoList = (cfg.auto_translate_hosts || []).map((h) => String(h).toLowerCase());
      const exclList = (cfg.excluded_hosts || []).map((h) => String(h).toLowerCase());
      const rule = exclList.includes(activeHost)
        ? "exclude"
        : autoList.includes(activeHost)
          ? "auto"
          : "none";
      setHostRuleButtons(rule);
    }
  }

  const pageStatus = await sendTab({ type: "GET_PAGE_STATUS" });
  if (pageStatus && pageStatus.ok) {
    updateToggleUI(pageStatus.active, pageStatus.translatedCount || 0);
    setStyleButtons(pageStatus.displayStyle || "bilingual");
  } else {
    $("#page-status").textContent = "提示：请先刷新普通网页标签页后再使用整页翻译（浏览器内置设置页不支持注入）";
  }

  $("#btn-toggle-page").addEventListener("click", async () => {
    const res = await sendTab({ type: "TOGGLE_PAGE_TRANSLATE" });
    if (res && res.ok) {
      updateToggleUI(res.active, 0);
    } else {
      $("#page-status").textContent = "当前页面暂不支持脚本注入，请切换到普通网页并刷新重试。";
    }
  });

  $$("#seg-style .seg-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const style = btn.dataset.style;
      setStyleButtons(style);
      await sendBg({ type: "SAVE_CONFIG", patch: { display_style: style } });
      await sendTab({ type: "TOGGLE_DISPLAY_STYLE", style });
    });
  });

  $$("#seg-host-rule .seg-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!activeHost) return;
      const rule = btn.dataset.rule;
      setHostRuleButtons(rule);
      await sendBg({ type: "SET_HOST_RULE", host: activeHost, rule });
      if (rule === "auto" && !pageActive) {
        const res = await sendTab({ type: "START_PAGE_TRANSLATE" });
        if (res && res.ok) updateToggleUI(true, 0);
      } else if (rule === "exclude" && pageActive) {
        await sendTab({ type: "STOP_PAGE_TRANSLATE" });
        updateToggleUI(false, 0);
      }
    });
  });

  $("#sel-direction").addEventListener("change", async (e) => {
    await sendBg({ type: "SAVE_CONFIG", patch: { direction: e.target.value } });
  });

  $("#sel-mode").addEventListener("change", async (e) => {
    await sendBg({ type: "SAVE_CONFIG", patch: { engine_mode: e.target.value } });
  });

  $("#chk-bubble").addEventListener("change", async (e) => {
    const res = await sendBg({ type: "SAVE_CONFIG", patch: { selection_bubble: e.target.checked } });
    if (res && res.ok) {
      await sendTab({ type: "CONFIG_UPDATED", config: res.config });
    }
  });

  const openOptions = (hash = "") => {
    const url = chrome.runtime.getURL(`options/options.html${hash}`);
    chrome.tabs.create({ url });
  };

  $("#btn-open-options").addEventListener("click", () => openOptions("#settings"));
  $("#btn-glossary").addEventListener("click", () => openOptions("#glossary"));
  $("#btn-settings").addEventListener("click", () => openOptions("#settings"));
}

init();
