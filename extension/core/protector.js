import { compileTermRegex, escapeRegex } from "./glossary.js";

const CJK_RE = /[\u4e00-\u9fff]/g;
const LATIN_RE = /[A-Za-z]/g;

export function detectDirection(text, preference = "auto") {
  if (preference === "en2zh") return { src: "en", tgt: "zh" };
  if (preference === "zh2en") return { src: "zh", tgt: "en" };

  const cjkCount = (text.match(CJK_RE) || []).length;
  const latinCount = (text.match(LATIN_RE) || []).length;

  // Chinese tech sentences often contain multiple English proper nouns; 3+ CJK chars indicates Chinese.
  if (cjkCount >= 3 || (cjkCount > 0 && cjkCount * 3 >= latinCount)) {
    return { src: "zh", tgt: "en" };
  }
  return { src: "en", tgt: "zh" };
}

export function protectText(text, matches) {
  if (!matches || matches.length === 0) {
    return { plainMasked: text, placeholders: new Map(), matches: [] };
  }

  const parts = [];
  const placeholders = new Map();
  let cursor = 0;

  matches.forEach((match, idx) => {
    parts.push(text.slice(cursor, match.start));
    const token = `TK${9000 + idx}X`;
    placeholders.set(token, match);
    parts.push(token);
    cursor = match.end;
  });

  parts.push(text.slice(cursor));
  return { plainMasked: parts.join(""), placeholders, matches };
}

export function restorePlainText(translated, placeholders) {
  let result = translated || "";
  for (const [token, match] of placeholders.entries()) {
    const strictRe = new RegExp(`\\b${escapeRegex(token)}\\b`, "gi");
    if (strictRe.test(result)) {
      result = result.replace(strictRe, () => match.matchedText);
    } else {
      const looseRe = new RegExp(escapeRegex(token), "gi");
      result = result.replace(looseRe, () => match.matchedText);
    }
  }
  return result;
}

export function annotateSegments(translatedText, termEntries) {
  if (!translatedText) return { segments: [], terms: [] };

  const priority = { code: 0, custom: 1, ai: 2, builtin: 3, heuristic: 4 };
  const byKey = new Map();

  for (const entry of termEntries || []) {
    if (!entry || !entry.term) continue;
    const key = entry.term.trim().toLowerCase();
    if (!key) continue;
    const existing = byKey.get(key);
    if (!existing || (priority[entry.source] ?? 9) < (priority[existing.source] ?? 9)) {
      byKey.set(key, entry);
    } else if (!existing.explanation_zh && entry.explanation_zh) {
      byKey.set(key, entry);
    }
  }

  const ordered = Array.from(byKey.values()).sort((a, b) => b.term.length - a.term.length);
  const occupied = [];
  const spans = [];
  const overlaps = (s, e) => occupied.some(([os, oe]) => s < oe && e > os);

  for (const entry of ordered) {
    const re = compileTermRegex(entry.term);
    let m;
    while ((m = re.exec(translatedText)) !== null) {
      const s = m.index;
      const e = s + m[0].length;
      if (!overlaps(s, e)) {
        occupied.push([s, e]);
        spans.push({ start: s, end: e, text: m[0], entry });
      }
      if (m[0].length === 0) re.lastIndex += 1;
    }
  }

  spans.sort((a, b) => a.start - b.start);

  const segments = [];
  const usedMap = new Map();
  let cursor = 0;

  for (const sp of spans) {
    if (sp.start > cursor) {
      segments.push({ type: "text", text: translatedText.slice(cursor, sp.start) });
    }
    segments.push({ type: "term", text: sp.text, meta: sp.entry });
    const key = sp.entry.term.toLowerCase();
    if (!usedMap.has(key)) {
      usedMap.set(key, sp.entry);
    }
    cursor = sp.end;
  }

  if (cursor < translatedText.length) {
    segments.push({ type: "text", text: translatedText.slice(cursor) });
  }

  return { segments, terms: Array.from(usedMap.values()) };
}
