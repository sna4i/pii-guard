// 思考量のパネルを開いた状態の崩れを再現する。5 行の下書き + トップレイヤーのポップオーバー (実物の形)。
import { launch, sleep } from "../fixtures/harness.mjs";

const SHOT = process.argv[2];
const h = await launch({ storage: { enabled: true, secureComposerEnabled: true, __pii_guard_e2e: true } });
try {
  const page = await h.openChat("/?variant=thread2026&ignoreSend=1");
  const frame = await h.waitSecureReady(page, 10000);
  await sleep(800);
  // 5 行の下書き (Shift+Enter で改行)
  const ed = frame.locator("textarea");
  await ed.click();
  for (const [i, line] of ["これは1行目", "これは2行目", "これは3行目", "これは4行目", "これは5行目"].entries()) {
    if (i) await ed.press("Shift+Enter");
    await ed.pressSequentially(line, { delay: 10 });
  }
  await sleep(1200);
  // 送信させて失敗させる (ChatGPT が受け付けないときと同じ知らせが出る)
  await ed.press("Enter");
  await sleep(2500);
  const status = await frame.evaluate(() => document.getElementById("status").textContent).catch(() => null);
  console.log("status:", JSON.stringify(status));
  const before = await page.evaluate(() => {
    const host = document.querySelector("[data-pii-guard-secure]");
    const form = document.querySelector("#composer-root form");
    const b = form.getBoundingClientRect();
    const r = host.getBoundingClientRect();
    const sc = document.querySelector("[data-pii-guard-secure] iframe");
    return {
      host: [r.left, r.top, r.width, r.height].map(Math.round),
      form: [b.left, b.top, b.width, b.height].map(Math.round),
      raised: host.style.borderRadius, rect: host.dataset.scRect || null,
    };
  });
  // 思考量パネル (トップレイヤーの popover、入力欄の上の段に重なる)
  await page.evaluate(() => {
    const form = document.querySelector("#composer-root form");
    const b = form.getBoundingClientRect();
    const p = document.createElement("div");
    p.id = "__panel"; p.setAttribute("popover", "auto"); p.setAttribute("role", "dialog");
    p.style.cssText = `position:fixed;left:${Math.round(b.left + b.width * 0.5)}px;top:${Math.round(b.top - 200)}px;margin:0;width:340px;height:190px;background:#3a3a3a;color:#eee;border-radius:12px;padding:10px;font:13px system-ui;border:0`;
    p.textContent = "モデルを選択 (思考量)";
    document.body.appendChild(p); p.showPopover();
  });
  await sleep(1000);
  const after = await page.evaluate(() => {
    const host = document.querySelector("[data-pii-guard-secure]");
    const r = host.getBoundingClientRect();
    return {
      host: [r.left, r.top, r.width, r.height].map(Math.round),
      covered: host.hasAttribute("data-sc-covered"), vis: getComputedStyle(host).visibility,
      active: document.activeElement.tagName,
    };
  });
  console.log(JSON.stringify({ before, after }, null, 1));
  if (SHOT) await page.screenshot({ path: SHOT, fullPage: false });
} finally {
  await h.close();
}
