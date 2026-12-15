// Proper-noun glossary matcher & heuristic detector (mirrors core/glossary.py)

export const COMMON_UPPER_STOPWORDS = new Set([
  "A", "I", "AM", "AN", "AS", "AT", "BE", "BY", "DO", "GO", "HE", "IF", "IN", "IS", "IT",
  "ME", "MY", "NO", "OF", "ON", "OR", "SO", "TO", "UP", "US", "WE",
  "ALL", "AND", "ANY", "ARE", "BAD", "BIG", "BUT", "CAN", "DAY", "DID", "END", "FAR",
  "FEW", "FOR", "GET", "GOT", "HAD", "HAS", "HER", "HIM", "HIS", "HOW", "ITS", "LET",
  "LOW", "MAN", "MAP", "MAY", "NEW", "NOT", "NOW", "OFF", "OLD", "ONE", "OUR", "OUT",
  "OWN", "PAY", "PRO", "PUT", "RAN", "RAW", "RED", "RUN", "SAW", "SAY", "SEE", "SET",
  "SHE", "THE", "TOO", "TOP", "TRY", "TWO", "USE", "WAY", "WHO", "WHY", "WIN", "YES",
  "YET", "YOU",
  "ALSO", "AUTO", "BACK", "BEST", "BOTH", "CALL", "CODE", "COME", "COPY", "DATA",
  "DOES", "DONE", "DOWN", "EACH", "EASY", "EDIT", "ELSE", "EVEN", "EVER", "FAST",
  "FILE", "FIND", "FINE", "FREE", "FROM", "FULL", "GIVE", "GOOD", "HAVE", "HELP",
  "HERE", "HIGH", "HOME", "INFO", "INTO", "JUST", "KEEP", "KNOW", "LAST", "LEFT",
  "LESS", "LIKE", "LINE", "LINK", "LIST", "LIVE", "LOAD", "LONG", "LOOK", "MADE",
  "MAKE", "MANY", "MENU", "MODE", "MORE", "MOST", "MOVE", "MUCH", "MUST", "NAME",
  "NEED", "NEXT", "NONE", "NOTE", "ONLY", "OPEN", "OVER", "PAGE", "PART", "PASS",
  "PATH", "PLAY", "PLUS", "POST", "PULL", "PUSH", "READ", "REAL", "RUNS", "SAFE",
  "SAID", "SAME", "SAVE", "SEND", "SHOW", "SIDE", "SIZE", "SOME", "SOON", "STOP",
  "SUCH", "SURE", "TAKE", "TALK", "TASK", "TEAM", "TELL", "TERM", "TEST", "TEXT",
  "THAN", "THAT", "THEM", "THEN", "THEY", "THIS", "TIME", "TIPS", "TOOL", "TRUE",
  "TURN", "TYPE", "UNIT", "USER", "USES", "VERY", "VIEW", "WAIT", "WANT", "WARN",
  "WEEK", "WELL", "WERE", "WHAT", "WHEN", "WILL", "WITH", "WORD", "WORK", "YEAR",
  "YOUR", "ZERO",
  "ABOUT", "AFTER", "AGAIN", "BUILD", "CHECK", "CLEAN", "CLICK", "CLOSE", "ERROR",
  "FIRST", "FIXED", "FOUND", "GREAT", "HELLO", "IMAGE", "INDEX", "INPUT", "ISSUE",
  "LABEL", "LEARN", "LOCAL", "LOGIN", "MATCH", "MODEL", "NEVER", "NOTES", "ORDER",
  "OTHER", "PANEL", "PATCH", "PAUSE", "PLACE", "PLAIN", "POINT", "POWER", "PRESS",
  "PRINT", "QUERY", "QUICK", "QUOTE", "RANGE", "READY", "REPLY", "RESET", "RIGHT",
  "ROUTE", "RULES", "SCALE", "SCOPE", "SCORE", "SETUP", "SHARE", "SHIFT", "SHORT",
  "SHOWN", "SINCE", "SLIDE", "SMALL", "SMART", "SOLID", "SOLVE", "SOUND", "SPACE",
  "SPEED", "SPLIT", "STACK", "STAGE", "START", "STATE", "STATS", "STILL", "STORE",
  "STYLE", "SUPER", "TABLE", "THANK", "THEIR", "THERE", "THESE", "THING", "THINK",
  "THIRD", "THOSE", "THREE", "TITLE", "TODAY", "TOKEN", "TOOLS", "TOTAL", "TOUCH",
  "TRACK", "TRAIN", "TREND", "TRUST", "TRUTH", "UNDER", "UNION", "UNITY", "UNTIL",
  "UPPER", "USAGE", "USERS", "USING", "USUAL", "VALID", "VALUE", "VIDEO", "VISIT",
  "VOICE", "WATCH", "WATER", "WHERE", "WHICH", "WHILE", "WHITE", "WHOLE", "WHOSE",
  "WIDTH", "WORDS", "WORKS", "WORLD", "WORTH", "WOULD", "WRITE", "WRONG", "WROTE",
]);

