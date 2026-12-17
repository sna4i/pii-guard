// tests/integration/e2e-disclaimer.mjs — 画面の注意書き (F-173-05)。
//
//   T-DC-01 設定画面: 「設定」のタブでも「ログ」のタブでも、注意書きが見える
//   T-DC-02 ポップアップ: 注意書きが見える
//
// 使い方: node tests/integration/e2e-disclaimer.mjs <unpacked 拡張機能ディレクトリ>
// 終了コード: 0 = 全検査合格 / 1 = 失敗
import { chromium } from "playwright";
import { browserMode } from "../fixtures/browser-mode.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const EXT_ARG = process.argv[2];
if (!EXT_ARG) { console.error("usage: node tests/integration/e2e-disclaimer.mjs <unpacked-dir>"); process.exit(2); }
const EXT = path.resolve(EXT_ARG);
const PHRASE = "すべての個人情報を見つけられるわけではありません";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pii-disc-"));
let ctx;
let failed = false;
const check = (ok, msg) => { console.log(`  ${ok ? "✓" : "✗"} ${msg}`); if (!ok) failed = true; };
const visibleWith = async (page) => {
  const el = await page.$("#disclaimer");
  return !!el && (await el.isVisible()) && (await el.textContent()).includes(PHRASE);
};

try {
  ctx = await chromium.launchPersistentContext(path.join(tmp, "profile"), {
    ...browserMode(), args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, "--no-sandbox"],
  });
  const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker", { timeout: 25000 }));
  const extId = new URL(sw.url()).host;

  console.log("T-DC-01 設定画面:");
  const opt = await ctx.newPage();
  await opt.goto(`chrome-extension://${extId}/options.html`); await opt.waitForTimeout(600);
  check(await visibleWith(opt), "「設定」のタブで注意書きが見える");
  await opt.click("#tabbtn-log"); await opt.waitForTimeout(400);
  check(await visibleWith(opt), "「ログ」のタブでも注意書きが見える");

  console.log("T-DC-02 ポップアップ:");
  const pop = await ctx.newPage();
  await pop.goto(`chrome-extension://${extId}/popup.html`); await pop.waitForTimeout(600);
  check(await visibleWith(pop), "ポップアップで注意書きが見える");
} catch (e) {
  check(false, `例外: ${e && e.message}`);
} finally {
  if (ctx) await ctx.close().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? "✗ FAILED" : "✓ PASSED");
process.exit(failed ? 1 : 0);
