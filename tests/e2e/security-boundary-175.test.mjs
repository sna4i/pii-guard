// SEC-01〜03: ページの MAIN world から、設定・検出応答・下書きを読み書きできないこと。
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launchSites, waitPill, waitSidebar, sleep } from "../fixtures/sites-harness.mjs";
let H;
before(async () => { H = await launchSites(); });
after(async () => { if (H) await H.close(); });
async function open() {
  await H.setStorage({ enabled: true, interactive: true, uiMode: "sidebar", maskAllowlist: [], maskForceList: [] });
  const p = await H.open("https://claude.ai/new"); await waitPill(p);
  await p.waitForFunction(() => window.__localMaskMCP && window.__localMaskMCP.settings && window.__localMaskMCP.settings.enabled === true, null, { timeout: 5000 });
  return p;
}
test("T-SEC-01 ページの偽 settings メッセージで実行時設定が変わらない", async () => {
  const p = await open();
  try {
    const r = await p.evaluate(() => {
      const before = window.__localMaskMCP.settings.enabled;
      window.postMessage({ source: "mask-mcp-content", type: "settings", settings: { enabled: false, scOwnsComposer: true } }, "*");
      return new Promise((resolve) => setTimeout(() => resolve({ before, after: window.__localMaskMCP.settings.enabled }), 150));
    });
    assert.deepEqual(r, { before: true, after: true });
  } finally { await p.close(); }
});
test("T-SEC-02 下書きの記憶と復元がページの message リスナーに見えない", async () => {
  const p = await open();
  try {
    const listen = () => { window.__seen = []; window.addEventListener("message", (e) => { if (e.data && ["egress-remember", "egress-restore"].includes(e.data.type)) window.__seen.push(e.data); }); };
    await p.addInitScript(listen); await p.evaluate(listen);
    await p.click(".ProseMirror"); await p.keyboard.insertText("BOUNDARY-SECRET-16-CHARACTERS"); await sleep(1600);
    assert.deepEqual(await p.evaluate(() => window.__seen), []);
    await p.reload({ waitUntil: "domcontentloaded" }); await sleep(1800);
    assert.deepEqual(await p.evaluate(() => window.__seen), []);
  } finally { await p.close(); }
});
test("T-SEC-03 ページが確認 API を差し替えられない", async () => {
  const p = await open();
  try {
    const r = await p.evaluate(() => {
      const ns = window.__localMaskMCP;
      const old = ns.sidebar.show;
      ns.sidebar.show = async () => ({ accepted: true, maskedPositions: [] });
      const modalOld = ns.reviewModal.show;
      ns.reviewModal.show = async () => ({ accepted: true, maskedDetectionIds: new Set() });
      return ns.sidebar.show === old && ns.reviewModal.show === modalOld;
    });
    assert.equal(r, true);
  } finally { await p.close(); }
});
test("T-SEC-04 ページの合成 click で確認画面を全解除して確定できない", async () => {
  const p = await open();
  try {
    await p.click(".ProseMirror"); await p.keyboard.insertText("連絡先は 090-1234-5678 です"); await sleep(700); await p.keyboard.press("Enter");
    assert.ok(await waitSidebar(p), "確認画面が開く");
    const clicked = await p.evaluate(() => {
      const sr = document.querySelector('div[data-pii-guard="sidebar"]').shadowRoot;
      sr.querySelectorAll(".exclude-btn").forEach((b) => b.click());
      const b = sr.querySelector("button.primary"); if (b) b.click(); return !!b;
    });
    assert.equal(clicked, true);
    await sleep(700);
    assert.ok(await waitSidebar(p, 100), "合成イベントでは確定されず、確認画面が残る");
  } finally { await p.close(); }
});
test("T-SEC-05 ページが先に偽のチャネルを登録しても設定を奪えない", async () => {
  const p = await open();
  try {
    const result = await p.evaluate(async () => {
      const c = new MessageChannel(); const received = [];
      c.port1.onmessage = (e) => received.push(e.data);
      window.postMessage({ source: "mask-mcp-inpage", type: "__pii_channel" }, "*", [c.port2]);
      await new Promise((r) => setTimeout(r, 200));
      return { enabled: window.__localMaskMCP.settings.enabled, received };
    });
    assert.deepEqual(result, { enabled: true, received: [] });
  } finally { await p.close(); }
});
