// 実物の「思考量」の押し方に寄せる: 保護入力欄が上に伸びている状態で、入力欄の右下の段 (思考量の位置) を押し、
// 押したボタンのすぐ上にトップレイヤーのパネルを出して、ボタン (とパネル) にフォーカスを置く。
// 保護入力欄がどうなるか・文章がパネルの裏に隠れるかを読む。
import { launch, sleep } from "../fixtures/harness.mjs";

const SHOT = process.argv[2];
const h = await launch({ storage: { enabled: true, secureComposerEnabled: true, __pii_guard_e2e: true } });
try {
  const page = await h.openChat("/?variant=thread2026&ignoreSend=1");
  const frame = await h.waitSecureReady(page, 10000);
  await sleep(800);
  const ed = frame.locator("textarea");
  await ed.click();
  for (const [i, line] of ["これは1行目", "これは2行目", "これは3行目", "これは4行目", "これは5行目", "これは6行目"].entries()) {
    if (i) await ed.press("Shift+Enter");
    await ed.pressSequentially(line, { delay: 8 });
  }
  await ed.press("Enter"); // 受け付けない → 失敗の知らせ
  await sleep(2500);
  const st = await page.evaluate(() => {
    const hit = (x, y) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + (e.id ? "#" + e.id : "") + (e.closest("[data-pii-guard-secure]") ? " [host]" : "") : null; };
    const host = document.querySelector("[data-pii-guard-secure]");
    const form = document.querySelector("#composer-root form");
    const b = form.getBoundingClientRect();
    const r = host.getBoundingClientRect();
    const sq = [b.left + b.width - 110, b.top + b.height - 18];
    const btn = [...document.querySelectorAll("#composer-root button")].map((e) => { const q = e.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top), e.getAttribute("aria-label") || e.textContent.trim().slice(0, 12), document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)?.closest("[data-pii-guard-secure]") ? "host" : "page"]; });
    return { host: [r.left, r.top, r.width, r.height].map(Math.round), form: [b.left, b.top, b.width, b.height].map(Math.round), raised: r.top < b.top, hitAtSpot: hit(sq[0], sq[1]), buttons: btn };
  });
  // 実物のボタン (思考量) は入力欄の右下。form の右下から 110px 左・下から 18px 上を押したことにする
  const spot = [st.form[0] + st.form[2] - 110, st.form[1] + st.form[3] - 18];
  await page.mouse.click(Math.round(spot[0]), Math.round(spot[1]));
  await sleep(400);
  const after = await page.evaluate(([x, y]) => {
    const p = document.createElement("div");
    p.setAttribute("popover", "auto"); p.setAttribute("role", "dialog");
    p.style.cssText = `position:fixed;left:${x - 160}px;top:${y - 210}px;margin:0;width:330px;height:190px;background:#3a3a3a;color:#eee;border-radius:12px;padding:10px;font:13px system-ui;border:0`;
    p.textContent = "モデルを選択 (思考量)";
    document.body.appendChild(p); p.showPopover();
    const btn = document.createElement("button");
    btn.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0";
    document.body.appendChild(btn); btn.focus();
    const host = document.querySelector("[data-pii-guard-secure]");
    const r = host.getBoundingClientRect();
    return {
      panel: [x - 160, y - 210, 330, 190],
      host: [r.left, r.top, r.width, r.height].map(Math.round),
      covered: host.hasAttribute("data-sc-covered"), vis: getComputedStyle(host).visibility,
      active: document.activeElement.tagName,
    };
  }, spot);
  await sleep(900);
  const later = await page.evaluate(() => {
    const host = document.querySelector("[data-pii-guard-secure]");
    const r = host.getBoundingClientRect();
    return { host: [r.left, r.top, r.width, r.height].map(Math.round), covered: host.hasAttribute("data-sc-covered"), vis: getComputedStyle(host).visibility, active: document.activeElement.tagName };
  });
  console.log(JSON.stringify({ before: st, spot, after, later }, null, 1));
  if (SHOT) await page.screenshot({ path: SHOT, fullPage: false });
} finally {
  await h.close();
}
