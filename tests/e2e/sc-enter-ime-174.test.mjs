// tests/e2e/sc-enter-ime-174.test.mjs — 保護入力欄の Enter を、変換の確定と送信に正しく振り分ける (1.7.4、D-SC-46)
//
// 1.7.1〜1.7.3 は「keyCode が 229 の Enter」と「拡張が覚えている変換中の印」だけで送信を止めていた。
// Windows で IME の状態が崩れると、変換していないのに Enter が 229 で届いたり、変換の終わり
// (compositionend) が届かずに印が残ったりして、Enter で送れなくなる (送信ボタンでは送れる)。
// 判定を「ブラウザが変換中と言っているか (isComposing)」と「変換が終わった直後か」に替える。
//
// JSTQB のデシジョンテーブル (Enter の keydown の条件 → 期待):
// | id      | isComposing | 変換の終わりからの時間 | keyCode | 印 (composing) | 期待     |
// | T-EN-01 | false       | 変換なし               | 229     | なし           | 送る     |
// | T-EN-02 | false       | 変換なし (2 通目)      | 229     | なし           | 送る     |
// | T-EN-03 | true        | 変換中                 | 229     | あり           | 送らない |
// | T-EN-04 | false       | 終わった直後 (<50 ms)  | 229     | なし           | 送らない |
// | T-EN-05 | false       | 変換なし               | 13      | 残ったまま     | 送る     |
// | T-EN-06 | Shift+Enter | -                      | 13      | なし           | 改行     |
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, sleep } from "../fixtures/harness.mjs";

let h;
before(async () => { h = await launch({ storage: { enabled: true, secureComposerEnabled: true, piiSendWarning: false, __pii_guard_e2e: true } }); });
after(async () => { if (h) await h.close(); });

const sent = () => h.server.byKind("conversation").length;
const value = (frame) => frame.evaluate(() => document.getElementById("editor").value);

// IME が処理したキーとして届く Enter (keyCode 229)。文字は入らない (rawKeyDown は文字を作らない)
async function enter229(cdp) {
  await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
}

async function open(path = "/?variant=thread2026") {
  const page = await h.openChat(path);
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame, "保護入力欄が準備できない");
  await sleep(800);
  const cdp = await page.context().newCDPSession(page);
  return { page, frame, cdp };
}

test("T-EN-01 変換していないのに Enter が 229 で届いても、送る", async () => {
  h.server.clear();
  const { page, frame, cdp } = await open();
  try {
    await h.type(page, frame, "hello");
    await enter229(cdp);
    await sleep(2500);
    assert.equal(sent(), 1, `送られていない (${sent()} 回)`);
    assert.equal(await value(frame), "", "下書きが残っている");
  } finally { await cdp.detach().catch(() => {}); await page.close(); }
});

test("T-EN-02 1 通目のあと ChatGPT が入力欄を作り直しても、2 通目を 229 の Enter で送れる", async () => {
  h.server.clear();
  const { page, frame, cdp } = await open("/?variant=thread2026&navOnSend=1");
  try {
    await h.type(page, frame, "first");
    await h.enterNoConfirm(page, frame);
    await sleep(2500);
    assert.equal(sent(), 1, "前提: 1 通目が送られている");
    const f2 = await h.waitSecureReady(page, 10000);
    await h.type(page, f2, "second");
    await enter229(cdp);
    await sleep(2500);
    assert.equal(sent(), 2, `2 通目が送られていない (${sent()} 回)`);
  } finally { await cdp.detach().catch(() => {}); await page.close(); }
});

test("T-EN-03 変換中の Enter (確定) では送らない", async () => {
  h.server.clear();
  const { page, frame, cdp } = await open();
  try {
    await frame.locator("#editor").click();
    await cdp.send("Input.imeSetComposition", { text: "てすと", selectionStart: 3, selectionEnd: 3 });
    await sleep(150);
    await enter229(cdp);                                   // 変換中に届く確定の Enter
    await cdp.send("Input.insertText", { text: "テスト" });  // 確定
    await sleep(2000);
    assert.equal(sent(), 0, "変換の確定で送られた");
    assert.equal(await value(frame), "テスト", "確定した文が残っていない");
  } finally { await cdp.detach().catch(() => {}); await page.close(); }
});

test("T-EN-04 変換が終わった直後に 229 で届く Enter (確定の Enter) では送らない", async () => {
  h.server.clear();
  const { page, frame, cdp } = await open();
  try {
    await frame.locator("#editor").click();
    await cdp.send("Input.imeSetComposition", { text: "てすと", selectionStart: 3, selectionEnd: 3 });
    await sleep(150);
    await cdp.send("Input.insertText", { text: "テスト" }); // 変換が先に終わる IME
    await enter229(cdp);                                  // その直後に届く確定の Enter
    await sleep(2000);
    assert.equal(sent(), 0, "変換の確定の直後の Enter で送られた");
    assert.equal(await value(frame), "テスト");
  } finally { await cdp.detach().catch(() => {}); await page.close(); }
});

test("T-EN-05 変換の終わりが届かずに変換中の印が残っても、変換していない Enter で送る", async () => {
  h.server.clear();
  const { page, frame, cdp } = await open();
  try {
    await h.type(page, frame, "stuck");
    // compositionstart だけが届き、compositionend が届かなかった状態
    await frame.evaluate(() => document.getElementById("editor").dispatchEvent(new CompositionEvent("compositionstart", { data: "" })));
    await frame.locator("#editor").press("Enter");
    await sleep(2500);
    assert.equal(sent(), 1, `送られていない (${sent()} 回)`);
  } finally { await cdp.detach().catch(() => {}); await page.close(); }
});

test("T-EN-06 Shift+Enter は改行で、送らない", async () => {
  h.server.clear();
  const { page, frame, cdp } = await open();
  try {
    await h.type(page, frame, "a");
    await frame.locator("#editor").press("Shift+Enter");
    await frame.locator("#editor").pressSequentially("b");
    await sleep(1500);
    assert.equal(sent(), 0, "Shift+Enter で送られた");
    assert.equal(await value(frame), "a\nb");
  } finally { await cdp.detach().catch(() => {}); await page.close(); }
});