// Dotted tech names, CamelCase/mixed-case brands, versioned model tags, ALLCAPS acronyms
const HEURISTIC_RE =
  /(?<![A-Za-z0-9_])((?:[A-Za-z][A-Za-z0-9]*\.(?:js|ts|py|io|ai|net|NET|dev|app|css|rs))|(?:[A-Z][a-z]+[A-Z][A-Za-z0-9]*)|(?:[a-z]+[A-Z][A-Za-z0-9]*)|(?:[A-Z]{2,}[a-z]+[A-Za-z0-9]*)|(?:[A-Z][A-Za-z0-9]*-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)|(?:[A-Z]{2,6}(?:\d[A-Za-z0-9]*)?))(?![A-Za-z0-9_])/g;

const VERSION_SUFFIX_RE = /^(?:-[A-Za-z0-9.]+)+/;

export function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function isAsciiWord(str) {
  if (!str) return false;
  for (let i = 0; i < str.length; i += 1) {
    if (str.charCodeAt(i) >= 128) return false;
  }
  return true;
}

export function compileTermRegex(term) {
  const escaped = escapeRegex(term);
  if (isAsciiWord(term)) {
    const prefix = /^[A-Za-z0-9_]/.test(term) ? "(?<![A-Za-z0-9_])" : "";
    const suffix = /[A-Za-z0-9_]$/.test(term) ? "(?![A-Za-z0-9_])" : "";
    const isShortUpper = term.length <= 3 && term === term.toUpperCase() && /[A-Z]/.test(term);
    return new RegExp(`${prefix}${escaped}${suffix}`, isShortUpper ? "g" : "gi");
  }
  return new RegExp(escaped, "g");
}

export function mergeActiveEntries(builtinList, customList, disabledBuiltinTerms = []) {
  const disabled = new Set((disabledBuiltinTerms || []).map((t) => String(t).toLowerCase()));
  const merged = new Map();

  for (const item of builtinList || []) {
    if (!item || !item.term) continue;
    const key = item.term.toLowerCase();
    if (!disabled.has(key)) {
      merged.set(key, {
        term: item.term,
        category: item.category || "专有名词",
        explanation_zh: item.explanation_zh || "",
        explanation_en: item.explanation_en || "",
        source: "builtin",
        enabled: true,
      });
    }
  }

  for (const item of customList || []) {
    if (!item || !item.term) continue;
    const key = item.term.toLowerCase();
    if (item.enabled !== false) {
      merged.set(key, {
        term: item.term,
        category: item.category || "自定义",
        explanation_zh: item.explanation_zh || "",
        explanation_en: item.explanation_en || "",
        source: "custom",
        enabled: true,
      });
    } else {
      merged.delete(key);
    }
  }

  return Array.from(merged.values()).sort((a, b) => b.term.length - a.term.length);
}

export function findMatches(text, activeEntries, options = {}) {
  const { heuristic = true, disabledBuiltinTerms = [] } = options;
  if (!text) return [];

  const occupied = [];
  const matches = [];
  const disabledSet = new Set((disabledBuiltinTerms || []).map((t) => String(t).toLowerCase()));

  const overlaps = (s, e) => occupied.some(([os, oe]) => s < oe && e > os);

  // 1. Glossary matches (longest first + attached version suffix like DeepSeek-R1)
  for (const entry of activeEntries) {
    const re = compileTermRegex(entry.term);
    let m;
    while ((m = re.exec(text)) !== null) {
      const s = m.index;
      let e = s + m[0].length;
      let matchedText = m[0];
      let matchedEntry = entry;

      if (isAsciiWord(entry.term) && e < text.length && text[e] === "-") {
        const tailMatch = VERSION_SUFFIX_RE.exec(text.slice(e));
        if (tailMatch) {
          const suffix = tailMatch[0];
          if (/[0-9A-Z]/.test(suffix)) {
            e += suffix.length;
            matchedText = text.slice(s, e);
            matchedEntry = { ...entry, term: matchedText };
          }
        }
      }

      if (!overlaps(s, e)) {
        occupied.push([s, e]);
        matches.push({ start: s, end: e, matchedText, entry: matchedEntry });
      }
      if (m[0].length === 0) re.lastIndex += 1;
    }
  }

  // 2. Heuristic detection for uncatalogued proper nouns / CamelCase / acronyms
  if (heuristic) {
    HEURISTIC_RE.lastIndex = 0;
    let m;
    while ((m = HEURISTIC_RE.exec(text)) !== null) {
      const token = m[1];
      const s = m.index;
      const e = s + token.length;
      if (overlaps(s, e)) continue;
      if (disabledSet.has(token.toLowerCase())) continue;
      if (token === token.toUpperCase() && COMMON_UPPER_STOPWORDS.has(token)) continue;
      if (token.length < 2 || /^\d+$/.test(token)) continue;
      if (token.includes("-") && !/[A-Z0-9]/.test(token.slice(1))) continue;

      occupied.push([s, e]);
      matches.push({
        start: s,
        end: e,
        matchedText: token,
        entry: {
          term: token,
          category: "智能识别",
          explanation_zh:
            "智能规则识别的专有名词或技术缩写，已保留原文避免误译。可在卡片中一键添加到自定义词库并补充释义。",
          explanation_en:
            "Heuristically detected proper noun or technical term preserved as-is. Save it to your custom glossary to add a custom explanation.",
          source: "heuristic",
          enabled: true,
        },
      });
    }
  }

  matches.sort((a, b) => a.start - b.start);
  return matches;
}
