// tests/integration/e2e-llm-recommend-light.mjs — Ollama の推奨の表の超軽量の候補 (F-173-06)。
//
//   T-RL-01 qwen2.5:0.5b・qwen3:0.6b・gemma3:1b が「超軽量」の札つきで表に出る
//   T-RL-02 VRAM を測っていない候補は、VRAM の数を出さず「CPU 向け」と出す (「undefined」を出さない)
//   T-RL-03 超軽量の候補は、今の最小 (qwen3:1.7b) より上に、軽い順に並ぶ
//
// 使い方: node tests/integration/e2e-llm-recommend-light.mjs <unpacked 拡張機能ディレクトリ>
import { chromium } from "playwright";
import { browserMode } from "../fixtures/browser-mode.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const EXT_ARG = process.argv[2];
if (!EXT_ARG) { console.error("usage: node tests/integration/e2e-llm-recommend-light.mjs <unpacked-dir>"); process.exit(2); }
const EXT = path.resolve(EXT_ARG);
const LIGHT = ["qwen2.5:0.5b", "qwen3:0.6b", "gemma3:1b"];

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pii-rl-"));
let ctx;
let failed = false;
const check = (ok, msg) => { console.log(`  ${ok ? "✓" : "✗"} ${msg}`); if (!ok) failed = true; };

try {
  ctx = await chromium.launchPersistentContext(path.join(tmp, "profile"), {
    ...browserMode(), args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, "--no-sandbox"],
  });
  const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker", { timeout: 25000 }));
  const extId = new URL(sw.url()).host;
  const opt = await ctx.newPage();
  await opt.goto(`chrome-extension://${extId}/options.html`); await opt.waitForTimeout(1200);
  // 表は Ollama との接続の確認に通ったあとで描かれる。ここでは Ollama を立てず、表を描く関数を直接呼ぶ (入っているモデルは 0)
  await opt.evaluate(() => renderRecommendList([]));
  const rows = await opt.evaluate(() => [...document.querySelectorAll("#llm-recommend-list .llm-recommend-item")].map((r) => ({
    model: r.dataset.model,
    size: r.querySelector(".llm-recommend-size")?.textContent || "",
    badge: r.querySelector(".llm-recommend-badge")?.textContent || "",
  })));
  const by = Object.fromEntries(rows.map((r) => [r.model, r]));

  console.log("T-RL-01 超軽量の候補:");
  for (const m of LIGHT) check(by[m]?.badge === "超軽量", `${m} が「超軽量」の札で出る (実際: ${by[m]?.badge ?? "無い"})`);

  console.log("T-RL-02 大きさの欄:");
  for (const m of LIGHT) check(/CPU 向け/.test(by[m]?.size || "") && !/VRAM/.test(by[m]?.size || ""), `${m} は「CPU 向け」と出し、VRAM の数を出さない (実際: ${by[m]?.size ?? "無い"})`);
  check(rows.every((r) => !/undefined/.test(r.size)), "どの行にも undefined が出ない");
  check(/VRAM/.test(by["qwen3:1.7b"]?.size || ""), "測ってある候補 (qwen3:1.7b) は今までどおり VRAM を出す");

  console.log("T-RL-03 並び:");
  const order = rows.map((r) => r.model);
  check(JSON.stringify(order.slice(0, 4)) === JSON.stringify([...LIGHT, "qwen3:1.7b"]), `先頭は ${[...LIGHT, "qwen3:1.7b"].join(" → ")} (実際: ${order.slice(0, 4).join(" → ")})`);
} catch (e) {
  check(false, `例外: ${e && e.message}`);
} finally {
  if (ctx) await ctx.close().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? "✗ FAILED" : "✓ PASSED");
process.exit(failed ? 1 : 0);
