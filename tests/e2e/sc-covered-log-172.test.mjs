// tests/e2e/sc-covered-log-172.test.mjs — P-SC-30 の記録 (1.7.2)
//
// 保護入力欄をほかの表示が覆ったあいだ、動作ログに「覆われた」と重なる表示の説明を残す。
// 覆いが取れたら「覆いが取れた」も残す。説明にはタグ名と role だけを入れ、ページ側の文字は入れない。
//
// 覆いは T-SC-27 の mock と同じ形 (z-index 50 の検索の画面) を使う。
//
// T-SC-33  覆ったとき、state=covered と重なる表示の説明が動作ログに残る
// T-SC-33b 閉じて復したとき、state=clear が残る
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, sleep } from "../fixtures/harness.mjs";

let h;
before(async () => { h = await launch({ storage: { enabled: true, secureComposerEnabled: true } }); });
after(async () => { if (h) await h.close(); });

const coveredEntries = async () => {
  const all = await h.getStorage(null);
  return Object.entries(all)
    .filter(([k]) => k.startsWith("diagLog:"))
    .flatMap(([, v]) => (Array.isArray(v) ? v : []))
    .filter((e) => e && e.code === "composer.covered");
};

const hostVisibility = (page) => page.evaluate(() => {
  const host = document.querySelector("[data-pii-guard-secure]");
  return host ? getComputedStyle(host).visibility : "no-host";
});

test("T-SC-33 ほかの表示が保護入力欄を覆ったことを、重なる表示の説明つきで動作ログに残す", async () => {
  const page = await h.openChat("/");
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame, "Secure Composer が立ち上がっていない");
  await sleep(500);
  const before = (await coveredEntries()).length;

  await page.click('[data-testid="search-button"]');
  await page.waitForSelector('[data-testid="search-dialog"]');
  await sleep(1600); // 見回り (1 秒ごと) をまたがせる

  assert.equal(await hostVisibility(page), "hidden", "覆われたのに保護入力欄が見えている (対照: この test の覆いが効いていない)");

  const after = await coveredEntries();
  assert.ok(after.length > before, `記録が増えない: ${before} → ${after.length}`);
  const hit = after.find((e) => e.d && e.d.state === "covered");
  assert.ok(hit, `state=covered の記録が無い: ${JSON.stringify(after)}`);
  assert.ok(Array.isArray(hit.d.layers) && hit.d.layers.length > 0, `重なる表示の説明が無い: ${JSON.stringify(hit.d)}`);
  for (const l of hit.d.layers) {
    assert.equal(typeof l.tag, "string", "説明にタグ名が無い");
    assert.ok(l.tag, "タグ名が空");
  }
  await page.close();
});

test("T-SC-33b 検索の画面を閉じて復したら、覆いが取れたことを動作ログに残す", async () => {
  const page = await h.openChat("/");
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame, "Secure Composer が立ち上がっていない");
  await sleep(500);

  await page.click('[data-testid="search-button"]');
  await page.waitForSelector('[data-testid="search-dialog"]');
  await sleep(1600);
  await page.keyboard.press("Escape");
  await sleep(1800); // 見回りをまたがせる

  assert.equal(await hostVisibility(page), "visible", "復していない (対照: この test の検索の画面が開いたままか、位置が戻っていない)");
  const all = await coveredEntries();
  assert.ok(all.some((e) => e.d && e.d.state === "clear"), `state=clear の記録が無い: ${JSON.stringify(all)}`);
  await page.close();
});