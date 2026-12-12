// tests/integration/verify-chatgpt-loggedout.mjs — 実際の ChatGPT (ログインなし) で、
// アイコンの位置と、アイコンでのオン/オフを確かめる
// (docs/composer-toggle.md T-18)。ログインなしの画面は入力欄の段に隙間が無いので、
// アイコンは下の段ではなく入力欄の箱の右の外側に浮かせる (D-30)。
//
// ログインなしの https://chatgpt.com/ を、拡張機能を読み込んだブラウザで開く。
// 入力欄には何も書かず、何も送信しない。ログイン後の画面は作りが違うので、
// そちらはモックの E2E (e2e-composer-toggle.mjs) と利用者の目視で確かめる。
// ログインなしの画面の作りは 2026-12-12 に変わった (下の段のある並び。アイコンは段に載る)。
// 2026-10-18 の形 (段の隙間が無く、箱の右に浮かせる) でも同じ検査が通る書き方にしてある。
//
// 外部のサイトに依存するので、通常のテスト一式には入れない。リリース前に流す。
//
// 使い方: node tests/integration/verify-chatgpt-loggedout.mjs <unpacked 拡張機能ディレクトリ> [スクリーンショットの保存先ディレクトリ]
// 終了コード: 0 = 合格 / 1 = 失敗
import { chromium } from "playwright";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const [EXT_ARG, SHOT_DIR] = process.argv.slice(2);
if (!EXT_ARG) { console.error("usage: node tests/integration/verify-chatgpt-loggedout.mjs <unpacked-dir> [screenshot-dir]"); process.exit(2); }
const EXT = path.resolve(EXT_ARG);
const HOST = 'div[data-pii-guard="composer-toggle"]';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pii-chatgpt-"));
let ctx;
let failed = false;
const check = (ok, msg) => { console.log(`  ${ok ? "✓" : "✗"} ${msg}`); if (!ok) failed = true; };

const state = (p) => p.evaluate((sel) => {
  const h = document.querySelector(sel);
  const sp = document.querySelector('span[data-pii-guard="dock"]');
  const add = document.querySelector('[data-composer-navigation-target="add-context"], button[data-composer-action]');
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
  const lay = h && h.dataset.layout ? JSON.parse(h.dataset.layout) : null;
  return {
    host: !!h, docked: h ? h.dataset.docked : null, enabled: h ? h.dataset.enabled : null,
    toggle: lay && lay.toggle, spacer: r(sp), add: r(add),
    mainBg: getComputedStyle(document.querySelector("main") || document.body).backgroundColor,
  };
}, HOST);

try {
  ctx = await chromium.launchPersistentContext(path.join(tmp, "profile"), {
    headless: false, viewport: { width: 1280, height: 800 }, locale: "ja-JP",
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, "--no-sandbox"],
  });
  const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker", { timeout: 25000 }));
  await sw.evaluate(async () => { for (let i = 0; i < 100; i++) { const s = await chrome.storage.local.get(["enabled"]); if (typeof s.enabled === "boolean") return; await new Promise((r) => setTimeout(r, 100)); } });
  await sw.evaluate(() => chrome.storage.local.set({ __pii_guard_e2e: true, enabled: true }));
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => { if (String(e).includes("pii-guard") || String(e).includes("chrome-extension://")) errs.push(String(e)); });
  await p.goto("https://chatgpt.com/", { waitUntil: "domcontentloaded", timeout: 45000 });
  await p.waitForTimeout(10000);

  console.log("アイコンの位置:");
  // ログインなしの画面は 2 通りある。旧い作り (下の段の隙間が無い CSS Grid) では入力欄の箱の右の外側に
  // 浮かせ、2026-12-12 の作り (下の段がある並び) ではボタンの列に載せる。どちらでも、入力欄の文には
  // 重ならず、サイトのボタンにも重ならないこと。浮かせる形のときは、入力欄の箱の外にあること
  let s = await state(p);
  const geo = await p.evaluate((sel) => {
    const ta = document.querySelector("#prompt-textarea, textarea#mobile-composer-prompt, div.ProseMirror");
    const f = ta && ta.closest("form");
    if (!f) return null;
    const b = f.getBoundingClientRect();
    const r = (e) => { const q = e.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)]; };
    const ov = (a, c) => !(a[0] + a[2] <= c[0] || c[0] + c[2] <= a[0] || a[1] + a[3] <= c[1] || c[1] + c[3] <= a[1]);
    const buttons = [...f.querySelectorAll("button")].map((e) => ({ label: (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 14), r: r(e) }));
    return { box: [b.left, b.top, b.width, b.height].map(Math.round), editor: r(ta), buttons };
  }, HOST);
  const box = geo && geo.box;
  const overlaps = (a, c) => !!(a && c && !(a[0] + a[2] <= c[0] || c[0] + c[2] <= a[0] || a[1] + a[3] <= c[1] || c[1] + c[3] <= a[1]));
  const hitButtons = geo ? geo.buttons.filter((x) => overlaps(s.toggle, x.r)).map((x) => x.label) : [];
  check(s.host, "アイコンが出る");
  check(s.docked === "false" ? !s.spacer : !!s.spacer, `浮かせる形 (docked=${s.docked}) なら場所取りを入れない`);
  check(s.toggle && geo && !overlaps(s.toggle, geo.editor), `入力欄の文に重ならない (toggle=${JSON.stringify(s.toggle)} 文=${JSON.stringify(geo && geo.editor)})`);
  check(hitButtons.length === 0, `サイトのボタンに重ならない (重なり: ${hitButtons.join(", ") || "なし"})`);
  // 2026-12-12 の作りでは、アイコンは箱の中の段の、文の右に載る (箱の外ではない)。文より右にあること
  check(s.toggle && geo && s.toggle[0] >= geo.editor[0] + geo.editor[2], `文より右に出る (toggle=${JSON.stringify(s.toggle)} 文=${JSON.stringify(geo && geo.editor)})`);
  check(s.toggle && box && Math.abs((s.toggle[1] + s.toggle[3] / 2) - (box[1] + box[3] / 2)) <= 20, "縦は入力欄の箱の近くにそろう");
  if (SHOT_DIR && box) {
    await p.screenshot({ path: path.join(SHOT_DIR, "chatgpt-on.png"), clip: { x: box[0] - 20, y: Math.max(0, box[1] - 60), width: box[2] + 80, height: box[3] + 80 } });
  }

  console.log("アイコンでオフにする:");
  await p.waitForTimeout(600);
  await p.mouse.click(s.toggle[0] + s.toggle[2] / 2, s.toggle[1] + s.toggle[3] / 2);
  await p.waitForTimeout(1200);
  s = await state(p);
  check(s.enabled === "false" && (await sw.evaluate(() => chrome.storage.local.get("enabled").then((x) => x.enabled))) === false, "本物のクリックでオフになる");
  if (SHOT_DIR && box) {
    await p.screenshot({ path: path.join(SHOT_DIR, "chatgpt-off.png"), clip: { x: box[0] - 20, y: Math.max(0, box[1] - 60), width: box[2] + 80, height: box[3] + 80 } });
  }
  check(errs.length === 0, `拡張機能による JS エラーなし${errs.length ? ": " + errs.slice(0, 2).join(" | ") : ""}`);
} catch (e) {
  console.error("実行エラー:", e?.message || e);
  failed = true;
} finally {
  if (ctx) await ctx.close().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? "\n✗ FAILED" : "\n✓ PASSED");
process.exit(failed ? 1 : 0);
