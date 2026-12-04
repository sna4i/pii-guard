// tests/e2e/sc-paste-text-contract-172.test.mjs — RED-C contract: 文字だけの paste の契約 (P-SC-29)
//
// 現行: frame の paste handler は clipboardData.files が無ければ早期 return (secure-composer.js L409-410)。
// 実機の paste は browser の default insert に頼るが、headless では synthetic paste の default insert が走らない
// (memory: headless-measurement-limits)。だから契約は「handler が明示的に editor へ insert する」形で書く。
// 実機 paste の default insert はこの test で覆盖しない (実機確認は fix pass 後の 1 手順として別に残す)。
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, makeCanary, piiText, MASKED_BY_ENGINE, sleep } from "../fixtures/harness.mjs";

let h;
before(async () => { h = await launch({ storage: { enabled: true, secureComposerEnabled: true, __pii_guard_e2e: true } }); });
after(async () => { if (h) await h.close(); });

async function openReady() {
  const page = await h.openChat("/?variant=thread2026");
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame, "Secure Composer が立ち上がっていない");
  await sleep(1500); // 添付の見張りとエンジンの立ち上がり
  // page 側の message を記録する (frame からの message が通っていないかを見る)
  await page.evaluate(() => {
    window.__seenMessages = [];
    window.addEventListener("message", (e) => {
      let s = "";
      try { s = JSON.stringify(e.data); } catch (_) { s = String(e.data); }
      window.__seenMessages.push(s.slice(0, 2000));
    }, true);
  });
  return { page, frame };
}

test("RED-C contract: 文字だけの paste は handler が editor に明示的に insert し、page へ message で渡さない", async () => {
  await h.setStorage({ enabled: true });
  h.server.clear();
  const { page, frame } = await openReady();
  const canary = makeCanary("PASTETEXT");
  const pii = piiText(canary); // PII 形の canary (架空値)。engine の検出を通ったかを見るため、打字経路とは別の道で貼る

  // 対照 (0 を空振りにしない): page の listener が frame からの message を読めることを先に確かめる。
  // ここは harness の probe で、製品の道ではない — listener が生きていないと「通っていない 0」は空振り。
  const probeMarker = makeCanary("PROBE"); // canary と別の印 (同じ印だと probe 自身が message に写って false positive になる)
  const probe = await frame.evaluate((t) => {
    window.parent.postMessage({ __probe: t }, "*");
    return true;
  }, probeMarker);
  await sleep(200);
  const seenProbe = await page.evaluate(() => window.__seenMessages.filter((s) => s.includes("PROBE")).length);
  assert.ok(probe && seenProbe >= 1, "対照が効いていない (page の listener が message を読んでいない)");

  const r = await frame.evaluate((text) => {
    const ed = document.getElementById("editor");
    ed.focus();
    const dt = new DataTransfer();
    dt.setData("text/plain", text);
    const e = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    ed.dispatchEvent(e);
    return { prevented: e.defaultPrevented, value: ed.value, files: dt.files.length, types: Array.from(dt.types) };
  }, pii);
  await sleep(300);
  const seen = await page.evaluate(() => window.__seenMessages);
  assert.ok(r.prevented, "handler が paste を処理していない (files が無いと早期 return、default insert に投げる)");
  assert.ok(r.value.includes(canary), "editor に insert されていない");
  assert.ok(seen.every((s) => !s.includes(canary)), "page 側の message に貼った中身が通った");
  assert.ok(seen.length > 0, "page の listener に message が 1 件も届いていない (分母 0)");

  // 穴 2: paste で入った文が engine の検出を通ってから送られること。engine 123/123 は打字経路の test、paste 経路は別物。
  // 検出を通った証拠は 2 つ: PII 形の文なので確認が出る / 送られた本文に生の個人情報が無い。
  await h.waitScActive(page);
  await h.enterNoConfirm(page, frame);   // harness の既定の道 (frame の textarea へ press)。page.keyboard.press は focus が frame 内にあると限らない
  await frame.waitForSelector('#confirm[data-show="1"]', { timeout: 4000 });
  const confirmShown = await frame.evaluate(() => {
    const c = document.getElementById("confirm");
    return c ? c.getAttribute("data-show") === "1" : false;
  });
  assert.ok(confirmShown, "貼った文が engine の検出を通っていない (PII 形の文なのに確認が出ない = 素通し)");
  await frame.locator('#confirm-send').click();
  await sleep(2500);
  const status = await frame.evaluate(() => document.getElementById("status").textContent);
  const conv = h.server.byKind("conversation");
  const leaks = h.leaksOf(MASKED_BY_ENGINE);
  await page.close();
  console.log(`  RED-C (検出の道): confirm=${confirmShown} conversation ${conv.length} 件 / raw leak ${leaks.total} (対照: piiText の PII 5 個) / status "${status}"`);
  assert.equal(conv.length, 1, "送信が走っていない");
  assert.equal(leaks.total, 0, "貼った文が伏せられずに送られた");
});
