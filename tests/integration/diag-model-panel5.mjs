// パネルと保護入力欄が実際に重なる形で、どちらが上に来るかを測る (重なりの中の点で elementFromPoint)。
import { launch, sleep } from "../fixtures/harness.mjs";

const SHOT = process.argv[2];
const h = await launch({ storage: { enabled: true, secureComposerEnabled: true, __pii_guard_e2e: true } });
try {
  const page = await h.openChat("/?variant=thread2026&ignoreSend=1");
  const frame = await h.waitSecureReady(page, 10000);
  await sleep(800);
  const ed = frame.locator("textarea");
  await ed.click();
  for (const [i, line] of ["これで網羅性は担保されている?", "あとアグレット系も、そして高速かつ軽量処理したい", "そもそもでにこのようなツールがあるか"].entries()) {
    if (i) await ed.press("Shift+Enter");
    await ed.pressSequentially(line, { delay: 4 });
  }
  await sleep(700);
  const r = await page.evaluate(() => {
    const form = document.querySelector("#composer-root form");
    const b = form.getBoundingClientRect();
    const host = document.querySelector("[data-pii-guard-secure]");
    const hr0 = host.getBoundingClientRect();
    const p = document.createElement("div");
    p.id = "__panel";
    p.setAttribute("role", "dialog");
    // 入力欄の箱の右下の段のすぐ上に、入力欄の下半分へ食い込ませる
    p.style.cssText = `position:fixed;left:${Math.round(hr0.left + hr0.width - 360)}px;top:${Math.round(hr0.bottom - 150)}px;width:330px;height:190px;z-index:2147483600;background:#3a3a3a;color:#eee;border-radius:12px;padding:10px;font:13px system-ui`;
    p.textContent = "モデルを選択 (思考量)";
    document.body.appendChild(p);
    const pr = p.getBoundingClientRect();
    const hr = host.getBoundingClientRect();
    const pr2 = { left: Math.max(pr.left, hr.left), top: Math.max(pr.top, hr.top), right: Math.min(pr.right, hr.right), bottom: Math.min(pr.bottom, hr.bottom) };
    const inside = pr2.right > pr2.left && pr2.bottom > pr2.top;
    const x = (pr2.left + pr2.right) / 2, y = (pr2.top + pr2.bottom) / 2;
    const e = inside ? document.elementFromPoint(x, y) : null;
    return {
      panel: [pr.left, pr.top, pr.width, pr.height].map(Math.round),
      host: [hr.left, hr.top, hr.width, hr.height].map(Math.round),
      overlapArea: inside ? [pr2.left, pr2.top, pr2.right - pr2.left, pr2.bottom - pr2.top].map(Math.round) : null,
      topInOverlap: e ? e.tagName + (e.id ? "#" + e.id : "") + (e.closest("[data-pii-guard-secure]") ? " [host]" : "") : null,
      covered: host.hasAttribute("data-sc-covered"),
    };
  });
  await sleep(700);
  const later = await page.evaluate(() => {
    const host = document.querySelector("[data-pii-guard-secure]");
    const p = document.getElementById("__panel");
    const pr = p.getBoundingClientRect();
    const hw = document.elementFromPoint(pr.left + 20, pr.top + 20);
    return { covered: host.hasAttribute("data-sc-covered"), vis: getComputedStyle(host).visibility, topAtPanelTitle: hw ? hw.tagName + (hw.id ? "#" + hw.id : "") : null };
  });
  console.log(JSON.stringify({ r, later }, null, 1));
  if (SHOT) await page.screenshot({ path: SHOT, fullPage: false });
} finally {
  await h.close();
}
