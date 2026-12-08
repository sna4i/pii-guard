// tests/e2e/sc-cover-judgment-172.test.mjs — P-SC-30 案 1 (判定を替える) の網羅検査 (1.7.2)
//
// 保護入力欄 (host) は z-index 2147483646 でページ側の何よりも手前にある。判定 (coverBlocker) は次だけ。
//   (1) host より手前に載っている表示 (top layer に乗る :modal と、host に勝つ z の板)
//   (2) 保護入力欄の下で利用者がいま操作中の表示 (フォーカスがその中にあるもの。ただし
//       ChatGPT の入力欄も含む箱 = 会話全体のようなものは除く)
// うしろに隠れた板・透明度 0 の板・クリックの通らない板・打たないコントロールのフォーカスでは覆わない。
//
// T-SC-34  対照: 何も無いとき、保護入力欄は隠れない
// T-SC-35  手前にない板 (z=1) を被せても、隠れない
// T-SC-36  透明度 0 の板を被せても、隠れない
// T-SC-37  クリックの通らない板 (pointer-events:none) を被せても、隠れない
// T-SC-38  host に勝つ z の板 (2147483647) は隠れる
// T-SC-39  top layer に乗る modal は隠れる
// T-SC-40  打たないコントロール (検索のボタン) にフォーカスがあっても、隠れない
// T-SC-41  板が取れたら、覆われた → 覆いが取れた の 2 件が動作ログに残る
// T-SC-42  手前にない板の下でも、Enter で送れる
// T-SC-43  板が付いたままでも、動作ログの遷移は 1 回だけ (同じ状態を繰り返さない)
// T-SC-44  別の文字を打つ欄にフォーカスがあるあいだだけ隠れ、閉じてボタンに戻ると現れる
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, sleep } from "../fixtures/harness.mjs";

let h;
before(async () => { h = await launch({ storage: { enabled: true, secureComposerEnabled: true } }); });
after(async () => { if (h) await h.close(); });

const OVERLAY = "position:fixed;left:0;top:0;width:100%;height:100%;";

async function ready() {
  const page = await h.openChat("/");
  const frame = await h.waitSecureReady(page, 15000);
  assert.ok(frame, "Secure Composer が立ち上がっていない");
  await sleep(600);
  return { page, frame };
}

const addOverlay = (page, css) => page.evaluate(({ css }) => {
  let e = document.getElementById("ovp");
  if (!e) {
    e = document.createElement("div");
    e.id = "ovp";
    e.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;background:rgba(255,0,0,0.02);";
    document.body.appendChild(e);
  }
  e.style.cssText = e.style.cssText + ";" + css;
  return true;
}, { css });

const rmOverlay = (page) => page.evaluate(() => { const e = document.getElementById("ovp"); if (e) e.remove(); });

const addModal = (page) => page.evaluate(() => {
  let d = document.getElementById("ovmodal");
  if (!d) {
    d = document.createElement("dialog");
    d.id = "ovmodal";
    d.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;";
    document.body.appendChild(d);
  }
  if (!d.open) d.showModal();
  return d.matches(":modal");
});

const rmModal = (page) => page.evaluate(() => { const d = document.getElementById("ovmodal"); if (d && d.open) d.close(); });

const hostVis = (page) => page.evaluate(() => {
  const host = document.querySelector("[data-pii-guard-secure]");
  return host ? getComputedStyle(host).visibility : "no-host";
});

const coveredRecords = async () => {
  const all = await h.getStorage(null);
  return Object.entries(all)
    .filter(([k]) => k.startsWith("diagLog:"))
    .flatMap(([, v]) => (Array.isArray(v) ? v : []))
    .filter((e) => e && e.code === "composer.covered");
};

// 覆いの状態と、その根拠の stack の先頭を同時に読む (対照付き)
const probe = (page) => page.evaluate(() => {
  const host = document.querySelector("[data-pii-guard-secure]");
  const native = document.querySelector("#prompt-textarea");
  if (!host || !native) return { err: "no host/native" };
  const r = native.getBoundingClientRect();
  const y = r.top + Math.min(r.height / 2, 18);
  const x = r.left + r.width / 2;
  const stack = document.elementsFromPoint(x, y);
  const tag = (el) => {
    const cs = getComputedStyle(el);
    return `${el.tagName.toLowerCase()}[z=${cs.zIndex},modal=${el.matches(":modal")},op=${cs.opacity},pe=${cs.pointerEvents}]`;
  };
  return {
    vis: getComputedStyle(host).visibility,
    top: stack.length ? tag(stack[0]) : "empty",
    stackLen: stack.length,
    firstForeign: stack.map((el) => ({ t: tag(el), ours: !!el.closest("[data-pii-guard], [data-pii-guard-secure]") }))
      .filter((o) => !o.ours).slice(0, 2),
  };
});

test("T-SC-34 対照: 何もないとき、保護入力欄は隠れない", async () => {
  const { page } = await ready();
  const p = await probe(page);
  assert.equal(p.vis, "visible", `何もないのに隠れている: ${JSON.stringify(p)}`);
  assert.ok(p.top.startsWith("iframe"), `対照が効いていない (真ん中の top が保護入力欄でない): ${JSON.stringify(p)}`);
  await page.close();
});

test("T-SC-35 保護入力欄よりうしろにある板 (z=1) を被せても、隠れない", async () => {
  const { page } = await ready();
  await addOverlay(page, "z-index:1;");
  await sleep(1600); // 見回り (1 秒ごと) をまたがせる
  const p = await probe(page);
  assert.equal(p.vis, "visible", `うしろの板で隠れてしまった (対照: T-SC-34 では見えている): ${JSON.stringify(p)}`);
  await rmOverlay(page);
  await page.close();
});

