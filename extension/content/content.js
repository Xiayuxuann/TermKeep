/* TermKeep Content Script: Direct Rendered-Webpage Translator + Shadow-DOM Term Cards */

(() => {
  if (window.__TERMKEEP_CONTENT_LOADED__) return;
  window.__TERMKEEP_CONTENT_LOADED__ = true;

  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "PRE", "CODE", "KBD", "SAMP", "VAR",
    "SVG", "CANVAS", "IMG", "VIDEO", "AUDIO", "IFRAME", "OBJECT", "EMBED",
    "TEXTAREA", "INPUT", "SELECT", "OPTION", "BUTTON", "NAV", "FOOTER", "HEAD", "META", "LINK",
  ]);

  const BLOCK_SELECTOR = "p, h1, h2, h3, h4, h5, h6, li, blockquote, dd, dt, figcaption, summary, td, th";
  const SOURCE_LABELS = {
    code: "行内代码",
    custom: "自定义词库",
    ai: "AI 上下文释义",
    builtin: "内置词库",
    heuristic: "智能识别",
  };

  const state = {
    active: false,
    displayStyle: "bilingual", // "bilingual" | "replace"
    directionPref: "auto",
    effectiveDirection: "auto", // locked per-page direction when translating full page
    selectionBubbleEnabled: true,
    translatedCount: 0,
    pendingCount: 0,
    observer: null,
    mutationObserver: null,
    mutationTimer: null,
    queue: [],
    inFlight: 0,
    maxConcurrent: 4,
    activeBlocks: new Set(),
    blockOriginText: new WeakMap(),
    blockCodeTerms: new WeakMap(),
    activePopoverMeta: null,
    activePopoverBlock: null,
    popoverTimer: null,
    selectionText: "",
    selectionRect: null,
    lastSelectionTranslated: "",
  };

  // Shadow-DOM host for completely isolated tooltip, selection popup & status pill
  let shadowRoot = null;
  let popoverEl = null;
  let selectionBtnEl = null;
  let selectionCardEl = null;
  let statusPillEl = null;

  function sendBg(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (resp) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
          } else {
            resolve(resp || { ok: false, error: "无响应" });
          }
        });
      } catch (err) {
        resolve({ ok: false, error: String(err) });
      }
    });
  }

  function ensureShadowUI() {
    if (shadowRoot) return;
    const host = document.createElement("div");
    host.id = "termkeep-shadow-host";
    host.style.cssText = "all: initial; position: fixed; z-index: 2147483647; top: 0; left: 0; pointer-events: none;";
    document.documentElement.appendChild(host);
    shadowRoot = host.attachShadow({ mode: "open" });

    shadowRoot.innerHTML = `
      <style>
        :host { all: initial; font-family: "Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", system-ui, sans-serif; }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        .hidden { display: none !important; }

        /* Hover / Click Proper-Noun Explanation Card */
        .tk-popover {
          position: fixed;
          pointer-events: auto;
          width: 330px;
          max-width: calc(100vw - 24px);
          background: #181c26;
          color: #eef2f8;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 13px;
          padding: 13px 14px;
          box-shadow: 0 18px 44px rgba(0, 0, 0, 0.55);
          font-size: 13px;
          line-height: 1.55;
          animation: tkPop 120ms ease-out;
        }
        @keyframes tkPop {
          from { opacity: 0; transform: translateY(4px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .pop-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 7px; }
        .pop-title-wrap { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
        .pop-term { font-size: 14.5px; font-weight: 700; color: #fff; }
        .pop-cat { font-size: 10.5px; padding: 1px 6px; border-radius: 5px; background: rgba(79, 140, 255, 0.18); color: #7db4ff; }
        .pop-src { font-size: 10.5px; color: #8c96a8; white-space: nowrap; }
        .pop-zh { font-size: 13px; color: #eef2f8; margin-bottom: 5px; }
        .pop-en { font-size: 11.5px; color: #9aa5b8; margin-bottom: 9px; }
        .pop-actions { display: flex; justify-content: space-between; gap: 6px; padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.08); }
        .btn {
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: transparent;
          color: #cbd5e1;
          font-family: inherit;
          font-size: 11.5px;
          padding: 4px 9px;
          border-radius: 7px;
          cursor: pointer;
          transition: 140ms ease;
        }
        .btn:hover { background: rgba(255, 255, 255, 0.08); color: #fff; }
        .btn.primary { background: rgba(79, 140, 255, 0.2); border-color: transparent; color: #8ec0ff; font-weight: 600; }
        .btn.primary:hover { background: #3b82f6; color: #fff; }

        /* Inline editor inside popover */
        .edit-form { margin-top: 9px; padding-top: 9px; border-top: 1px solid rgba(255, 255, 255, 0.09); display: flex; flex-direction: column; gap: 7px; }
        .edit-input {
          width: 100%;
          background: #10131b;
          color: #eef2f8;
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 7px;
          padding: 6px 8px;
          font-family: inherit;
          font-size: 12px;
          outline: none;
        }
        .edit-input:focus { border-color: #4f8cff; }
        .edit-row { display: flex; justify-content: flex-end; gap: 6px; }

        /* Floating selection trigger button */
        .sel-btn {
          position: fixed;
          pointer-events: auto;
          width: 28px;
          height: 28px;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: linear-gradient(135deg, #6366f1, #3b82f6, #0ea5e9);
          color: #fff;
          font-weight: 800;
          font-size: 11px;
          cursor: pointer;
          display: grid;
          place-items: center;
          box-shadow: 0 8px 20px rgba(37, 99, 235, 0.45);
          animation: tkPop 110ms ease-out;
        }
        .sel-btn:hover { transform: scale(1.06); }

        /* Floating selection result card */
        .sel-card {
          position: fixed;
          pointer-events: auto;
          width: 390px;
          max-width: calc(100vw - 24px);
          max-height: 360px;
          overflow-y: auto;
          background: #151923;
          color: #eef2f8;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 13px;
          padding: 12px 14px;
          box-shadow: 0 20px 48px rgba(0, 0, 0, 0.58);
          font-size: 13.5px;
          line-height: 1.7;
          animation: tkPop 120ms ease-out;
        }
        .sel-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; padding-bottom: 7px; border-bottom: 1px solid rgba(255,255,255,0.08); }
        .sel-brand { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: #93c5fd; }
        .sel-meta { font-size: 11px; color: #8c96a8; }
        .sel-body { white-space: pre-wrap; word-break: break-word; }
        .sel-term {
          display: inline;
          padding: 1px 6px;
          margin: 0 1px;
          border-radius: 5px;
          font-weight: 600;
          cursor: pointer;
          background: rgba(56, 189, 248, 0.16);
          color: #7dd3fc;
          border-bottom: 1.5px solid rgba(56, 189, 248, 0.5);
        }
        .sel-term.tk-src-custom { background: rgba(250, 204, 21, 0.16); color: #fde047; border-bottom-color: rgba(250, 204, 21, 0.5); }
        .sel-term.tk-src-ai { background: rgba(167, 139, 250, 0.18); color: #c4b5fd; border-bottom-color: rgba(167, 139, 250, 0.5); }
        .sel-term.tk-src-heuristic { background: rgba(52, 211, 153, 0.16); color: #6ee7b7; border-bottom-color: rgba(52, 211, 153, 0.5); }

        /* Bottom-right subtle status pill while translating a page */
        .status-pill {
          position: fixed;
          right: 18px;
          bottom: 18px;
          pointer-events: auto;
          display: flex;
          align-items: center;
          gap: 8px;
          background: rgba(20, 24, 34, 0.94);
          backdrop-filter: blur(8px);
          color: #e2e8f0;
          border: 1px solid rgba(255, 255, 255, 0.13);
          border-radius: 999px;
          padding: 6px 10px 6px 12px;
          box-shadow: 0 12px 30px rgba(0, 0, 0, 0.42);
          font-size: 12px;
        }
        .pill-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #38bdf8;
          box-shadow: 0 0 8px #38bdf8;
        }
        .pill-btn {
          border: none;
          background: rgba(255, 255, 255, 0.08);
          color: #e2e8f0;
          font-family: inherit;
          font-size: 11px;
          padding: 3px 8px;
          border-radius: 99px;
          cursor: pointer;
        }
        .pill-btn:hover { background: rgba(79, 140, 255, 0.35); color: #fff; }
      </style>

      <div id="tk-popover" class="tk-popover hidden" role="dialog">
        <div class="pop-head">
          <div class="pop-title-wrap">
            <span id="pop-term" class="pop-term"></span>
            <span id="pop-cat" class="pop-cat"></span>
          </div>
          <span id="pop-src" class="pop-src"></span>
        </div>
        <div id="pop-zh" class="pop-zh"></div>
        <div id="pop-en" class="pop-en"></div>
        <div class="pop-actions">
          <button id="pop-edit-btn" class="btn primary" type="button">收藏 / 编辑释义</button>
          <button id="pop-disable-btn" class="btn" type="button">不再保护此词</button>
        </div>
        <div id="pop-edit-form" class="edit-form hidden">
          <input id="edit-cat" class="edit-input" type="text" placeholder="分类（如 AI 工具 / 自定义）" />
          <textarea id="edit-zh" class="edit-input" rows="2" placeholder="中文释义..."></textarea>
          <textarea id="edit-en" class="edit-input" rows="2" placeholder="英文释义（可选）..."></textarea>
          <div class="edit-row">
            <button id="edit-cancel" class="btn" type="button">取消</button>
            <button id="edit-save" class="btn primary" type="button">保存词条</button>
          </div>
        </div>
      </div>

      <button id="tk-sel-btn" class="sel-btn hidden" title="TermKeep 划词翻译" type="button">TK</button>

      <div id="tk-sel-card" class="sel-card hidden">
        <div class="sel-head">
          <span class="sel-brand">TermKeep 划词翻译 <span id="sel-meta" class="sel-meta"></span></span>
          <div style="display:flex;gap:5px;align-items:center;">
            <button id="sel-copy" class="btn" type="button" style="padding:1px 7px;">复制</button>
            <button id="sel-close" class="btn" type="button" style="padding:1px 6px;">✕</button>
          </div>
        </div>
        <div id="sel-body" class="sel-body"></div>
      </div>

      <div id="tk-status-pill" class="status-pill hidden">
        <span class="pill-dot"></span>
        <span id="pill-text">TermKeep 双语翻译中</span>
        <button id="pill-style" class="pill-btn" type="button">切换为译文替换</button>
        <button id="pill-refresh" class="pill-btn" type="button" title="应用最新词库/引擎设置并重新翻译本页">重译</button>
        <button id="pill-restore" class="pill-btn" type="button">还原网页</button>
      </div>
    `;

    popoverEl = shadowRoot.getElementById("tk-popover");
    selectionBtnEl = shadowRoot.getElementById("tk-sel-btn");
    selectionCardEl = shadowRoot.getElementById("tk-sel-card");
    statusPillEl = shadowRoot.getElementById("tk-status-pill");

    popoverEl.addEventListener("mouseenter", () => clearTimeout(state.popoverTimer));
    popoverEl.addEventListener("mouseleave", () => {
      if (shadowRoot.getElementById("pop-edit-form").classList.contains("hidden")) {
        scheduleHidePopover();
      }
    });

    shadowRoot.getElementById("pop-edit-btn").addEventListener("click", () => {
      const meta = state.activePopoverMeta;
      if (!meta) return;
      shadowRoot.getElementById("edit-cat").value = meta.category || "自定义";
      shadowRoot.getElementById("edit-zh").value = meta.explanation_zh || "";
      shadowRoot.getElementById("edit-en").value = meta.explanation_en || "";
      shadowRoot.getElementById("pop-edit-form").classList.remove("hidden");
    });

    shadowRoot.getElementById("edit-cancel").addEventListener("click", () => {
      shadowRoot.getElementById("pop-edit-form").classList.add("hidden");
    });

    shadowRoot.getElementById("edit-save").addEventListener("click", async () => {
      const meta = state.activePopoverMeta;
      if (!meta) return;
      const res = await sendBg({
        type: "UPSERT_TERM",
        payload: {
          term: meta.term,
          category: shadowRoot.getElementById("edit-cat").value.trim() || "自定义",
          explanation_zh: shadowRoot.getElementById("edit-zh").value.trim(),
          explanation_en: shadowRoot.getElementById("edit-en").value.trim(),
          enabled: true,
        },
      });
      if (res && res.ok) {
        shadowRoot.getElementById("pop-edit-form").classList.add("hidden");
        hidePopover();
        if (state.activePopoverBlock) {
          retranslateBlock(state.activePopoverBlock);
        }
      }
    });

    shadowRoot.getElementById("pop-disable-btn").addEventListener("click", async () => {
      const meta = state.activePopoverMeta;
      if (!meta) return;
      await sendBg({ type: "TOGGLE_TERM", term: meta.term, enabled: false });
      hidePopover();
      if (state.activePopoverBlock) {
        retranslateBlock(state.activePopoverBlock);
      }
    });

    selectionBtnEl.addEventListener("click", (e) => {
      e.stopPropagation();
      selectionBtnEl.classList.add("hidden");
      if (state.selectionText) {
        openSelectionTranslate(state.selectionText, state.selectionRect);
      }
    });

    shadowRoot.getElementById("sel-copy").addEventListener("click", async () => {
      if (!state.lastSelectionTranslated) return;
      try {
        await navigator.clipboard.writeText(state.lastSelectionTranslated);
        const btn = shadowRoot.getElementById("sel-copy");
        btn.textContent = "已复制";
        setTimeout(() => { btn.textContent = "复制"; }, 1400);
      } catch {
        // Clipboard permission unavailable
      }
    });

    shadowRoot.getElementById("sel-close").addEventListener("click", () => {
      selectionCardEl.classList.add("hidden");
      hidePopover();
    });

    shadowRoot.getElementById("pill-style").addEventListener("click", () => {
      toggleDisplayStyle();
    });

    shadowRoot.getElementById("pill-refresh").addEventListener("click", () => {
      stopPageTranslation();
      startPageTranslation();
    });

    shadowRoot.getElementById("pill-restore").addEventListener("click", () => {
      stopPageTranslation();
    });
  }

  function positionFloatingBox(box, anchorRect, offsetY = 8) {
    box.classList.remove("hidden");
    const boxRect = box.getBoundingClientRect();
    const pad = 12;

    let left = anchorRect.left;
    if (left + boxRect.width > window.innerWidth - pad) {
      left = window.innerWidth - boxRect.width - pad;
    }
    left = Math.max(pad, left);

    let top = anchorRect.bottom + offsetY;
    if (top + boxRect.height > window.innerHeight - pad) {
      top = anchorRect.top - boxRect.height - offsetY;
    }
    top = Math.max(pad, top);

    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
  }

  function showTermPopover(anchorEl, meta, hostBlock = null) {
    ensureShadowUI();
    clearTimeout(state.popoverTimer);
    state.activePopoverMeta = meta;
    state.activePopoverBlock = hostBlock;

    shadowRoot.getElementById("pop-term").textContent = meta.term || "";
    shadowRoot.getElementById("pop-cat").textContent = meta.category || "专有名词";
    shadowRoot.getElementById("pop-src").textContent = SOURCE_LABELS[meta.source] || "词库";
    shadowRoot.getElementById("pop-zh").textContent =
      meta.explanation_zh || "暂无中文释义，可点击下方按钮补充自定义说明。";

    const enEl = shadowRoot.getElementById("pop-en");
    if (meta.explanation_en) {
      enEl.textContent = meta.explanation_en;
      enEl.classList.remove("hidden");
    } else {
      enEl.classList.add("hidden");
    }

    shadowRoot.getElementById("pop-edit-btn").textContent =
      meta.source === "custom" ? "编辑自定义释义" : "收藏到自定义词库";
    shadowRoot.getElementById("pop-edit-form").classList.add("hidden");

    positionFloatingBox(popoverEl, anchorEl.getBoundingClientRect(), 8);
  }

  function scheduleHidePopover() {
    clearTimeout(state.popoverTimer);
    state.popoverTimer = setTimeout(() => hidePopover(), 220);
  }

  function hidePopover() {
    clearTimeout(state.popoverTimer);
    if (popoverEl) popoverEl.classList.add("hidden");
  }

  function updateStatusPill() {
    ensureShadowUI();
    if (!state.active) {
      statusPillEl.classList.add("hidden");
      return;
    }
    statusPillEl.classList.remove("hidden");
    const modeLabel = state.displayStyle === "replace" ? "译文替换" : "双语对照";
    const progress =
      state.pendingCount > 0
        ? `TermKeep · ${modeLabel}（已译 ${state.translatedCount} 段，进行中 ${state.pendingCount}）`
        : `TermKeep · ${modeLabel}（已译 ${state.translatedCount} 段）`;
    shadowRoot.getElementById("pill-text").textContent = progress;
    shadowRoot.getElementById("pill-style").textContent =
      state.displayStyle === "replace" ? "切换双语对照" : "切换译文替换";
  }

  /* ---- DOM Discovery & Filtering ---- */
  function isSkippedNode(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return true;
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.id === "termkeep-shadow-host" || el.hasAttribute("data-tk-injected")) return true;
    if (el.isContentEditable) return true;
    if (el.getAttribute("translate") === "no" || el.classList.contains("notranslate")) return true;
    if (el.closest("pre, code, script, style, svg, nav, [contenteditable='true'], [translate='no'], .notranslate")) {
      return true;
    }
    return false;
  }

  function extractCleanText(el) {
    // Collect visible text excluding injected translation spans & non-content tags
    const clone = el.cloneNode(true);
    clone.querySelectorAll(".tk-trans-block, script, style, svg, noscript").forEach((n) => n.remove());
    return (clone.textContent || "").replace(/\s+/g, " ").trim();
  }

  function extractInlineCodeTerms(el) {
    const set = new Set();
    el.querySelectorAll("code, kbd, samp").forEach((node) => {
      if (node.closest(".tk-trans-block")) return;
      const t = (node.textContent || "").replace(/\s+/g, " ").trim();
      if (t.length >= 2 && t.length <= 72 && /[A-Za-z0-9_./-]/.test(t)) {
        set.add(t);
      }
    });
    return Array.from(set);
  }

  function detectTextLang(text) {
    const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    const latin = (text.match(/[A-Za-z]/g) || []).length;
    return cjk >= 3 || (cjk > 0 && cjk * 3 >= latin) ? "zh" : "en";
  }

  function detectDominantDirection(items, preference) {
    if (preference === "en2zh" || preference === "zh2en") return preference;
    let zhVotes = 0;
    let enVotes = 0;
    for (const item of items.slice(0, 30)) {
      if (detectTextLang(item.text) === "zh") zhVotes += 1;
      else enVotes += 1;
    }
    return zhVotes > enVotes ? "zh2en" : "en2zh";
  }

  function isWorthTranslating(text) {
    if (!text || text.length < 4) return false;
    // Must contain letters or CJK characters
    if (!/[A-Za-z\u4e00-\u9fff]/.test(text)) return false;
    // Skip bare URLs / paths / pure punctuation
    if (/^https?:\/\/\S+$/i.test(text)) return false;
    // Skip single short uppercase UI tokens like "OK", "PDF", "12h"
    if (text.length <= 5 && !/[\u4e00-\u9fff]/.test(text) && !/\s/.test(text)) return false;
    return true;
  }

  function hasTranslatableChildBlock(el) {
    const nested = el.querySelectorAll(BLOCK_SELECTOR);
    for (const child of nested) {
      if (child === el || isSkippedNode(child)) continue;
      if (isWorthTranslating(extractCleanText(child))) return true;
    }
    return false;
  }

  function isVisibleElement(el) {
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function collectCandidates(root = document.body) {
    if (!root) return [];
    const results = [];
    const seen = new Set();

    const candidates = root.querySelectorAll(BLOCK_SELECTOR);
    for (const el of candidates) {
      if (seen.has(el) || el.dataset.tkState || isSkippedNode(el)) continue;
      if (!isVisibleElement(el)) continue;
      if (hasTranslatableChildBlock(el)) continue;
      const text = extractCleanText(el);
      if (!isWorthTranslating(text)) continue;
      seen.add(el);
      results.push({ el, text });
    }

    // Also pick up SPA leaf divs/spans inside main/article (e.g. X/Twitter tweets, Reddit comments)
    const leafDivs = root.querySelectorAll("article div, main div, [data-testid='tweetText']");
    for (const el of leafDivs) {
      if (seen.has(el) || el.dataset.tkState || isSkippedNode(el)) continue;
      if (el.closest("[data-tk-state]")) continue;
      if (!isVisibleElement(el)) continue;
      // Only treat as leaf if it has no block children
      if (el.querySelector("p, div, ul, ol, li, h1, h2, h3, h4, h5, h6, table, blockquote, article, section")) {
        continue;
      }
      const text = extractCleanText(el);
      if (text.length < 12 || !isWorthTranslating(text)) continue;
      seen.add(el);
      results.push({ el, text });
    }

    return results;
  }

  /* ---- Rendering & Concurrency Queue ---- */
  function buildRichFragment(segments, hostBlock = null, termClass = "tk-term") {
    const frag = document.createDocumentFragment();
    for (const seg of segments || []) {
      if (seg.type === "term" && seg.meta) {
        const span = document.createElement("span");
        span.className = `${termClass} tk-src-${seg.meta.source || "builtin"}`;
        span.textContent = seg.text;
        span.addEventListener("mouseenter", () => showTermPopover(span, seg.meta, hostBlock));
        span.addEventListener("mouseleave", () => scheduleHidePopover());
        span.addEventListener("click", (e) => {
          e.stopPropagation();
          e.preventDefault();
          showTermPopover(span, seg.meta, hostBlock);
        });
        frag.appendChild(span);
      } else {
        frag.appendChild(document.createTextNode(seg.text || ""));
      }
    }
    return frag;
  }

  function applyDisplayStyleToBlock(el) {
    if (state.displayStyle === "replace" && el.dataset.tkState === "done") {
      el.setAttribute("data-tk-replace", "1");
    } else {
      el.removeAttribute("data-tk-replace");
    }
  }

  function getOrCreateTransNode(el) {
    let node = el.querySelector(":scope > .tk-trans-block");
    if (!node) {
      const cs = window.getComputedStyle(el);
      node = document.createElement("span");
      node.className = "tk-trans-block tk-loading";
      node.setAttribute("data-tk-injected", "1");
      node.setAttribute("translate", "no");
      node.style.setProperty("--tk-fs", cs.fontSize || "14px");
      node.style.setProperty("--tk-lh", cs.lineHeight === "normal" ? "1.65" : cs.lineHeight);
      el.appendChild(node);
    }
    return node;
  }

  function enqueueBlock(el, text) {
    if (!state.active || !document.contains(el)) return;
    if (el.dataset.tkState === "loading" || el.dataset.tkState === "done") return;

    // Skip paragraphs already in the page's target language so mixed comment sections stay clean
    const targetLang = state.effectiveDirection === "zh2en" ? "en" : "zh";
    if (detectTextLang(text) === targetLang) {
      el.dataset.tkState = "skipped";
      return;
    }

    el.dataset.tkState = "loading";
    state.activeBlocks.add(el);
    state.blockOriginText.set(el, text);
    const codeTerms = extractInlineCodeTerms(el);
    state.blockCodeTerms.set(el, codeTerms);

    const transNode = getOrCreateTransNode(el);
    transNode.className = "tk-trans-block tk-loading";
    transNode.textContent = "TermKeep 翻译中...";

    state.queue.push({ el, text, transNode, codeTerms });
    state.pendingCount += 1;
    updateStatusPill();
    drainQueue();
  }

  function drainQueue() {
    while (state.active && state.inFlight < state.maxConcurrent && state.queue.length > 0) {
      const job = state.queue.shift();
      state.inFlight += 1;
      processJob(job).finally(() => {
        state.inFlight -= 1;
        state.pendingCount = Math.max(0, state.pendingCount - 1);
        updateStatusPill();
        drainQueue();
      });
    }
  }

  async function processJob({ el, text, transNode, codeTerms }) {
    if (!state.active || !document.contains(el)) return;
    const res = await sendBg({
      type: "TRANSLATE_TEXT",
      text,
      overrides: {
        direction: state.effectiveDirection,
        extraTerms: codeTerms || [],
      },
    });
    if (!state.active || !document.contains(el)) return;

    if (!res || !res.ok) {
      el.dataset.tkState = "error";
      transNode.className = "tk-trans-block tk-error";
      transNode.textContent = `翻译失败：${(res && res.error) || "请稍后重试"}`;
      return;
    }

    // Skip rendering if translation is virtually identical to source (e.g., already target language)
    const normSrc = text.replace(/\s+/g, "").toLowerCase();
    const normTgt = String(res.translated_text || "").replace(/\s+/g, "").toLowerCase();
    if (!normTgt || normSrc === normTgt) {
      transNode.remove();
      el.dataset.tkState = "skipped";
      return;
    }

    el.dataset.tkState = "done";
    transNode.className = "tk-trans-block";
    transNode.textContent = "";
    transNode.appendChild(buildRichFragment(res.segments || [], el, "tk-term"));
    applyDisplayStyleToBlock(el);
    state.translatedCount += 1;
  }

  async function retranslateBlock(el) {
    const text = state.blockOriginText.get(el) || extractCleanText(el);
    if (!text) return;
    const codeTerms = state.blockCodeTerms.get(el) || extractInlineCodeTerms(el);
    const transNode = getOrCreateTransNode(el);
    transNode.className = "tk-trans-block tk-loading";
    transNode.textContent = "正在更新词条并重译...";
    const res = await sendBg({
      type: "TRANSLATE_TEXT",
      text,
      overrides: {
        bypassCache: true,
        direction: state.effectiveDirection,
        extraTerms: codeTerms,
      },
    });
    if (res && res.ok) {
      el.dataset.tkState = "done";
      transNode.className = "tk-trans-block";
      transNode.textContent = "";
      transNode.appendChild(buildRichFragment(res.segments || [], el, "tk-term"));
      applyDisplayStyleToBlock(el);
    }
  }

  function observeNewBlocks(root = document.body) {
    if (!state.active || !state.observer) return;
    const items = collectCandidates(root);
    for (const { el, text } of items) {
      el.dataset.tkState = "queued";
      state.blockOriginText.set(el, text);
      state.activeBlocks.add(el);
      state.observer.observe(el);
    }
  }

  async function startPageTranslation() {
    if (state.active) return;
    const boot = await sendBg({ type: "GET_BOOTSTRAP" });
    if (boot && boot.ok && boot.config) {
      state.displayStyle = boot.config.display_style || "bilingual";
      state.directionPref = boot.config.direction || "auto";
      state.selectionBubbleEnabled = boot.config.selection_bubble !== false;
    }

    const initialItems = collectCandidates(document.body);
    state.effectiveDirection = detectDominantDirection(initialItems, state.directionPref);

    state.active = true;
    state.translatedCount = 0;
    state.pendingCount = 0;
    state.queue = [];

    state.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const el = entry.target;
            state.observer.unobserve(el);
            const text = state.blockOriginText.get(el) || extractCleanText(el);
            enqueueBlock(el, text);
          }
        }
      },
      { rootMargin: "320px 0px" }
    );

    for (const { el, text } of initialItems) {
      el.dataset.tkState = "queued";
      state.blockOriginText.set(el, text);
      state.activeBlocks.add(el);
      state.observer.observe(el);
    }

    state.mutationObserver = new MutationObserver(() => {
      if (!state.active) return;
      clearTimeout(state.mutationTimer);
      state.mutationTimer = setTimeout(() => observeNewBlocks(document.body), 450);
    });
    state.mutationObserver.observe(document.body, { childList: true, subtree: true });

    updateStatusPill();
  }

  function stopPageTranslation() {
    state.active = false;
    state.queue = [];
    state.pendingCount = 0;
    state.translatedCount = 0;

    if (state.observer) {
      state.observer.disconnect();
      state.observer = null;
    }
    if (state.mutationObserver) {
      state.mutationObserver.disconnect();
      state.mutationObserver = null;
    }
    clearTimeout(state.mutationTimer);

    document.querySelectorAll(".tk-trans-block").forEach((node) => node.remove());
    state.activeBlocks.forEach((el) => {
      delete el.dataset.tkState;
      el.removeAttribute("data-tk-replace");
    });
    state.activeBlocks.clear();
    hidePopover();
    updateStatusPill();
  }

  function toggleDisplayStyle(explicitStyle = null) {
    state.displayStyle =
      explicitStyle || (state.displayStyle === "bilingual" ? "replace" : "bilingual");
    state.activeBlocks.forEach((el) => applyDisplayStyleToBlock(el));
    updateStatusPill();
    sendBg({ type: "SAVE_CONFIG", patch: { display_style: state.displayStyle } });
  }

  /* ---- Selection Floating Translation ---- */
  async function openSelectionTranslate(text, anchorRect) {
    ensureShadowUI();
    hidePopover();
    const rect = anchorRect || {
      left: Math.max(20, window.innerWidth / 2 - 190),
      top: 80,
      bottom: 80,
    };

    shadowRoot.getElementById("sel-meta").textContent = "翻译中...";
    shadowRoot.getElementById("sel-body").textContent = "正在保留专有名词并翻译...";
    positionFloatingBox(selectionCardEl, rect, 10);

    const res = await sendBg({ type: "TRANSLATE_TEXT", text });
    if (!res || !res.ok) {
      shadowRoot.getElementById("sel-meta").textContent = "失败";
      shadowRoot.getElementById("sel-body").textContent = `翻译失败：${(res && res.error) || "请稍后重试"}`;
      return;
    }

    state.lastSelectionTranslated = res.translated_text || "";
    shadowRoot.getElementById("sel-meta").textContent = `· ${res.engine_used} (${res.latency_ms}ms)`;
    const bodyEl = shadowRoot.getElementById("sel-body");
    bodyEl.textContent = "";
    bodyEl.appendChild(buildRichFragment(res.segments || [], null, "sel-term"));
    positionFloatingBox(selectionCardEl, rect, 10);
  }

  document.addEventListener("mouseup", (e) => {
    if (!state.selectionBubbleEnabled) return;
    if (e.target && e.target.id === "termkeep-shadow-host") return;

    setTimeout(() => {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : "";
      if (!text || text.length < 2 || text.length > 2500) {
        if (selectionBtnEl) selectionBtnEl.classList.add("hidden");
        return;
      }
      if (!sel.rangeCount) return;
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) return;

      ensureShadowUI();
      state.selectionText = text;
      state.selectionRect = rect;
      selectionBtnEl.style.left = `${Math.min(window.innerWidth - 40, Math.max(8, rect.right + 6))}px`;
      selectionBtnEl.style.top = `${Math.min(window.innerHeight - 40, Math.max(8, rect.bottom + 6))}px`;
      selectionBtnEl.classList.remove("hidden");
    }, 20);
  });

  document.addEventListener("mousedown", (e) => {
    if (e.target && e.target.id === "termkeep-shadow-host") return;
    if (selectionBtnEl) selectionBtnEl.classList.add("hidden");
    if (selectionCardEl && !selectionCardEl.classList.contains("hidden")) {
      selectionCardEl.classList.add("hidden");
    }
    if (!e.target.closest || !e.target.closest(".tk-term")) {
      hidePopover();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      hidePopover();
      if (selectionBtnEl) selectionBtnEl.classList.add("hidden");
      if (selectionCardEl) selectionCardEl.classList.add("hidden");
    }
  });

  // Load initial preferences & auto-translate if current hostname is configured for auto-translate
  sendBg({ type: "GET_BOOTSTRAP" }).then((boot) => {
    if (!boot || !boot.ok || !boot.config) return;
    const cfg = boot.config;
    state.displayStyle = cfg.display_style || "bilingual";
    state.directionPref = cfg.direction || "auto";
    state.selectionBubbleEnabled = cfg.selection_bubble !== false;

    const host = (window.location.hostname || "").toLowerCase();
    if (!host) return;
    const excluded = new Set((cfg.excluded_hosts || []).map((h) => String(h).toLowerCase()));
    const autoHosts = new Set((cfg.auto_translate_hosts || []).map((h) => String(h).toLowerCase()));
    if (!excluded.has(host) && autoHosts.has(host)) {
      startPageTranslation();
    }
  });

  /* ---- Messages from Popup / Context Menu / Commands ---- */
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg) return;
    switch (msg.type) {
      case "GET_PAGE_STATUS":
        sendResponse({
          ok: true,
          active: state.active,
          displayStyle: state.displayStyle,
          translatedCount: state.translatedCount,
          pendingCount: state.pendingCount,
        });
        break;
      case "TOGGLE_PAGE_TRANSLATE":
        if (state.active) {
          stopPageTranslation();
        } else {
          startPageTranslation();
        }
        sendResponse({ ok: true, active: state.active, displayStyle: state.displayStyle });
        break;
      case "START_PAGE_TRANSLATE":
        startPageTranslation();
        sendResponse({ ok: true, active: true, displayStyle: state.displayStyle });
        break;
      case "STOP_PAGE_TRANSLATE":
        stopPageTranslation();
        sendResponse({ ok: true, active: false, displayStyle: state.displayStyle });
        break;
      case "TOGGLE_DISPLAY_STYLE":
        toggleDisplayStyle(msg.style || null);
        sendResponse({ ok: true, active: state.active, displayStyle: state.displayStyle });
        break;
      case "TRANSLATE_SELECTION_TEXT":
        openSelectionTranslate(msg.text || "", state.selectionRect);
        sendResponse({ ok: true });
        break;
      case "CONFIG_UPDATED":
        if (msg.config) {
          state.selectionBubbleEnabled = msg.config.selection_bubble !== false;
          if (msg.config.display_style && msg.config.display_style !== state.displayStyle) {
            toggleDisplayStyle(msg.config.display_style);
          }
        }
        sendResponse({ ok: true });
        break;
      default:
        break;
    }
  });
})();
