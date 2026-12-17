// Claude の操作列が空の新規会話でも、トグルを入力欄の外に出さない。
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launchSites, waitPill, pillState, rectOf, sleep } from "../fixtures/sites-harness.mjs";
let H;
before(async () => { H = await launchSites(); });
after(async () => { if (H) await H.close(); });
test("T-CLAUDE-01 操作ボタンが無い新規会話でもトグルが入力欄の内側にある", async () => {
  await H.setStorage({ enabled: true, interactive: true, uiMode: "sidebar", maskAllowlist: [], maskForceList: [] });
  const p = await H.open("https://claude.ai/new");
  try {
    await waitPill(p);
    await p.evaluate(() => { for (const s of ["#cl-send", "#cl-model", "#cl-plus"]) document.querySelector(s)?.remove(); });
    await sleep(700);
    const toggle = (await pillState(p)).layout.toggle;
    const box = await rectOf(p, ".box");
    assert.ok(toggle && box, "トグルと入力欄の箱が見える");
    assert.ok(toggle[0] >= box[0] && toggle[0] + toggle[2] <= box[0] + box[2], `トグルが枠の外: ${JSON.stringify({ toggle, box })}`);
  } finally { await p.close(); }
});
for (const [site, url, box, buttons] of [
  ["gemini", "https://gemini.google.com/app", ".pill", ["#gm-send", "#gm-mode", "#gm-mic", "#gm-plus"]],
  ["manus", "https://manus.im/app", ".composer", ["#mn-send", "#mn-mic", "#mn-plus"]],
]) {
  test(`T-${site}-empty 操作ボタンがなくてもトグルが入力欄の内側にある`, async () => {
    await H.setStorage({ enabled: true, interactive: true, uiMode: "sidebar", maskAllowlist: [], maskForceList: [] });
    const p = await H.open(url);
    try {
      await waitPill(p);
      await p.evaluate((buttons) => { for (const s of buttons) document.querySelector(s)?.remove(); }, buttons);
      await sleep(700);
      const toggle = (await pillState(p)).layout.toggle;
      const r = await rectOf(p, box);
      assert.ok(toggle && r);
      assert.ok(toggle[0] >= r[0] && toggle[0] + toggle[2] <= r[0] + r[2], JSON.stringify({ toggle, r }));
    } finally { await p.close(); }
  });
}
