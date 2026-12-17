// tests/e2e/sc-ime-path-173.test.mjs — 保護入力欄のフォーカスの道と、送信後の打ち先 (1.7.3)
//
// IME の変換は headless では測れないので、変換の型を決める「フォーカスがどの要素をどう通るか」を状態遷移で当てる。
// Windows の IME は、フォーカスされた編集要素の言語で変換の型を決める。iframe へ直行すると型が決まらず、
// 変換できなくなる (1.7.1 の実測と同じ筋)。JSTQB の状態遷移の観点: 状態 (どこにフォーカスがあるか) × 事象 → 次の状態。
//
// T-IM-01 利用者が入力欄を押す (page の編集要素にフォーカス) → page の編集要素を経て、iframe に移る
// T-IM-02 送信して ChatGPT が入力欄を作り直す → 新しい入力欄 (page の編集要素) を経て、iframe に移る
// T-IM-03 上の遷移の直後に、クリックせずに打った文字はどちらにも 1 か所だけ入る (誤爆しない)
// T-IM-04 既に iframe にあるときに、要らない付け替えをしない (同じ要素にフォーカスを呼び直さない)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, sleep } from "../fixtures/harness.mjs";

const NATIVE = '#composer-root div.ProseMirror[contenteditable="true"], #composer-root form textarea';

let h;
before(async () => { h = await launch({ storage: { enabled: true, secureComposerEnabled: true, __pii_guard_e2e: true } }); });
after(async () => { if (h) await h.close(); });

const traceOn = (page) => page.evaluate(() => {
  window.__tr = [];
  document.addEventListener("focusin", (e) => {
    window.__tr.push(e.target.tagName + (e.target.isContentEditable || e.target.tagName === "TEXTAREA" ? ":edit" : "") + (e.target === document.documentElement ? "" : ""));
  }, true);
});
const trace = (page) => page.evaluate(() => window.__tr.slice());

test("T-IM-01 入力欄を押すと、page の編集要素を経て iframe に移る", async () => {
  const page = await h.openChat("/?variant=thread2026");
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame);
  await sleep(1200);
  await traceOn(page);
  await page.locator(NATIVE).first().focus(); // 利用者ではなくページが入力欄にフォーカスした事象
  await sleep(400);
  const t = await trace(page);
  const edit = t.findIndex((x) => x.endsWith(":edit"));
  const ifr = t.indexOf("IFRAME");
  assert.ok(edit >= 0, `page の編集要素の focusin が無い (${JSON.stringify(t)})`);
  assert.ok(ifr > edit, `編集要素より先に iframe へ移った (直行。${JSON.stringify(t)})`);
  await page.close();
});

test("T-IM-02 / T-IM-03 送信で入力欄が作り直されたあとも、編集要素を経て、続けて打った文字は 1 か所だけ", async () => {
  const page = await h.openChat("/?variant=thread2026&navOnSend=1");
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame);
  await sleep(900);
  await h.type(page, frame, "山田太郎 090-1234-5678 の件");
  await traceOn(page);
  await h.enter(page, frame);
  await sleep(2600); // 送る → 文章が流れる → 入力欄の作り直しとフォーカス
  const t = await trace(page);
  const edit = t.findIndex((x) => x.endsWith(":edit"));
  const ifr = t.indexOf("IFRAME");
  assert.ok(edit >= 0 && ifr > edit, `作り直しのあと、編集要素を経ずに iframe へ移った (${JSON.stringify(t)})`);
  assert.ok((await frame.evaluate(() => document.documentElement.dataset.state)) === "SECURE_READY", "保護入力欄が送信の後で戻っていない");
  // クリックせずに打つ → 保護入力欄にだけ入る
  await page.keyboard.type("つづき", { delay: 25 });
  await sleep(500);
  assert.ok((await frame.evaluate(() => document.getElementById("editor").value)).endsWith("つづき"), "続けて打った文字が保護入力欄に入っていない");
  assert.equal(await h.nativeText(page), "", "ChatGPT の入力欄にも文字が入った (二重)");
  await page.close();
});

test("T-IM-04 既に保護入力欄にあるときは、同じ要素への付け替えを重ねない", async () => {
  const page = await h.openChat("/?variant=thread2026");
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame);
  await sleep(1000);
  await frame.locator("textarea").click();
  await sleep(300);
  await traceOn(page);
  // ページが ChatGPT の入力欄にフォーカスした事象を起こす (focusin が redirect を呼ぶ)
  await page.evaluate((sel) => document.querySelector(sel).dispatchEvent(new FocusEvent("focusin", { bubbles: true })), NATIVE);
  await sleep(400);
  const t = await trace(page);
  const iframes = t.filter((x) => x === "IFRAME").length;
  assert.ok(iframes <= 2, `同じ付け替えが重なった (iframe への focus ${iframes} 回: ${JSON.stringify(t)})`);
  await page.close();
});
