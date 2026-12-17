// tests/e2e/sc-expanded-175.test.mjs — ChatGPT の入力欄を広げたとき、保護入力欄もそこまで伸びる
// (1.7.5、D-SC-47、T-EX-01〜07)。
//
// 1.7.4 までは、ChatGPT の入力欄の見えている高さを保護入力欄の上限に渡し、保護入力欄はその上限に収めた高さだけを
// 返していた。一度低い高さを上限にすると、返る高さも低いままになり、あとから場所が広がっても伸びなかった。
// 実物で確かめた形 (2026-12-16、ログインなし): 「メッセージ入力欄を拡大表示」を押すと、入力欄の箱が画面いっぱい近くまで
// 広がり、中身が短くても入力欄はその高さを保つ。ログインありの広げたときの DOM は確かめていないので、
// 箱だけが広がる形 (box) と、入力欄も箱いっぱいに伸びる形 (fill) の両方を試す。
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, sleep } from "../fixtures/harness.mjs";

let h;
before(async () => { h = await launch({ storage: { enabled: true, secureComposerEnabled: true } }); });
after(async () => { if (h) await h.close(); });

const LINES = Array.from({ length: 60 }, (_, i) => `${i + 1} 行目の文です`).join("\n");
const CSS = {
  box: "body.qa-expanded [data-composer-input-layout]{height:70vh!important;max-height:none!important}",
  fill: "body.qa-expanded [data-composer-input-layout]{height:70vh!important;max-height:none!important;display:flex;flex-direction:column} body.qa-expanded [data-composer-input-layout]>*{flex:1 0 auto}",
};
async function open(variant, css) {
  const page = await h.openChat(`/?variant=${variant}`);
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame, "Secure Composer が立ち上がっていない");
  if (css) await page.addStyleTag({ content: css });
  await sleep(400);
  return { page, frame };
}
async function write(frame, text) {
  const ta = frame.locator("textarea");
  await ta.click();
  await ta.evaluate((e, t) => { e.focus(); document.execCommand("insertText", false, t); }, text);
  await sleep(900);
}
const expand = async (page, on) => { await page.evaluate((v) => document.body.classList.toggle("qa-expanded", v), on); await sleep(1500); };
async function size(page, frame) {
  const pg = await page.evaluate(() => {
    const r = (e) => { const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, h: b.height }; };
    return { host: r(document.querySelector("[data-pii-guard-secure]")), box: r(document.querySelector("[data-composer-input-layout]")), vh: innerHeight };
  });
  return { ...pg, ta: await frame.evaluate(() => document.getElementById("editor").getBoundingClientRect().height) };
}
const within = (s) => s.host.top >= s.box.top - 1 && s.host.bottom <= s.box.bottom + 1;

for (const [n, variant, css] of [["01", "thread2026", "box"], ["02", "thread2026", "fill"], ["03", "single2026", "box"]]) {
  test(`T-EX-${n} 長い文を書いてから広げると箱いっぱいに伸び、戻すと元の高さに戻る (${variant}・${css})`, async () => {
    const { page, frame } = await open(variant, CSS[css]);
    try {
      await write(frame, LINES);
      const a = await size(page, frame);
      assert.ok(a.box.h < a.vh * 0.45, `前提: 広げる前の箱は低い ${JSON.stringify(a)}`);
      await expand(page, true);
      const b = await size(page, frame);
      assert.ok(b.box.h > b.vh * 0.6, `前提: 箱が広がった ${JSON.stringify(b)}`);
      assert.ok(b.host.h >= b.box.h - 24 && b.ta >= b.box.h - 24, `箱いっぱいに伸びる ${JSON.stringify(b)}`);
      assert.ok(within(b), `箱からはみ出さない ${JSON.stringify(b)}`);
      await expand(page, false);
      const c = await size(page, frame);
      assert.ok(Math.abs(c.host.h - a.host.h) <= 2 && Math.abs(c.ta - a.ta) <= 2 && within(c), `元の高さに戻る ${JSON.stringify({ a, c })}`);
    } finally { await page.close(); }
  });
}

