// SEC-04/05/08: 送信形式と機密警告の回帰テスト。
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launchSites, waitPill, waitSidebar, sleep } from "../fixtures/sites-harness.mjs";
let H;
before(async () => { H = await launchSites(); });
after(async () => { if (H) await H.close(); });
const CLAUDE_URL = "/api/organizations/00000000-0000-4000-8000-000000000000/chat_conversations/11111111-1111-4111-8111-111111111111/completion";
const PII = "連絡先は 090-1234-5678 です";
async function auto() { await H.setStorage({ enabled: true, interactive: false, uiMode: "sidebar", maskAllowlist: [], maskForceList: [] }); }
test("T-SEC-04 Request オブジェクトの JSON も伏せる", async () => {
  await auto(); const p = await H.open("https://claude.ai/new");
  try {
    await p.evaluate(async ({ url, body }) => { try { await fetch(new Request(url, { method: "POST", body, headers: { "content-type": "application/json" } })); } catch (_) {} }, { url: CLAUDE_URL, body: JSON.stringify({ prompt: PII }) });
    await sleep(500);
    const sent = H.server.requests.filter((r) => r.kind === "claude-json");
    assert.equal(sent.length, 1); assert.ok(!sent[0].body.includes("090-1234-5678")); assert.match(sent[0].body, /PHONE_NUMBER/);
  } finally { await p.close(); }
});
test("T-SEC-05 Gemini f.req の JSON 内文字列も伏せる", async () => {
  await auto(); const p = await H.open("https://gemini.google.com/app");
  try {
    const body = JSON.stringify({ "f.req": JSON.stringify([[null, PII]]) });
    await p.evaluate(async (body) => { try { await fetch("/_/BardFrontendService/StreamGenerate", { method: "POST", body, headers: { "content-type": "application/json" } }); } catch (_) {} }, body);
    await sleep(500);
    const sent = H.server.requests.filter((r) => r.url.includes("StreamGenerate"));
    assert.equal(sent.length, 1); assert.ok(!sent[0].body.includes("090-1234-5678")); assert.match(sent[0].body, /PHONE_NUMBER/);
  } finally { await p.close(); }
});
test("T-SEC-08 機密警告だけの文章でも確認画面を開く", async () => {
  await H.setStorage({ enabled: true, interactive: true, uiMode: "sidebar", maskAllowlist: [], maskForceList: [] });
  const p = await H.open("https://claude.ai/new");
  try {
    await waitPill(p); await p.click(".ProseMirror"); await p.keyboard.insertText("この資料は社外秘です。"); await sleep(700); await p.keyboard.press("Enter");
    assert.ok(await waitSidebar(p), "機密警告だけでもサイドバーが開く");
  } finally { await p.close(); }
});
