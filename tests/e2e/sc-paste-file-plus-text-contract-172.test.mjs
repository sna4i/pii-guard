// tests/e2e/sc-paste-file-plus-text-contract-172.test.mjs — RED-D contract: file + text を貼ったときの契約 (F-SC-31)
//
// spec (pii-guard-internal/docs/release-1.7.1.md L367, F-SC-31): 文字を含まないファイルや画像は添付の見張りを通す。
// 文字も一緒に貼ったとき (Excel のセルなど) は、今までどおり文字だけを貼る。
// → 契約は 2 つ: (1) file+text では添付が走らない (F-SC-31)、(2) 文字は editor に入る (insert)。
// (2) は現行で RED: handler は file+text で早期 return (secure-composer.js L411) し、default insert に投げる。
// headless では synthetic paste の default insert が走らない (memory: headless-measurement-limits) ので、明示 insert が契約。
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, makeCanary, sleep } from "../fixtures/harness.mjs";

let h;
before(async () => { h = await launch({ storage: { enabled: true, secureComposerEnabled: true, __pii_guard_e2e: true } }); });
after(async () => { if (h) await h.close(); });

test("RED-D contract: file + text を貼ったら添付は走らず、文字だけが editor に入る (F-SC-31)", async () => {
  await h.setStorage({ enabled: true });
  h.server.clear();
  const page = await h.openChat("/?variant=thread2026");
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame, "Secure Composer が立ち上がっていない");
  await sleep(1500);

  const canary = makeCanary("FILEPLUS");
  const cellText = `${canary} のセル`;
  const r = await frame.evaluate(({ name, mime, fileBody, text }) => {
    const ed = document.getElementById("editor");
    ed.focus();
    const dt = new DataTransfer();
    dt.items.add(new File([fileBody], name, { type: mime }));   // maskable な text/plain のファイル (確認は出ない)
    dt.setData("text/plain", text);
    const e = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    ed.dispatchEvent(e);
    return { prevented: e.defaultPrevented, value: ed.value, files: dt.files.length, types: Array.from(dt.types) };
  }, { name: "memo.txt", mime: "text/plain", fileBody: "file body", text: cellText });
  await sleep(2500);

  const attached = await page.evaluate(() => window.__mock ? window.__mock.events.filter((e) => e.type === "attach-upload").map((e) => e.name) : null);
  console.log(`  RED-D: prevented=${r.prevented} editor="${r.value}" types=${JSON.stringify(r.types)} files=${r.files} attach=${JSON.stringify(attached)}`);
  assert.ok(attached !== null, "mock の event が読めていない (対照: attach-upload の event が 1 件も無いのは読めない 0 かもしれない)");
  assert.deepEqual(attached, [], "F-SC-31 に反して file+text で添付が走った");
  assert.ok(r.prevented, "handler が file+text を処理していない (早期 return、default insert に投げる)");
  assert.ok(r.value.includes(canary), "文字だけが editor に入っていない (F-SC-31 の『文字だけを貼る』)");
});