test("T-SC-36 透明度 0 の板を被せても、隠れない", async () => {
  const { page } = await ready();
  await addOverlay(page, "z-index:5;opacity:0;");
  await sleep(1600);
  const p = await probe(page);
  assert.equal(p.vis, "visible", `見えない板で隠れてしまった: ${JSON.stringify(p)}`);
  await rmOverlay(page);
  await page.close();
});

test("T-SC-37 クリックの通らない板 (pointer-events:none) を被せても、隠れない", async () => {
  const { page } = await ready();
  await addOverlay(page, "z-index:5;pointer-events:none;");
  await sleep(1600);
  const p = await probe(page);
  assert.equal(p.vis, "visible", `クリックの通らない板で隠れてしまった: ${JSON.stringify(p)}`);
  await rmOverlay(page);
  await page.close();
});

test("T-SC-38 保護入力欄に勝つ z の板 (2147483647) は隠れる", async () => {
  const { page } = await ready();
  await addOverlay(page, "z-index:2147483647;");
  await sleep(1600);
  const p = await probe(page);
  assert.equal(p.vis, "hidden", `手前にあるのに隠れていない: ${JSON.stringify(p)}`);
  await rmOverlay(page);
  await sleep(1600);
  assert.equal(await hostVis(page), "visible", "板を取ったあと戻っていない");
  await page.close();
});

test("T-SC-39 top layer に乗る modal は隠れる", async () => {
  const { page } = await ready();
  const isModal = await addModal(page);
  assert.ok(isModal, "対照: :modal が成立していない");
  await sleep(1600);
  const p = await probe(page);
  assert.equal(p.vis, "hidden", `modal が前面にあるのに隠れていない: ${JSON.stringify(p)}`);
  await rmModal(page);
  await sleep(1600);
  assert.equal(await hostVis(page), "visible", "modal を閉じたあと戻っていない");
  await page.close();
});

test("T-SC-40 打たないコントロール (検索のボタン) にフォーカスがあっても、隠れない", async () => {
  const { page } = await ready();
  await page.focus('[data-testid="search-button"]');
  await sleep(1600); // 見回り (1 秒ごと) をまたがせる
  const p = await probe(page);
  assert.equal(p.vis, "visible", `打たないコントロールにフォーカスがあるだけで隠れてしまった: ${JSON.stringify(p)}`);
  await page.close();
});

test("T-SC-41 板が現れて取れると、覆われた → 覆いが取れた の 2 件が動作ログに残る", async () => {
  const { page } = await ready();
  const before = (await coveredRecords()).length;
  await addOverlay(page, "z-index:2147483647;");
  await sleep(1600);
  const mid = await coveredRecords();
  assert.ok(mid.length > before, `覆われたの記録が増えない: ${before} → ${mid.length}`);
  const cov = mid.find((e) => e.d && e.d.state === "covered");
  assert.ok(cov, `state=covered が無い: ${JSON.stringify(mid)}`);
  assert.ok(Array.isArray(cov.d.layers) && cov.d.layers.length > 0, `重なる表示の説明が無い: ${JSON.stringify(cov.d)}`);
  await rmOverlay(page);
  await sleep(1600);
  const all = await coveredRecords();
  assert.ok(all.some((e) => e.d && e.d.state === "clear"), `state=clear が無い: ${JSON.stringify(all)}`);
  await page.close();
});

test("T-SC-42 保護入力欄よりうしろにある板の下でも、Enter で送れる", async () => {
  const { page, frame } = await ready();
  await frame.locator("textarea").click();
  await frame.locator("textarea").pressSequentially("CANARY-J1", { delay: 3 });
  await sleep(300);
  const before = await page.evaluate(() => (window.__mock?.events || []).length);
  await addOverlay(page, "z-index:1;");
  await sleep(1600);
  assert.equal(await hostVis(page), "visible", "前提: うしろの板で保護入力欄は隠れていない");
  await frame.locator("textarea").press("Enter");
  try { await frame.waitForSelector('#confirm[data-show="1"]', { timeout: 1500 }); await frame.locator("#confirm-send").click(); } catch (_) {}
  await sleep(2000);
  const sent = await page.evaluate((b) => (window.__mock?.events || []).slice(b).map((e) => e.type), before);
  const status = await frame.evaluate(() => document.getElementById("status").textContent);
  assert.ok(sent.some((t) => /submit|send/i.test(t)), `送れていない: events=${JSON.stringify(sent)} status=${JSON.stringify(status)}`);
  await page.close();
});

test("T-SC-43 板が付いたままでも、動作ログの遷移は繰り返し出ない", async () => {
  const { page } = await ready();
  const before = (await coveredRecords()).length;
  await addOverlay(page, "z-index:1;");
  await sleep(4000); // 見回りを 3 回またがせる
  const after = await coveredRecords();
  assert.equal(after.length, before, `同じ状態を繰り返している: ${before} → ${after.length}`);
  await rmOverlay(page);
  await page.close();
});

test("T-SC-44 別の文字を打つ欄にフォーカスがあるあいだだけ隠れ、閉じてボタンに戻ると現れる", async () => {
  const { page } = await ready();
  await page.click('[data-testid="search-button"]');
  await page.waitForSelector('[data-testid="search-dialog"]');
  await sleep(1600); // 見回りをまたがせる
  assert.equal(await hostVis(page), "hidden", "対照: 検索の欄にフォーカスがあるのに隠れていない");
  await page.keyboard.press("Escape");
  await sleep(1600);
  assert.equal(await hostVis(page), "visible", "検索を閉じてフォーカスが開いたボタンに戻ったのに、保護入力欄が戻っていない");
  await page.close();
});
