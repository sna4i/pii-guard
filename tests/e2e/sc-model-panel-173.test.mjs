// tests/e2e/sc-model-panel-173.test.mjs — モデル (思考量) のパネルが入力欄に重なるときの崩れ (1.7.3)
//
// 実物 (2026-12-12、利用者の画面) では、入力欄の右下の「思考量」を押すとパネルが開き、パネルの下半分が
// 保護入力欄の面に覆われて、選択肢が読めず押せない。パネルはページの普通の層 (host より z が低い) に出るため、
// 1.7.2 の判定 (host より手前の表示だけ数える) では覆われたとみなされず、入力欄の面が上に残る。
//
// T-SC-45 入力欄に重なる「パネル」(role=dialog、host より低い z) が出たら隠れ、閉じたら戻る
// T-SC-46 入力欄に重ならないパネル (同じ z) では隠れない
// T-SC-47 後の飾りの板 (role 無し、z=1) では依然として隠れない (1.7.2 の判定を壊さない)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, sleep } from "../fixtures/harness.mjs";

let h;
before(async () => { h = await launch({ storage: { enabled: true, secureComposerEnabled: true, __pii_guard_e2e: true } }); });
after(async () => { if (h) await h.close(); });

async function ready() {
  const page = await h.openChat("/?variant=thread2026&ignoreSend=1");
  const frame = await h.waitSecureReady(page, 15000);
  assert.ok(frame, "Secure Composer が立ち上がっていない");
  await sleep(700);
  const ed = frame.locator("textarea");
  await ed.click();
  for (const [i, line] of ["一行目", "二行目", "三行目"].entries()) {
    if (i) await ed.press("Shift+Enter");
    await ed.pressSequentially(line, { delay: 4 });
  }
  await sleep(500);
  return { page, frame };
}

const hostState = (page) => page.evaluate(() => {
  const host = document.querySelector("[data-pii-guard-secure]");
  if (!host) return { err: "no host" };
  return { vis: getComputedStyle(host).visibility, covered: host.hasAttribute("data-sc-covered") };
});

// 入力欄の下半分に食い込むパネル。overlap=false なら入力欄から遠くに出す
const openPanel = (page, { overlap = true, z = 2147483600, role = "dialog" } = {}) => page.evaluate(({ overlap, z, role }) => {
  const host = document.querySelector("[data-pii-guard-secure]");
  const hr = host.getBoundingClientRect();
  const p = document.createElement("div");
  p.id = "__panel";
  if (role) p.setAttribute("role", role);
  p.style.cssText = `position:fixed;left:${Math.round(hr.left + hr.width - 360)}px;` +
    `top:${Math.round(overlap ? hr.bottom - 120 : hr.top - 260)}px;width:330px;height:190px;` +
    `z-index:${z};background:#3a3a3a;color:#eee;border-radius:12px;padding:10px;font:13px system-ui`;
  p.textContent = "モデルを選択";
  document.body.appendChild(p);
  const pr = p.getBoundingClientRect();
  return { panel: [pr.left, pr.top, pr.width, pr.height].map(Math.round), host: hr.toJSON() };
}, { overlap, z, role });

const closePanel = (page) => page.evaluate(() => document.getElementById("__panel")?.remove());

test("T-SC-45 入力欄に重なるパネルが出たら隠れ、閉じたら戻る", async () => {
  const { page } = await ready();
  assert.equal((await hostState(page)).vis, "visible", "対照: 何も無いとき見えている");
  const g = await openPanel(page);
  await sleep(1600); // 見回り (1 秒ごと) をまたがせる
  const s = await hostState(page);
  assert.equal(s.vis, "hidden", `パネルが入力欄に重なっているのに隠れていない (${JSON.stringify(g)})`);
  // 使用性: 重なっている所のクリックはパネルに届く (保護入力欄が吸わない)
  const reach = await page.evaluate(() => {
    const p = document.getElementById("__panel");
    const hr = document.querySelector("[data-pii-guard-secure]").getBoundingClientRect();
    const pr = p.getBoundingClientRect();
    const x = Math.max(pr.left, hr.left) + 30, y = Math.max(pr.top, hr.top) + 30;
    const top = document.elementFromPoint(x, y);
    return { hit: top ? top.id || top.tagName : null, inPanel: !!(top && top.closest("#__panel")) };
  });
  assert.ok(reach.inPanel, `重なりの中のいちばん上がパネルでない (${JSON.stringify(reach)})`);
  await closePanel(page);
  await sleep(1600);
  assert.equal((await hostState(page)).vis, "visible", "パネルを閉じたあと戻っていない");
  await page.close();
});

test("T-SC-46 入力欄に重ならないパネルでは隠れない", async () => {
  const { page } = await ready();
  await openPanel(page, { overlap: false });
  await sleep(1600);
  assert.equal((await hostState(page)).vis, "visible", "重なっていないのに隠れた");
  await closePanel(page);
  await page.close();
});

test("T-SC-47 role の無い飾りの板 (z=1) では隠れない", async () => {
  const { page } = await ready();
  await page.evaluate(() => {
    const e = document.createElement("div");
    e.id = "__dec";
    e.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;z-index:1;background:rgba(255,0,0,.02)";
    document.body.appendChild(e);
  });
  await sleep(1600);
  assert.equal((await hostState(page)).vis, "visible", "飾りの板で隠れた");
  await page.close();
});
