// tests/e2e/sc-second-turn-171.test.mjs — 2 回目以降の送信で下書きが消えて送られない不具合 (1.7.0 から)
// (docs/release-1.7.1.md の「2 回目以降の送信で下書きが消えて送られない不具合」、T-SC-21〜T-SC-21g)
//
// T-SC-21  回答の途中に送ると、送らずに下書きを残して知らせる。ChatGPT の入力欄には書かない。回答のあとなら送れる
// T-SC-21b ChatGPT が送信を受け付けないと、下書きを残し、ChatGPT の入力欄を空に戻し、理由を動作ログに残す
// T-SC-21c 停止のボタンが送信ボタンの id を持っていても、回答の途中に停止のボタンを押さない
// T-SC-21d 送信ボタンが遅れて出ても、出るのを待って押す (合成した Enter のキーを受け付けないページでも送れる)
// T-SC-21e ログインなしの作り (送信ボタンそのものが回答の途中に「生成を中止」に替わる。2026-10-29 に実サイトで確認) でも、
//          回答の途中は送らず、停止を押さない
// T-SC-21f 実物 (2026-11-30 に記録) のように、1 通目のあと送信ボタンが見えたまま aria-disabled="true" で
//          残っても、押さずに外れるのを待って 2 通目を送る (P-SC-26)
// T-SC-21g 送信ボタンの aria-disabled="true" が外れないままでも、押さずに 1.5 秒待って Enter で送る (F-SC-26)。
//          1 通目 (ボタンが見えない) も 2 通目 (見えたまま押せない) も同じ
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, sleep } from "../fixtures/harness.mjs";

const THREAD = "/?variant=thread2026";

let h;
before(async () => { h = await launch({ storage: { enabled: true, secureComposerEnabled: true } }); });
after(async () => { if (h) await h.close(); });

async function openThread(query = "") {
  const page = await h.openChat(THREAD + query);
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame, "Secure Composer が立ち上がっていない");
  await sleep(500);
  return { page, frame };
}
const scSnap = (frame) => frame.evaluate(() => ({
  state: document.documentElement.dataset.state,
  status: document.getElementById("status").textContent,
  draft: document.getElementById("editor").value,
}));
const streaming = (page) => page.evaluate(() => window.__mock.state.streaming);
const mockEvents = (page, type) => page.evaluate((t) => window.__mock.events.filter((e) => e.type === t).map((e) => e.via || e.type), type);
async function logsOf(code) {
  const all = await h.getStorage(null);
  return Object.entries(all).filter(([k]) => k.startsWith("diagLog:")).flatMap(([, v]) => (Array.isArray(v) ? v : [])).filter((e) => e && e.code === code);
}
// 動作ログは送信の処理のあとで、待たずに書く (D-LG-10)。書かれるまで最大 3 秒待つ
async function waitLog(code, pred) {
  for (let i = 0; i < 30; i++) {
    const rows = await logsOf(code);
    if (rows.some(pred)) return rows;
    await sleep(100);
  }
  return logsOf(code);
}

test("T-SC-21 回答の途中に送ると、送らずに下書きを残して知らせる。回答のあとなら送れる", async () => {
  h.server.clear();
  h.server.mode.conversationDelayMs = 6000; // 1 つ目の回答に 6 秒かかる
  const { page, frame } = await openThread();
  await h.type(page, frame, "一つ目の質問です");
  await frame.locator("textarea").press("Enter");
  await sleep(1500);
  assert.equal(await streaming(page), true, "前提: 1 つ目の回答の途中");
  await h.type(page, frame, "二つ目の質問です");
  await frame.locator("textarea").press("Enter");
  await sleep(1500);
  const during = { sc: await scSnap(frame), native: await h.nativeText(page), sent: h.server.byKind("conversation").length };
  await page.waitForFunction(() => !window.__mock.state.streaming, null, { timeout: 10000 });
  await frame.locator("textarea").press("Enter"); // 回答が終わってから、もう一度
  await sleep(1500);
  const conv = h.server.byKind("conversation");
  const after2 = await scSnap(frame);
  const failed = await waitLog("send.failed", (e) => e.d && e.d.reason === "page-busy");
  await page.close();
  assert.equal(during.sent, 1, "回答の途中に 2 つ目が送られた");
  assert.equal(during.sc.draft, "二つ目の質問です", `回答の途中に下書きが消えた (${JSON.stringify(during)})`);
  assert.match(during.sc.status, /回答を作っている途中/, "回答の途中だと知らせていない");
  assert.equal(during.native, "", "回答の途中に ChatGPT の入力欄へ書いた");
  assert.ok(failed.some((e) => e.d && e.d.reason === "page-busy" && e.d.via === "secure-composer"), `動作ログに残っていない: ${JSON.stringify(failed)}`);
  assert.equal(conv.length, 2, `回答のあとに送れない (${JSON.stringify(after2)})`);
  assert.ok(conv[1].body.includes("二つ目の質問です"), "2 つ目の文が送られていない");
  assert.equal(after2.draft, "", "送ったあと保護入力欄が空になっていない");
});

