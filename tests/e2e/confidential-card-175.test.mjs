// tests/e2e/confidential-card-175.test.mjs — 確認のサイドバーで、「機密の可能性がある記述」の枠が
// 伸びても、マスクする項目の一覧が潰れないこと (1.7.5、D-UI-01、T-CW-01〜06)。
//
// 1.7.4 までは枠に高さの上限が無く、縮みもしなかった。足りない高さは一覧だけがかぶり、
// 記述が 3 件あると一覧が 1 行分になった。
//
// 一覧の高さは LIST_MIN、枠の高さは画面の高さの CARD_MAX_RATIO までを基準にする。
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { launchSites, waitPill, waitSidebar, FAKE, sleep, SHOTS } from "../fixtures/sites-harness.mjs";

const LIST_MIN = 160;
const CARD_MAX_RATIO = 0.22;
const PII = `顧客の田中太郎さんは1985年4月12日生まれです。連絡先は${FAKE.phone}、メールは${FAKE.email}です。住所は${FAKE.address}、郵便番号は150-0001です。カードは${FAKE.card}です。`;
const CONF = [
  "この件は社外秘です。",
  "当社は来月から主力サービスの料金を約18%引き上げる方針ですが、顧客への告知はまだ行っていません。",
  "また、競合企業の買収に向けて独占交渉中で、取締役会での正式決定前に公表されると交渉に影響します。",
];
const MANY = [...CONF, "この資料は極秘です。", "添付の一覧は取扱注意です。", "この計画は部外秘です。", "次の議事録は社外秘です。", "最後の契約書は極秘です。"];

let H;
before(async () => { H = await launchSites(); });
after(async () => { if (H) await H.close(); });

async function openReview(text, height) {
  await H.setStorage({ enabled: true, interactive: true, uiMode: "sidebar", maskAllowlist: [], maskForceList: [] });
  const p = await H.open("https://claude.ai/new");
  await p.setViewportSize({ width: 1280, height });
  await waitPill(p);
  await p.click(".ProseMirror");
  await p.keyboard.insertText(text);
  await sleep(900);
  await p.keyboard.press("Enter");
  assert.ok(await waitSidebar(p), "サイドバーが開く");
  await sleep(300);
  return p;
}

function layout(p) {
  return p.evaluate(() => {
    const sr = document.querySelector('div[data-pii-guard="sidebar"]').shadowRoot;
    const r = (s) => { const e = sr.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, h: b.height }; };
    const list = r(".categories");
    const heads = [...sr.querySelector(".categories").children].map((e) => e.getBoundingClientRect());
    return {
      card: r(".confidential-warning"), title: r(".confidential-warning-title"), lead: r(".confidential-warning-lead"),
      items: sr.querySelectorAll(".confidential-item").length,
      list, preview: r(".preview"), footer: r("footer"), body: r(".body"),
      groups: heads.length,
      groupsVisible: heads.filter((b) => b.top >= list.top - 1 && b.bottom <= list.bottom + 1).length,
      vh: innerHeight,
    };
  });
}

// 枠の中の i 番目の記述を、スクロールして枠の中に全部見せられるか
function reachItem(p, i) {
  return p.evaluate((n) => {
    const sr = document.querySelector('div[data-pii-guard="sidebar"]').shadowRoot;
    const items = [...sr.querySelectorAll(".confidential-item")];
    const it = items[n < 0 ? items.length + n : n];
    it.scrollIntoView({ block: "nearest" });
    const b = it.getBoundingClientRect();
    const c = sr.querySelector(".confidential-warning").getBoundingClientRect();
    return b.top >= c.top - 1 && b.bottom <= c.bottom + 1;
  }, i);
}
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `cw-${n}.png`) }); };

test("T-CW-01 記述が 3 件でも、一覧の分類が 3 つ以上見える (報告された症状)", async () => {
  const p = await openReview(PII + CONF.join(""), 900);
  try {
    const l = await layout(p); await shot(p, "01");
    assert.equal(l.items, 3, "前提: 記述が 3 件");
    assert.ok(l.groups >= 4, `前提: 分類が 4 つ以上 (${l.groups})`);
    assert.ok(l.list.h >= LIST_MIN, `一覧の高さ ${l.list.h} ≥ ${LIST_MIN}`);
    assert.ok(l.groupsVisible >= 3, `全部見える分類 ${l.groupsVisible} ≥ 3`);
  } finally { await p.close(); }
});

