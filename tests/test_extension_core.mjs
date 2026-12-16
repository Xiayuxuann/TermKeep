import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { findMatches, mergeActiveEntries } from "../extension/core/glossary.js";
import { annotateSegments, detectDirection, protectText, restorePlainText } from "../extension/core/protector.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const builtin = JSON.parse(
  fs.readFileSync(path.join(rootDir, "extension", "data", "builtin_glossary.json"), "utf8")
);

test("manifest.json is valid MV3 with required files present", () => {
  const manifestPath = path.join(rootDir, "extension", "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(fs.existsSync(path.join(rootDir, "extension", manifest.background.service_worker)));
  assert.ok(fs.existsSync(path.join(rootDir, "extension", manifest.action.default_popup)));
  assert.ok(fs.existsSync(path.join(rootDir, "extension", manifest.options_page)));
  for (const cs of manifest.content_scripts) {
    for (const js of cs.js) assert.ok(fs.existsSync(path.join(rootDir, "extension", js)));
    for (const css of cs.css) assert.ok(fs.existsSync(path.join(rootDir, "extension", css)));
  }
});

test("detectDirection identifies EN->ZH and ZH->EN accurately", () => {
  assert.deepEqual(detectDirection("GitHub Copilot helps developers."), { src: "en", tgt: "zh" });
  assert.deepEqual(detectDirection("我用 Ollama 跑 DeepSeek-R1 和 Cursor。"), { src: "zh", tgt: "en" });
});

test("glossary matches longest terms, version suffixes, and skips substrings/stopwords", () => {
  const active = mergeActiveEntries(builtin, []);
  const text = "GitHub Copilot, DeepSeek-R1, FastAPI and Docker help digital teams build rapid FREE APIs.";
  const matches = findMatches(text, active, { heuristic: true });
  const terms = matches.map((m) => m.matchedText);

  assert.ok(terms.includes("GitHub Copilot"));
  assert.ok(terms.includes("DeepSeek-R1"));
  assert.ok(terms.includes("FastAPI"));
  assert.ok(terms.includes("Docker"));
  assert.ok(!terms.includes("Git"));
  assert.ok(!terms.includes("FREE"));
});

test("protectText, restorePlainText, and annotateSegments roundtrip cleanly", () => {
  const active = mergeActiveEntries(builtin, []);
  const text = "Copilot uses Transformer and RAG.";
  const matches = findMatches(text, active, { heuristic: true });
  const payload = protectText(text, matches);

  assert.ok(!payload.plainMasked.includes("Copilot"));
  const fakeTranslated = payload.plainMasked.replace("uses", "使用").replace("and", "和");
  const restored = restorePlainText(fakeTranslated, payload.placeholders);

  assert.equal(restored, "Copilot 使用 Transformer 和 RAG.");
  const { segments, terms } = annotateSegments(
    restored,
    matches.map((m) => m.entry)
  );
  assert.deepEqual(
    segments.filter((s) => s.type === "term").map((s) => s.text),
    ["Copilot", "Transformer", "RAG"]
  );
  assert.equal(terms.length, 3);
});

test("inline code extraTerms protect commands like npm install with highest priority", () => {
  const active = mergeActiveEntries(builtin, []);
  const codeEntry = {
    term: "npm install",
    category: "行内代码",
    explanation_zh: "行内代码片段",
    explanation_en: "Inline code snippet",
    source: "code",
    enabled: true,
  };
  const combined = [codeEntry, ...active].sort((a, b) => b.term.length - a.term.length);
  const text = "Run npm install to add FastAPI and Windsurf plugins.";
  const matches = findMatches(text, combined, { heuristic: true });
  const terms = matches.map((m) => m.matchedText);
  assert.ok(terms.includes("npm install"));
  assert.ok(terms.includes("FastAPI"));
  assert.ok(terms.includes("Windsurf"));

  const payload = protectText(text, matches);
  assert.ok(!payload.plainMasked.includes("npm install"));
  const restored = restorePlainText(payload.plainMasked, payload.placeholders);
  const { segments } = annotateSegments(restored, matches.map((m) => m.entry));
  const codeSeg = segments.find((s) => s.type === "term" && s.text === "npm install");
  assert.equal(codeSeg?.meta?.source, "code");
});

test("shared built-in glossary is synced between desktop and extension with 180+ entries", () => {
  const desktopRaw = fs.readFileSync(path.join(rootDir, "data", "builtin_glossary.json"), "utf8");
  const extRaw = fs.readFileSync(path.join(rootDir, "extension", "data", "builtin_glossary.json"), "utf8");
  assert.equal(desktopRaw, extRaw);
  assert.ok(builtin.length >= 180, `Expected >= 180 glossary terms, got ${builtin.length}`);
});

test("all extension scripts parse cleanly without syntax errors", async () => {
  const { execFileSync } = await import("node:child_process");
  const scripts = [
    "extension/core/config.js",
    "extension/core/glossary.js",
    "extension/core/protector.js",
    "extension/background/service_worker.js",
    "extension/content/content.js",
    "extension/popup/popup.js",
    "extension/options/options.js",
  ];
  for (const rel of scripts) {
    execFileSync(process.execPath, ["--check", path.join(rootDir, rel)], { stdio: "pipe" });
  }
});