test("T-SC-21b ChatGPT が送信を受け付けないと、下書きを残し、入力欄を空に戻し、理由を残す", async () => {
  h.server.clear();
  const { page, frame } = await openThread("&ignoreSend=1");
  await h.type(page, frame, "受け付けられない送信です");
  await frame.locator("textarea").press("Enter");
  await sleep(1000);
  const sending = await scSnap(frame);
  await frame.waitForFunction(() => /送信できなかった/.test(document.getElementById("status").textContent), null, { timeout: 9000 });
  const sc = await scSnap(frame);
  const native = await h.nativeText(page);
  const ignored = await mockEvents(page, "submit-ignored");
  const failed = await waitLog("send.failed", (e) => e.d && e.d.reason === "not-accepted");
  await page.close();
  assert.equal(h.server.byKind("conversation").length, 0, "送られた");
  assert.equal(sending.status, "送信中…", "送っている間の表示が無い");
  assert.equal(sc.draft, "受け付けられない送信です", "下書きが消えた");
  assert.equal(native, "", "ChatGPT の入力欄に文が残っている");
  assert.deepEqual(ignored, ["button"], "送信ボタンを押していない");
  assert.ok(failed.some((e) => e.d && e.d.reason === "not-accepted" && e.d.path === "button"), `動作ログに残っていない: ${JSON.stringify(failed)}`);
});

test("T-SC-21c 停止のボタンが送信ボタンの id を持っていても、回答の途中に押さない", async () => {
  h.server.clear();
  h.server.mode.conversationDelayMs = 5000;
  const { page, frame } = await openThread("&stopSharesId=1");
  await h.type(page, frame, "一つ目の質問です");
  await frame.locator("textarea").press("Enter");
  await sleep(1500);
  assert.equal(await streaming(page), true, "前提: 1 つ目の回答の途中");
  assert.equal(await page.evaluate(() => { const b = document.querySelector("#composer-submit-button"); return b && b.dataset.testid; }), "stop-button", "前提: 停止のボタンが送信ボタンの id を持つ");
  await h.type(page, frame, "二つ目の質問です");
  await frame.locator("textarea").press("Enter");
  await page.waitForFunction(() => !window.__mock.state.streaming, null, { timeout: 10000 });
  const stops = await mockEvents(page, "stop-clicked");
  const ok = await mockEvents(page, "conversation-ok");
  const sc = await scSnap(frame);
  await page.close();
  assert.equal(stops.length, 0, "停止のボタンを押した");
  assert.equal(ok.length, 1, "1 つ目の回答が最後まで流れていない");
  assert.equal(sc.draft, "二つ目の質問です", "下書きが消えた");
});

test("T-SC-21d 送信ボタンが遅れて出ても、出るのを待って押す", async () => {
  h.server.clear();
  const { page, frame } = await openThread("&lateSendButton=1");
  await h.type(page, frame, "遅れて出るボタンの確認です");
  await frame.locator("textarea").press("Enter");
  await sleep(2500);
  const conv = h.server.byKind("conversation");
  const sc = await scSnap(frame);
  const via = await mockEvents(page, "submit");
  await page.close();
  assert.equal(conv.length, 1, `送られていない (${JSON.stringify(sc)})`);
  assert.deepEqual(via, ["button"], "送信ボタンで送っていない");
  assert.equal(sc.draft, "", "送ったあと保護入力欄が空になっていない");
});

test("T-SC-21e ログインなしの作り (送信ボタンが「生成を中止」に替わる) でも、回答の途中は送らず、停止を押さない", async () => {
  h.server.clear();
  h.server.mode.conversationDelayMs = 5000;
  const page = await h.openChat("/?variant=loggedout");
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame, "Secure Composer が立ち上がっていない");
  await sleep(500);
  await h.type(page, frame, "一つ目の質問です");
  await frame.locator("textarea").press("Enter");
  await sleep(1500);
  assert.equal(await streaming(page), true, "前提: 1 つ目の回答の途中");
  assert.equal(await page.evaluate(() => document.querySelector("button[data-composer-submit]").getAttribute("aria-label")), "生成を中止", "前提: 送信ボタンが停止のボタンになっている");
  await h.type(page, frame, "二つ目の質問です");
  await frame.locator("textarea").press("Enter");
  await sleep(1000);
  const during = { sc: await scSnap(frame), native: await h.nativeText(page) };
  await page.waitForFunction(() => !window.__mock.state.streaming, null, { timeout: 10000 });
  const stops = await mockEvents(page, "stop-clicked");
  const ok = await mockEvents(page, "conversation-ok");
  await page.close();
  assert.equal(stops.length, 0, "停止のボタンを押した");
  assert.equal(ok.length, 1, "1 つ目の回答が最後まで流れていない");
  assert.equal(during.sc.draft, "二つ目の質問です", `下書きが消えた (${JSON.stringify(during)})`);
  assert.match(during.sc.status, /回答を作っている途中/, "回答の途中だと知らせていない");
  assert.equal(during.native, "", "回答の途中に ChatGPT の入力欄へ書いた");
});

