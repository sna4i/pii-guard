// OFF 時の警告の網羅テスト (T-OFF-01〜11)。実装の変更なしに警告が消える後戻りを防ぐ。
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launchSites, waitPill, pillState, sleep } from "../fixtures/sites-harness.mjs";
let H;
before(async () => { H = await launchSites(); });
after(async () => { if (H) await H.close(); });
const SITES = {
  claude: ["https://claude.ai/new", ".ProseMirror"],
  gemini: ["https://gemini.google.com/app", "rich-textarea .ql-editor"],
  manus: ["https://manus.im/app", "#mn-input"],
};
const CASES = {
  mixed: "田中太郎さんの連絡先は 090-1234-5678、メールは taro.yamada@example.test です",
  confidential: "この資料は社外秘です。",
  card: "カードは 4111-1111-1111-1111 です",
};
async function open(site, enabled) {
  await H.setStorage({ enabled, interactive: true, uiMode: "sidebar", maskAllowlist: [], maskForceList: [] });
  const p = await H.open(SITES[site][0]); await waitPill(p); return p;
}
async function type(p, site, text) { await p.click(SITES[site][1]); await p.keyboard.insertText(text); await sleep(1000); }
async function warning(p) { const s = await pillState(p); return s && Number(s.warn) > 0 && s.tone === "warning"; }
for (const site of Object.keys(SITES)) for (const [name, text] of Object.entries(CASES)) {
  test(`T-OFF-${name}-${site} OFF で入力したら警告が出る`, async () => {
    const p = await open(site, false);
    try { await type(p, site, text); assert.equal(await warning(p), true); } finally { await p.close(); }
  });
}
test("T-OFF-transition ON のあと OFF に切り替えても、既存の本文へ警告が出る", async () => {
  const p = await open("claude", true);
  try {
    await type(p, "claude", CASES.mixed);
    const r = (await pillState(p)).layout.toggle;
    await p.mouse.click(r[0] + r[2] / 2, r[1] + r[3] / 2); await sleep(1000);
    assert.equal(await warning(p), true);
  } finally { await p.close(); }
});
test("T-OFF-new-composer 新しい入力欄に替わっても OFF の警告が出る", async () => {
  const p = await open("claude", false);
  try {
    await p.evaluate(() => { const old = document.querySelector(".ProseMirror"); old.replaceWith(old.cloneNode(false)); });
    await sleep(300); await type(p, "claude", CASES.mixed); assert.equal(await warning(p), true);
  } finally { await p.close(); }
});
test("T-OFF-empty-composer 操作列がなくても OFF の警告が出る", async () => {
  const p = await open("claude", false);
  try {
    await p.evaluate(() => { for (const s of ["#cl-send", "#cl-model", "#cl-plus"]) document.querySelector(s)?.remove(); });
    await type(p, "claude", CASES.mixed); assert.equal(await warning(p), true);
  } finally { await p.close(); }
});
