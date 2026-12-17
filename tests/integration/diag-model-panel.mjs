// /tmp .../diag-model-panel.mjs — 「思考量」のボタンを押してモデルのパネルを開いたときの、保護入力欄と
// パネルの重なり・入力欄の文字の見え方を撮る。パネルはモックに無いので、モックの DOM に上から足す。
import { launch, sleep } from "../fixtures/harness.mjs";

const SHOT = process.argv[2] || "model-panel.png";
const h = await launch({ storage: { enabled: true, secureComposerEnabled: true, __pii_guard_e2e: true } });
try {
  const page = await h.openChat("/?variant=thread2026");
  const frame = await h.waitSecureReady(page, 10000);
  await sleep(800);
  await h.type(page, frame, "これは思考量を押したときの UI レイアウトの確認用の文です。マスキングはどうなっているかな。");
  await sleep(600);
  // 「思考量」に相当するボタンを押した状態を作る: 入力欄の form のすぐ上に、z-index の高い板を出す
  const info = await page.evaluate(() => {
    const form = document.querySelector("#composer-root form");
    const b = form.getBoundingClientRect();
    const panel = document.createElement("div");
    panel.id = "__model_panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("popover", "auto");
    panel.style.cssText = `position:fixed;left:${Math.round(b.left + b.width * 0.55)}px;top:${Math.round(b.top - 190)}px;margin:0;width:320px;height:180px;background:#3a3a3a;color:#eee;border-radius:12px;padding:10px;font:13px system-ui;border:0`;
    panel.textContent = "モデルを選択 (思考量) — パネル";
    document.body.appendChild(panel);
    panel.showPopover();
    const host = document.querySelector('div[data-pii-guard="composer-toggle"]');
    const sc = document.querySelector("[data-pii-guard-secure]");
    const r = (el) => (el ? el.getBoundingClientRect().toJSON() : null);
    return { host: r(host), sc: r(sc), covered: host ? host.hasAttribute("data-sc-covered") : null, panel: r(panel), form: b.toJSON() };
  });
  await sleep(800);
  const after = await page.evaluate(() => {
    const host = document.querySelector('div[data-pii-guard="composer-toggle"]');
    return { covered: host ? host.hasAttribute("data-sc-covered") : null, vis: host ? getComputedStyle(host).visibility : null };
  });
  console.log(JSON.stringify({ before: info, after }, null, 1));
  await page.screenshot({ path: SHOT, fullPage: false });
  console.log("shot:", SHOT);
} finally {
  await h.close();
}