test("T-CW-02 記述が 8 件でも枠は伸びず、見出しは見えたまま、最後の記述までスクロールで読める", async () => {
  const p = await openReview(PII + MANY.join(""), 900);
  try {
    const l = await layout(p); await shot(p, "02");
    assert.equal(l.items, 8, "前提: 記述が 8 件");
    assert.ok(l.card.h <= l.vh * CARD_MAX_RATIO + 1, `枠の高さ ${l.card.h} ≤ ${l.vh * CARD_MAX_RATIO}`);
    assert.ok(l.list.h >= LIST_MIN, `一覧の高さ ${l.list.h}`);
    assert.ok(await reachItem(p, -1), "最後の記述を枠の中に出せる");
    const a = await layout(p);
    assert.ok(a.title.top >= a.card.top && a.lead.bottom <= a.card.bottom, "スクロールしても見出しと説明が枠に残る");
  } finally { await p.close(); }
});

test("T-CW-03 低い画面 (600px) でも一覧が残り、確定ボタンが画面の中にあり、部品が重ならない", async () => {
  const p = await openReview(PII + MANY.join(""), 600);
  try {
    const l = await layout(p); await shot(p, "03");
    const listSeen = Math.min(l.list.bottom, l.body.bottom) - l.list.top;
    assert.ok(listSeen >= 100, `スクロールしなくても見える一覧の高さ ${listSeen} ≥ 100`);
    assert.ok(l.footer.bottom <= l.vh + 1, "確定ボタンの段が画面の中");
    assert.ok(l.card.bottom <= l.list.top + 1 && l.list.bottom <= l.preview.top + 1, "枠・一覧・プレビューが重ならない");
    assert.ok(l.title.h > 0 && l.title.bottom <= l.card.bottom, "枠の見出しが見える");
    assert.ok(await reachItem(p, -1), "最後の記述を枠の中に出せる");
  } finally { await p.close(); }
});

test("T-CW-04 記述が 1 件なら、枠の中でスクロールせずに理由まで見える", async () => {
  const p = await openReview(PII + CONF[0], 900);
  try {
    const l = await layout(p); await shot(p, "04");
    assert.equal(l.items, 1);
    const seen = await p.evaluate(() => {
      const sr = document.querySelector('div[data-pii-guard="sidebar"]').shadowRoot;
      const w = sr.querySelector(".confidential-why").getBoundingClientRect(), c = sr.querySelector(".confidential-warning").getBoundingClientRect();
      return w.height > 0 && w.bottom <= c.bottom + 1;
    });
    assert.ok(seen, "理由がスクロールなしで見える");
  } finally { await p.close(); }
});

test("T-CW-05 記述が無いときは枠が出ず、一覧とプレビューが両方見える", async () => {
  const p = await openReview(PII, 900);
  try {
    const l = await layout(p); await shot(p, "05");
    assert.equal(l.card, null);
    assert.ok(l.list.h >= LIST_MIN && l.preview.h >= 60 && l.preview.bottom <= l.footer.top + 1, JSON.stringify(l));
  } finally { await p.close(); }
});

test("T-CW-06 枠の中に続きがあるときだけ目印が出て、最後まで読むと消える", async () => {
  const cue = (p) => p.evaluate(() => {
    const e = document.querySelector('div[data-pii-guard="sidebar"]').shadowRoot.querySelector(".confidential-more");
    return !!e && e.getBoundingClientRect().height > 0;
  });
  let p = await openReview(PII + CONF.join(""), 900);
  try {
    assert.equal(await cue(p), true, "3 件目が隠れているあいだは目印が出る");
    await p.evaluate(() => { const l = document.querySelector('div[data-pii-guard="sidebar"]').shadowRoot.querySelector(".confidential-list"); l.scrollTop = l.scrollHeight; });
    await sleep(200);
    assert.equal(await cue(p), false, "最後まで読むと消える");
  } finally { await p.close(); }
  p = await openReview(PII + CONF[0], 900);
  try { assert.equal(await cue(p), false, "1 件で全部見えているときは出ない"); } finally { await p.close(); }
});
