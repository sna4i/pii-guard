// 実物のパネルの載り方を確かめる: パネルが top layer でなく、普通の高 z の板のとき、保護入力欄 (z 最大) に
// 覆われてしまうかを撮る。覆われるなら、パネルの上に入力欄の面が乗って崩れて見える。
import { launch, sleep } from "../fixtures/harness.mjs";

const SHOT = process.argv[2];
const h = await launch({ storage: { enabled: true, secureComposerEnabled: true, __pii_guard_e2e: true } });
try {
  const page = await h.openChat("/?variant=thread2026&ignoreSend=1");
  const frame = await h.waitSecureReady(page, 10000);
  await sleep(800);
  const ed = frame.locator("textarea");
  await ed.click();
  await ed.pressSequentially("これで網羅性は担保されている? 他の形式あらゆるものを想定してほしい", { delay: 5 });
  await sleep(600);
  const r = await page.evaluate(() => {
    const form = document.querySelector("#composer-root form");
    const b = form.getBoundingClientRect();
    const p = document.createElement("div");
    p.id = "__panel";
    p.setAttribute("role", "dialog");
    p.style.cssText = `position:fixed;left:${Math.round(b.left + b.width * 0.55)}px;top:${Math.round(b.top - 200)}px;width:330px;height:190px;z-index:2147483600;background:#3a3a3a;color:#eee;border-radius:12px;padding:10px;font:13px system-ui`;
    p.textContent = "モデルを選択 (思考量)";
    document.body.appendChild(p);
    const host = document.querySelector("[data-pii-guard-secure]");
    const hr = host.getBoundingClientRect();
    const pr = p.getBoundingClientRect();
    // パネルの左下の点で、いちばん上に来る要素は何か
    const x = pr.left + 20, y = pr.bottom - 20;
    const top = document.elementFromPoint(x, y);
    return {
      panel: [pr.left, pr.top, pr.width, pr.height].map(Math.round),
      host: [hr.left, hr.top, hr.width, hr.height].map(Math.round),
      overlap: !(pr.right < hr.left || hr.right < pr.left || pr.bottom < hr.top || hr.bottom < pr.top),
      topAtPanelCorner: top ? top.tagName + (top.id ? "#" + top.id : "") : null,
      covered: host.hasAttribute("data-sc-covered"), vis: getComputedStyle(host).visibility,
    };
  });
  await sleep(700);
  const later = await page.evaluate(() => {
    const host = document.querySelector("[data-pii-guard-secure]");
    return { covered: host.hasAttribute("data-sc-covered"), vis: getComputedStyle(host).visibility };
  });
  console.log(JSON.stringify({ r, later }, null, 1));
  if (SHOT) await page.screenshot({ path: SHOT, fullPage: false });
} finally {
  await h.close();
}
