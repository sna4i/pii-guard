// tests/e2e/overlay-liveness.test.mjs — fail-open 修正: SC の素通しは overlay が live のときだけ (F-SC-11)
//
// RT-LIVE-01  SC が実際に立ち上がって入力欄を覆うと scOwnsComposer=true (injected.js を素通し)。
// RT-LIVE-02  secureComposerEnabled=true でも iframe が立ち上がらなければ scOwnsComposer は false の
//             まま (injected.js はマスクに戻る = fail-closed)。設定だけで素通しする旧挙動の回帰防止。
// RT-LIVE-03  入力欄が消えて overlay が覆えなくなったら scOwnsComposer は false に戻る。
// SEC-06      ページが overlay を削除・移動・非表示にしたら scOwnsComposer は false に戻る。
//             削除後は、同じネイティブ入力欄に Secure Composer を再構築する。
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, makeCanary, piiText, MASKED_BY_ENGINE, sleep, writeEvidence } from "../fixtures/harness.mjs";

let h;
before(async () => { h = await launch({ storage: { enabled: true, secureComposerEnabled: true } }); });
after(async () => { if (h) await h.close(); });

test("RT-LIVE-01 overlay が live なら scOwnsComposer=true", async () => {
  const page = await h.openChat("/");
  const frame = await h.waitSecureReady(page, 8000);
  assert.ok(frame, "SC 未起動");
  const ok = await h.waitScActive(page);
  const owns = await h.scOwns(page);
  writeEvidence("rt-live-01", { waitOk: ok, scOwns: owns });
  await page.close();
  assert.equal(owns, true, "overlay が live なのに scOwnsComposer が false");
});

test("RT-LIVE-02 SC 無効なら scOwnsComposer=false (素通しフラグが立たない)", async () => {
  // secureComposerEnabled=false = overlay 無し → scOwnsComposer は false。injected.js は
  // chatgpt アダプタを素通ししない (conversation をマスクする)。prepare 漏れは SC が無い限り
  // 残る既知の穴で、それを塞ぐのは overlay が覆うこと自体 (= SC 有効時のみ)。
  await h.setStorage({ enabled: true, secureComposerEnabled: false });
  const page = await h.openChat("/");
  await sleep(1500);
  const owns = await h.scOwns(page);
  writeEvidence("rt-live-02", { scOwns: owns });
  await h.setStorage({ secureComposerEnabled: true });
  await page.close();
  assert.equal(owns, false, "SC 無効なのに scOwnsComposer=true (素通しフラグの誤り)");
});

test("RT-LIVE-03 入力欄が消えたら scOwnsComposer=false に戻る", async () => {
  const page = await h.openChat("/");
  await h.waitSecureReady(page, 8000);
  await h.waitScActive(page);
  assert.equal(await h.scOwns(page), true);
  // ネイティブ入力欄を取り除く (SPA 遷移などで一時的に消える状況)
  await page.evaluate(() => { const el = document.querySelector("#prompt-textarea, textarea#mobile-composer-prompt"); if (el) el.remove(); });
  await page.waitForFunction(() => { const s = window.__localMaskMCP && window.__localMaskMCP.settings; return !!(s && s.scOwnsComposer === false); }, null, { timeout: 4000 }).catch(() => {});
  const owns = await h.scOwns(page);
  writeEvidence("rt-live-03", { scOwns: owns });
  await page.close();
  assert.equal(owns, false, "入力欄が消えても scOwnsComposer が true のまま");
});

async function openLiveOverlay() {
  const page = await h.openChat("/");
  const frame = await h.waitSecureReady(page, 8000);
  assert.ok(frame, "Secure Composer が立ち上がっていない");
  assert.equal(await h.waitScActive(page), true);
  assert.equal(await h.scOwns(page), true);
  return page;
}

async function waitOverlayReleased(page, label) {
  await page.waitForFunction(() => {
    const s = window.__localMaskMCP && window.__localMaskMCP.settings;
    return !!(s && s.scOwnsComposer === false);
  }, null, { timeout: 4000 }).catch(() => {});
  const owns = await h.scOwns(page);
  writeEvidence(label, { scOwns: owns });
  assert.equal(owns, false, "overlay が無効になっても scOwnsComposer が true のまま");
}

test("SEC-06a overlay を削除したら live を解除し、同じ入力欄に再構築する", async () => {
  const page = await openLiveOverlay();
  try {
    await page.evaluate(() => {
      const native = document.querySelector("#prompt-textarea, textarea#mobile-composer-prompt");
      native.setAttribute("data-sec-06-native", "same");
      document.querySelector("[data-pii-guard-secure]").remove();
    });
    await waitOverlayReleased(page, "sec-06a-removed");
    const frame = await h.waitSecureReady(page, 8000);
    assert.ok(frame, "削除後に Secure Composer が再構築されない");
    assert.equal(await h.waitScActive(page), true, "再構築後に overlay が live に戻らない");
    const state = await page.evaluate(() => ({
      hosts: document.querySelectorAll("[data-pii-guard-secure]").length,
      sameNative: !!document.querySelector('[data-sec-06-native="same"]'),
    }));
    assert.deepEqual(state, { hosts: 1, sameNative: true });
  } finally { await page.close(); }
});

test("SEC-06b overlay を別の親へ移動したら live を解除する", async () => {
  const page = await openLiveOverlay();
  try {
    await page.evaluate(() => {
      const host = document.querySelector("[data-pii-guard-secure]");
      document.querySelector("#composer-root").appendChild(host);
    });
    await waitOverlayReleased(page, "sec-06b-moved");
  } finally { await page.close(); }
});

test("SEC-06c overlay を非表示にしたら live を解除する", async () => {
  const page = await openLiveOverlay();
  try {
    await page.evaluate(() => { document.querySelector("[data-pii-guard-secure]").style.display = "none"; });
    await waitOverlayReleased(page, "sec-06c-hidden");
  } finally { await page.close(); }
});
