// tests/e2e/sc-focus-contract-172.test.mjs — RED-A・RED-B contract: focus の道の契約 (P-SC-28)
//
// これらは契約テストで、IME の効果は測れない (headless に window focus が無く、IsViewFocused と DOM の hasFocus は別概念)。
// adapter は ISOLATED world (content.js) にあるので、HTMLElement.prototype.focus を MAIN world で patch しても
// adapter の call は見えない。跨げるもの (world Independent) は focus event: どちらの world が focus を動かしても
// focusin は DOM に走る。だから A は「code が作った focus event」を page 側の listener で読む。
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, sleep } from "../fixtures/harness.mjs";

const NATIVE = '#composer-root div.ProseMirror[contenteditable="true"], #composer-root form textarea';

let h;
before(async () => { h = await launch({ storage: { enabled: true, secureComposerEnabled: true, __pii_guard_e2e: true } }); });
after(async () => { if (h) await h.close(); });


async function openReady() {
  const page = await h.openChat("/?variant=thread2026");
  const frame = await h.waitSecureReady(page, 10000);
  assert.ok(frame, "Secure Composer が立ち上がっていない");
  await sleep(1500); // 見張りの貼り付け (focusin・keydown)
  await page.evaluate(() => {
    window.__trace = [];
    document.addEventListener("focusin", (e) => {
      window.__trace.push({ tag: e.target.tagName, editable: e.target.isContentEditable || e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT" });
    }, true);
  });
  return { page, frame };
}

test("RED-A contract: focus の道で、entry のあと code が page 側の編集要素への focus を 1 回作る", async () => {
  const { page, frame } = await openReady();
  // 計測の型: focus は DOM の焦点が「変わった」ときに event として出る。同じ要素に focus() を呼び直すと event が
  // 出ないことがある (mock では entry の時点で activeElement が既に IFRAME)。だから道は focus を 3 段階で組む:
  //   1 probe (非編集) → 2 entry (編集要素、利用者のクリックの代わり) → 3 code が作る focus
  // code が作る focus は entry の event のあとに記録される。entry 自身の editable を contract に数えない。
  const trace = await page.evaluate(async (sel) => {
    const probe = document.createElement("button");
    probe.id = "__probe_non_editable";
    document.body.appendChild(probe);
    probe.focus();                                  // 1: 非編集 (対照、event が出る)
    const el = document.querySelector(sel);
    el.focus();                                     // 2: entry (編集要素)。adapter の focusin listener が走る
    await new Promise((r) => setTimeout(r, 300));   // 3: code が作る focus を待つ (同じ event loop 内でも可)
    probe.remove();
    return window.__trace;
  }, NATIVE);
  await page.close();
  console.log(`  RED-A trace: ${JSON.stringify(trace)}`);
  assert.ok(trace.length >= 3, `listener が code の focus を読んでいない (trace ${trace.length} 件: 対照が効いていない)`);
  assert.ok(trace[0].tag === "BUTTON" && !trace[0].editable, "対照 1: probe (非編集) の focus が記録されていない");
  assert.ok(trace[1].editable, "対照 2: entry (編集要素) の focus が記録されていない");
  assert.ok(trace.some((t) => t.tag === "IFRAME"), "対照 3: code が iframe へ focus を移す event が記録されていない (道が走っていない)");
  const codeEvents = trace.slice(2);
  assert.ok(codeEvents.some((t) => t.editable), "code が page 側の編集要素への focus を作っていない (iframe へ直行 = IME の型が NONE で決まる)");
});

test("RED-B contract: boundary の focus を处理したあと、frame の activeElement が #editor", async () => {
  let red = 0;
  const denom = 5;
  for (let i = 1; i <= denom; i++) {
    const { page, frame } = await openReady();
    await frame.evaluate(() => { document.body.focus(); });
    await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      el.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    }, NATIVE);
    await sleep(600); // boundary の message が frame に届いて handler が走る
    const a = await frame.evaluate(() => ({ tag: document.activeElement ? document.activeElement.tagName : null, id: document.activeElement ? document.activeElement.id : null }));
    console.log(`  RED-B trial ${i}: frame activeElement = ${a.tag}${a.id ? "#" + a.id : ""}`);
    if (!(a.tag === "TEXTAREA" && a.id === "editor")) red++;
    await page.close();
  }
  assert.equal(red, 0, `${denom} trial 中 ${red} 回、frame の activeElement が #editor じゃない`);
});