test("T-EX-04 伸びきる前の低い高さを一度見ても、場所が空けばそこまで伸びる", async () => {
  const { page, frame } = await open("thread2026", "body.qa-low [data-composer-input-layout]{max-height:80px!important}");
  try {
    await page.evaluate(() => document.body.classList.add("qa-low"));
    await write(frame, LINES);
    const a = await size(page, frame);
    assert.ok(a.host.h <= 81, `前提: 低く押さえられている ${JSON.stringify(a)}`);
    await page.evaluate(() => document.body.classList.remove("qa-low"));
    await sleep(1500);
    const b = await size(page, frame);
    assert.ok(b.ta >= 190 && within(b), `ChatGPT の上限まで伸びる ${JSON.stringify(b)}`);
  } finally { await page.close(); }
});

test("T-EX-05 広げたまま送る前に文を消すと、付けた高さが残らない", async () => {
  const { page, frame } = await open("thread2026", CSS.box);
  try {
    await write(frame, LINES);
    await expand(page, true);
    await frame.locator("textarea").press("Control+A");
    await frame.locator("textarea").press("Delete");
    await expand(page, false);
    const st = await page.evaluate(() => { const s = document.querySelector("#prompt-textarea").style; return [s.minHeight, s.height, s.overflow].join("|"); });
    assert.equal(st, "||", "ChatGPT の入力欄に style が残らない");
    const c = await size(page, frame);
    assert.ok(c.host.h < 60, JSON.stringify(c));
  } finally { await page.close(); }
});

// ---- 1 行から始めて、文の量に応じて行を増減する ----
const look = (page) => page.evaluate(() => ({
  lay: document.querySelector("[data-composer-input-layout]").getAttribute("data-composer-input-layout"),
  host: document.querySelector("[data-pii-guard-secure]").getBoundingClientRect().height,
  paragraphs: document.querySelectorAll("#prompt-textarea > p").length,
}));
async function replace(frame, text) {
  await frame.locator("textarea").evaluate((e, t) => { e.focus(); e.select(); document.execCommand("insertText", false, t); }, text);
  await sleep(700);
}

test("T-EX-06 空なら 1 行、増やすとその行数ぶん伸び、減らすと空にしなくても 1 行に戻る", async () => {
  const { page, frame } = await open("single2026", "");
  try {
    const empty = await look(page);
    assert.equal(empty.lay, "single-line");
    const hs = [];
    for (const n of [1, 2, 3, 5]) { await replace(frame, Array(n).fill("行です").join("\n")); hs.push((await look(page)).host); }
    assert.ok(Math.abs(hs[0] - empty.host) <= 2, `1 行は空と同じ高さ ${hs}`);
    assert.ok(hs[1] > hs[0] && Math.abs(hs[2] - hs[1] - 24) <= 2 && Math.abs(hs[3] - hs[2] - 48) <= 2, `行数ぶん伸びる ${hs}`);
    await replace(frame, "あ");
    const back = await look(page);
    assert.deepEqual([back.lay, back.paragraphs], ["single-line", 1], "1 文字に減らすと 1 行の並びに戻る");
    assert.ok(Math.abs(back.host - empty.host) <= 2, JSON.stringify(back));
  } finally { await page.close(); }
});

test("T-EX-07 1 行に収まるかどうかの境目で、並びが行ったり来たりしない", async () => {
  const { page, frame } = await open("single2026", "");
  try {
    await frame.locator("textarea").click();
    await page.evaluate(() => {
      const b = document.querySelector("[data-composer-input-layout]"); window.__flips = [];
      new MutationObserver(() => { const v = b.getAttribute("data-composer-input-layout"); if (v !== window.__flips.at(-1)) window.__flips.push(v); }).observe(b, { attributes: true, attributeFilter: ["data-composer-input-layout"] });
    });
    const ta = frame.locator("textarea");
    for (let i = 0; i < 60; i++) { await ta.press("w"); await sleep(40); }
    for (let i = 0; i < 25; i++) { await ta.pressSequentially("あ"); await sleep(60); }
    await sleep(1000);
    assert.deepEqual(await page.evaluate(() => window.__flips), ["multiline"], "増やす間に替わるのは 1 回だけ");
    for (let i = 0; i < 70; i++) { await ta.press("Backspace"); await sleep(50); }
    await sleep(1000);
    assert.deepEqual(await page.evaluate(() => window.__flips), ["multiline", "single-line"], "減らす間に戻るのも 1 回だけ");
    assert.equal(await frame.evaluate(() => document.getElementById("editor").value), "w".repeat(15), "下書きは変わらない");
  } finally { await page.close(); }
});