test("T-SC-21f 1 通目のあと送信ボタンが aria-disabled のまま残っても、押さずに待って 2 通目を送る", async () => {
  h.server.clear();
  const page = await h.openChat("/?variant=loggedout&ariaDisabledSend=1");
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame, "Secure Composer が立ち上がっていない");
  await sleep(500);
  const okCount = () => page.evaluate(() => window.__mock.events.filter((e) => e.type === "conversation-ok").length);
  await h.type(page, frame, "一つ目の質問です");
  await frame.locator("textarea").press("Enter");
  await page.waitForFunction(() => window.__mock.events.some((e) => e.type === "conversation-ok") && !window.__mock.state.streaming, null, { timeout: 10000 });
  // 前提: 1 通目のあと、送信ボタンは見えたまま aria-disabled="true" (disabled は立たない)。実物 (2026-11-30) と同じ形
  const btn = await page.evaluate(() => {
    const b = document.querySelector("button[data-composer-submit]");
    return { aria: b.getAttribute("aria-disabled"), disabled: b.disabled, hidden: b.hidden };
  });
  await h.type(page, frame, "二つ目の質問です");
  await frame.locator("textarea").press("Enter");
  await page.waitForFunction(() => window.__mock.events.filter((e) => e.type === "conversation-ok").length >= 2, null, { timeout: 8000 }).catch(() => {});
  const ignored = await mockEvents(page, "send-click-ignored");
  const submits = await mockEvents(page, "submit");
  const ok = await okCount();
  const after2 = await scSnap(frame);
  const conv = h.server.byKind("conversation");
  const failed = await logsOf("send.failed");
  await page.close();
  assert.deepEqual(btn, { aria: "true", disabled: false, hidden: false }, "前提: 1 通目のあと、送信ボタンが見えたまま aria-disabled=\"true\" で残っていない");
  assert.equal(ignored.length, 0, `aria-disabled="true" の送信ボタンを押した (取り消された click ${ignored.length} 回、send.failed ${JSON.stringify(failed.map((e) => e.d))})`);
  assert.deepEqual(submits, ["button", "button"], "2 通とも送信ボタンで送られていない");
  assert.equal(ok, 2, "2 通目の回答が流れていない");
  assert.equal(conv.length, 2, "サーバに届いた送信が 2 通でない");
  assert.ok(conv[1].body.includes("二つ目の質問です"), "2 通目の文がサーバに届いていない");
  assert.equal(after2.draft, "", "2 通目の下書きが残っている");
});

test("T-SC-21g 送信ボタンの aria-disabled が外れないままでも、押さずに 1.5 秒待って Enter で 2 通とも送る", async () => {
  h.server.clear();
  const page = await h.openChat("/?variant=loggedout&ariaDisabledSend=1&ariaEnableMs=never");
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame, "Secure Composer が立ち上がっていない");
  await sleep(500);
  const okCount = () => page.evaluate(() => window.__mock.events.filter((e) => e.type === "conversation-ok").length);
  await h.type(page, frame, "一つ目の質問です");
  await frame.locator("textarea").press("Enter");
  await page.waitForFunction(() => window.__mock.events.some((e) => e.type === "conversation-ok") && !window.__mock.state.streaming, null, { timeout: 10000 });
  // 前提: 1 通目のあと、送信ボタンは見えたまま aria-disabled="true" (T-SC-21f と同じ形)。ここから外れない
  const btn = await page.evaluate(() => {
    const b = document.querySelector("button[data-composer-submit]");
    return { aria: b.getAttribute("aria-disabled"), disabled: b.disabled, hidden: b.hidden };
  });
  await h.type(page, frame, "二つ目の質問です");
  await frame.locator("textarea").press("Enter");
  await page.waitForFunction(() => window.__mock.events.filter((e) => e.type === "conversation-ok").length >= 2, null, { timeout: 8000 }).catch(() => {});
  const ignored = await mockEvents(page, "send-click-ignored");
  const submits = await mockEvents(page, "submit");
  const ok = await okCount();
  const after2 = await scSnap(frame);
  const conv = h.server.byKind("conversation");
  const failed = await logsOf("send.failed");
  await page.close();
  assert.deepEqual(btn, { aria: "true", disabled: false, hidden: false }, "前提: 1 通目のあと、送信ボタンが見えたまま aria-disabled=\"true\" で残っていない");
  assert.equal(ignored.length, 0, `aria-disabled="true" の送信ボタンを押した (取り消された click ${ignored.length} 回)`);
  assert.deepEqual(submits, ["enter", "enter"], "押せる送信ボタンが無いのに、2 通とも Enter で送られていない");
  assert.equal(ok, 2, `2 通目の回答が流れていない (send.failed ${JSON.stringify(failed.map((e) => e.d))})`);
  assert.equal(conv.length, 2, "サーバに届いた送信が 2 通でない");
  assert.ok(conv[0].body.includes("一つ目の質問です"), "1 通目の文がサーバに届いていない");
  assert.ok(conv[1].body.includes("二つ目の質問です"), "2 通目の文がサーバに届いていない");
  assert.equal(after2.draft, "", "2 通目の下書きが残っている");
});
