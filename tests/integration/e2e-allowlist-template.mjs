// tests/integration/e2e-allowlist-template.mjs — 除外リストの JSON のテンプレート (F-173-02)。
//
//   T-AT-01 除外リストの節に「テンプレートを保存」のボタンがある
//   T-AT-02 押すと JSON が落ちる。maskAllowlist は空、説明 (_説明) と例 (_例) が入っている
//   T-AT-03 落としたファイルを手を入れずに取り込んでも、除外リストは変わらない
//   T-AT-04 例を maskAllowlist に移して取り込むと、その値が除外リストに加わる (前の値も残る)
//
// 使い方: node tests/integration/e2e-allowlist-template.mjs <unpacked 拡張機能ディレクトリ>
// ブラウザはこのスクリプト自身が起動し、finally で必ず閉じる。
// 終了コード: 0 = 全検査合格 / 1 = 失敗
import { chromium } from "playwright";
import { browserMode } from "../fixtures/browser-mode.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const EXT_ARG = process.argv[2];
if (!EXT_ARG) { console.error("usage: node tests/integration/e2e-allowlist-template.mjs <unpacked-dir>"); process.exit(2); }
const EXT = path.resolve(EXT_ARG);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pii-altpl-"));
let ctx;
let failed = false;
const check = (ok, msg) => { console.log(`  ${ok ? "✓" : "✗"} ${msg}`); if (!ok) failed = true; };

try {
  ctx = await chromium.launchPersistentContext(path.join(tmp, "profile"), {
    ...browserMode(), acceptDownloads: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, "--no-sandbox"],
  });
  const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker", { timeout: 25000 }));
  const extId = new URL(sw.url()).host;
  const opt = await ctx.newPage();
  const dialogs = [];
  opt.on("dialog", (d) => { dialogs.push(d.message()); d.accept().catch(() => {}); });
  await opt.goto(`chrome-extension://${extId}/options.html`);
  await opt.evaluate(() => chrome.storage.local.set({ maskAllowlist: ["既存の語"] }));
  await opt.reload(); await opt.waitForTimeout(600);
  const stored = () => opt.evaluate(async () => (await chrome.storage.local.get("maskAllowlist")).maskAllowlist || []);

  console.log("T-AT-01 ボタン:");
  const btn = await opt.$("#template-btn");
  check(!!btn && (await btn.isVisible()), "「テンプレートを保存」のボタンが見える");
  check(!!btn && /テンプレートを保存/.test(await btn.textContent()), "ボタンの文字は「テンプレートを保存」");
  if (!btn) throw new Error("ボタンが無いので先に進めない");

  console.log("T-AT-02 落ちる JSON:");
  const [dl] = await Promise.all([opt.waitForEvent("download", { timeout: 10000 }), btn.click()]);
  const file = path.join(tmp, "template.json");
  await dl.saveAs(file);
  check(dl.suggestedFilename() === "pii-guard-allowlist-template.json", `ファイル名は pii-guard-allowlist-template.json (実際: ${dl.suggestedFilename()})`);
  let tpl = null;
  try { tpl = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { /* 下で落ちる */ }
  check(tpl !== null, "JSON として読める");
  check(Array.isArray(tpl?.maskAllowlist) && tpl.maskAllowlist.length === 0, "maskAllowlist は空の配列");
  check(typeof tpl?.["_説明"] === "string" && tpl["_説明"].includes("maskAllowlist"), "_説明 に maskAllowlist への書き方がある");
  check(Array.isArray(tpl?.["_例"]) && tpl["_例"].length >= 3 && tpl["_例"].every((v) => typeof v === "string" && v.trim()), "_例 に空でない文字列が 3 つ以上ある");

  console.log("T-AT-03 手を入れずに取り込む:");
  dialogs.length = 0;
  await opt.setInputFiles("#import-file", file); await opt.waitForTimeout(600);
  check(JSON.stringify(await stored()) === JSON.stringify(["既存の語"]), "除外リストは変わらない");
  check(dialogs.some((m) => /インポートできるエントリがありません/.test(m)), "取り込める値が無いと知らせる");

  console.log("T-AT-04 例を移して取り込む:");
  const edited = { ...tpl, maskAllowlist: tpl["_例"] };
  const file2 = path.join(tmp, "edited.json");
  fs.writeFileSync(file2, JSON.stringify(edited, null, 2));
  dialogs.length = 0;
  await opt.setInputFiles("#import-file", file2); await opt.waitForTimeout(600);
  const after = await stored();
  check(after.includes("既存の語") && tpl["_例"].every((v) => after.includes(v)), "例の値が加わり、前の値も残る");
  check(after.length === 1 + new Set(tpl["_例"]).size, `数は 1 + 例の数 (実際: ${after.length})`);
} catch (e) {
  check(false, `例外: ${e && e.message}`);
} finally {
  if (ctx) await ctx.close().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? "✗ FAILED" : "✓ PASSED");
process.exit(failed ? 1 : 0);
