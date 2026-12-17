#!/usr/bin/env node
// browser-extension/engine/page-engine.js (ページの世界で使うエンジン) を、engine/*.js からまとめて作る (D-CH-03)。
//
// Chrome は、同じファイルを world: "MAIN" とふつうの content script の両方に並べても、1 つのフレームに 1 回しか
// 読み込まない (2026-12-17 に確認)。両方の世界にエンジンが要るので、ページの世界には別名のこの 1 枚を読ませる。
// engine/*.js を変えたら作り直す。古いままなら tests/store/manifest-scripts.test.mjs (T-MF-05) が落ちる。
//
//   node scripts/build-page-engine.mjs          作り直す
//   node scripts/build-page-engine.mjs --check  今のファイルが最新か確かめる (違えば終了コード 1)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../browser-extension/engine");
// 読み込む順。patterns.js は dictionaries.js のあと、bundle.js は最後 (そろったことを確かめて ready を立てる)
export const PARTS = ["dictionaries", "patterns", "classification", "severity", "categories", "aggregate", "force-mask", "blocklist",
  "user-force-mask", "onnx-detector", "confidential", "surrogates", "llm-prompts", "engine", "bundle"];
export const OUT = path.join(DIR, "page-engine.js");
export function build() {
  const head = "// 自動で作ったファイル。直接は変えない。元は engine/*.js、作り方は scripts/build-page-engine.mjs\n\"use strict\";\n";
  return head + PARTS.map((n) => `\n// ---- engine/${n}.js ----\n;${fs.readFileSync(path.join(DIR, `${n}.js`), "utf8").trimEnd()}\n`).join("");
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const next = build();
  if (process.argv.includes("--check")) {
    const ok = fs.existsSync(OUT) && fs.readFileSync(OUT, "utf8") === next;
    console.log(ok ? "page-engine.js は最新" : "page-engine.js が古い。node scripts/build-page-engine.mjs を実行して");
    process.exit(ok ? 0 : 1);
  }
  fs.writeFileSync(OUT, next);
  console.log(`✓ ${path.relative(process.cwd(), OUT)} (${next.length} 字)`);
}
