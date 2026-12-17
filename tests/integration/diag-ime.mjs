// /tmp .../diag-ime.mjs — 送信のあと、入力欄が作り直されてフォーカスされた直後に、クリックせずに打つと
// どこに入るか、focus の道がどうなるかを記録する (IME そのものは headless では測れないので道だけ見る)
import { launch, sleep } from "../fixtures/harness.mjs";

const h = await launch({ storage: { enabled: true, secureComposerEnabled: true, __pii_guard_e2e: true } });
try {
  const page = await h.openChat("/?variant=thread2026&navOnSend=1");
  const frame = await h.waitSecureReady(page, 10000);
  console.log("ready:", !!frame);
  await sleep(800);
  await page.evaluate(() => {
    window.__trace = [];
    document.addEventListener("focusin", (e) => window.__trace.push(e.target.tagName + (e.target.id ? "#" + e.target.id : "")), true);
  });
  // 利用者の操作の代わり: 保護入力欄をクリックして打ち、Enter で送る
  await h.type(page, frame, "山田太郎 090-1234-5678 の件で連絡します");
  await page.evaluate(() => { window.__trace.length = 0; });
  await h.enter(page, frame);
  await sleep(2500); // 送信 → 作り直し → ChatGPT がフォーカス
  const st = await frame.evaluate(() => document.documentElement.dataset.state).catch(() => "(frame gone)");
  const traceAfterSend = await page.evaluate(() => window.__trace.slice());
  // クリックせずに打つ (利用者の「続けて打つ」)
  await page.keyboard.type("続けて打ったよ", { delay: 30 });
  await sleep(600);
  const inFrame = await frame.evaluate(() => document.getElementById("editor").value).catch(() => null);
  const inNative = await h.nativeText(page);
  const pageFocus = await page.evaluate(() => ({
    active: document.activeElement.tagName + (document.activeElement.id ? "#" + document.activeElement.id : ""),
    sc: !!document.querySelector('[data-sc-covered]'),
  }));
  // そのあとクリックして打つ
  await h.type(page, frame, "クリックして打った");
  await sleep(500);
  const inFrame2 = await frame.evaluate(() => document.getElementById("editor").value).catch(() => null);
  const inNative2 = await h.nativeText(page);
  console.log(JSON.stringify({ st, traceAfterSend, inFrame, inNative, pageFocus, inFrame2, inNative2 }, null, 1));
} finally {
  await h.close();
}
