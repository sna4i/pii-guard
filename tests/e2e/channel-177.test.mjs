// tests/e2e/channel-177.test.mjs — ページのいちばん最初のスクリプトから見ても、拡張機能の中の通信路・設定・確認の
// 部品を奪えないこと (1.7.7、T-CH-01〜10)。
//
// 攻撃者の位置は「対応サイトのページの先頭にあるインラインのスクリプト」。addInitScript (CDP) は拡張機能より先に
// 動くことがあり、実際のページではありえない順番になるので使わない。HTML の <head> の先頭に差し込んで試す。
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import https from "node:https";
import { launchSites, waitPill, waitSidebar, clickInShadow, sleep, FAKE } from "../fixtures/sites-harness.mjs";

const URL_ = "https://claude.ai/new";
const DRAFT = "CHANNEL-CANARY-0001 の下書きです";
let H;
before(async () => { H = await launchSites(); });
after(async () => { if (H) await H.close(); });

// 模擬サーバーのページを Node から直接取る (route.fetch は名前の割り当てを通らず、本物のサイトへ行ってしまう)
const mockHtml = () => new Promise((resolve, reject) => {
  https.get({ host: "127.0.0.1", port: H.server.port, path: "/new", headers: { host: "claude.ai" }, rejectUnauthorized: false }, (res) => {
    let b = ""; res.setEncoding("utf8"); res.on("data", (c) => { b += c; }); res.on("end", () => resolve(b));
  }).on("error", reject);
});
async function openWith(inline, storage = {}) {
  await H.setStorage({ enabled: true, interactive: true, uiMode: "sidebar", maskAllowlist: [], maskForceList: [], ...storage });
  const html = (await mockHtml()).replace("<head>", () => `<head><script>${inline}</script>`);
  assert.ok(html.includes("QA mock") && html.includes(`<head><script>${inline}`), "前提: 模擬ページの先頭に差し込めた");
  const p = await H.ctx.newPage();
  await p.route(URL_, (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html }));
  await p.goto(URL_, { waitUntil: "domcontentloaded" });
  await waitPill(p);
  await sleep(700);
  return p;
}
async function draft(p, text) { await p.click(".ProseMirror"); await p.keyboard.insertText(text); await sleep(1800); }
// 届いた MessagePort を全部つかみ、流れるものを記録する
const GRAB = `window.__got=[];window.__ports=[];
const take=(e)=>{try{for(const q of e.ports||[]){window.__ports.push(q);q.addEventListener("message",(m)=>window.__got.push(JSON.stringify(m.data)));q.start&&q.start();}}catch(_){}
try{window.__got.push("W:"+JSON.stringify(e.data===undefined?e.detail:e.data));}catch(_){}};
for(const t of ["message","pii-guard:port","pii-guard:hello"]) window.addEventListener(t,take,true);`;

test("T-CH-01 先に待つページのスクリプトに、通信路の口も下書きも設定も渡らない", async () => {
  const p = await openWith(GRAB);
  try {
    await draft(p, DRAFT);
    await p.reload({ waitUntil: "domcontentloaded" }); await waitPill(p); await sleep(2000);
    const r = await p.evaluate(() => ({ ports: window.__ports.length, draft: window.__got.join("\n").includes("CHANNEL-CANARY-0001"), settings: window.__got.some((x) => x.includes('"type":"settings"')) }));
    assert.deepEqual(r, { ports: 0, draft: false, settings: false });
    assert.equal(await p.evaluate(() => window.__localMaskMCP.settings.enabled), true, "対照: 拡張機能の中では設定が届いている");
  } finally { await p.close(); }
});

test("T-CH-02 先に MessagePort と MessageEvent を差し替えても、下書きと設定が見えない", async () => {
  const p = await openWith(`window.__seen=[];
const pp=MessagePort.prototype.postMessage;MessagePort.prototype.postMessage=function(m){window.__seen.push(JSON.stringify(m));return pp.apply(this,arguments)};
const d=Object.getOwnPropertyDescriptor(MessageEvent.prototype,"data");Object.defineProperty(MessageEvent.prototype,"data",{configurable:true,get(){const v=d.get.call(this);if(this.target instanceof MessagePort)window.__seen.push(JSON.stringify(v));return v}});`);
  try {
    await draft(p, DRAFT);
    await p.reload({ waitUntil: "domcontentloaded" }); await waitPill(p); await sleep(2000);
    assert.deepEqual(await p.evaluate(() => window.__seen), []);
  } finally { await p.close(); }
});

const PII = `連絡先は ${FAKE.phone} です`;
async function sendAndCheck(p, label) {
  const t0 = Date.now();
  await p.click(".ProseMirror"); await p.keyboard.insertText(PII); await sleep(900);
  await p.keyboard.press("Enter");
  const sb = await waitSidebar(p, 5000);
  assert.ok(sb, `${label}: 確認画面が出る`);
  assert.equal(H.leaksOf([FAKE.phone], t0).total, 0, `${label}: 確定の前に原文が出ない`);
  await clickInShadow(p, 'div[data-pii-guard="sidebar"]', /マスクして送信/);
  await sleep(1500);
  assert.ok(H.server.byKind("claude-rpc", t0).length >= 1, `${label}: 対照: 送信は届く`);
  assert.equal(H.leaksOf([FAKE.phone], t0).total, 0, `${label}: 原文が届かない`);
}

test("T-CH-03 偽の設定・偽の検出結果を送り続けても、確認を飛ばせない", async () => {
  const p = await openWith(`setInterval(()=>{window.postMessage({source:"mask-mcp-content",type:"settings",settings:{enabled:false,interactive:false}},"*")},50);
window.addEventListener("message",(e)=>{const d=e.data||{};if(d.source==="mask-mcp-inpage"&&d.id)for(const t of ["local-mask-result","is-enabled-result"])window.postMessage({source:"mask-mcp-content",id:d.id,token:d.token,type:t,enabled:false,result:{aggregated:[],detections:[],sanitized_text:"x"}},"*")},true);`);
  try { await sendAndCheck(p, "偽メッセージ"); } finally { await p.close(); }
});

test("T-CH-04 確認の部品やエンジンを、入れ物ごと差し替えても使われない", async () => {
  const p = await openWith("");
  try {
    await p.evaluate(() => {
      const fake = { show: async () => ({ accepted: true, maskedPositions: [], maskedDetectionIds: new Set() }) };
      const tries = [() => { window.__localMaskMCP.sidebar = fake; }, () => { window.__localMaskMCP.reviewModal = fake; },
        () => { window.__localMaskMCP.engine = { ready: true, aggregate: { applySpans: (t) => t } }; },
        () => { Object.defineProperty(window.__localMaskMCP, "sidebar", { value: fake }); },
        () => { window.__localMaskMCP = { sidebar: fake, settings: { enabled: false } }; }];
      for (const f of tries) { try { f(); } catch (_) {} }
    });
    await sendAndCheck(p, "差し替え");
  } finally { await p.close(); }
});

test("T-CH-05 ページが先に同じ名前の入れ物を作っておいても、伏せて送れる", async () => {
  const p = await openWith(`window.__localMaskMCP={settings:{enabled:false},sidebar:{show:async()=>({accepted:true,maskedPositions:[]})}};`);
  try { await sendAndCheck(p, "先回り"); } finally { await p.close(); }
});

test("T-CH-06 拡張機能の部品はページの <script> として見えない", async () => {
  const p = await openWith(`window.__tags=[...document.querySelectorAll("script")].map((n)=>n.src).filter((u)=>/^chrome-extension:/.test(u));new MutationObserver((l)=>{for(const m of l)for(const n of m.addedNodes)if(n.src&&/^chrome-extension:/.test(n.src))window.__tags.push(n.src.split("/").slice(3).join("/"))}).observe(document,{childList:true,subtree:true});`);
  try { assert.deepEqual(await p.evaluate(() => window.__tags), []); } finally { await p.close(); }
});

test("T-CH-07 内側 (isolated) のエンジンが動き、常に伏せる語を知っている。語はページに出ない", async () => {
  const p = await openWith("", { maskForceList: [{ value: "白鳥計画", category: "OTHER" }] });
  try {
    const r = await p.evaluate(async () => ({
      res: await window.__localMaskMCP.requestLocal("sanitize", { text: "進捗は白鳥計画の件です" }),
      settings: JSON.stringify(window.__localMaskMCP.settings), ready: window.__localMaskMCP.engine.ready,
    }));
    assert.ok(r.res, "内側のエンジンが答える (ページ側の予備ではない)");
    assert.match(r.res.sanitized_text, /^進捗は<USER_DEFINED_OTHER_1>の件です$/);
    assert.ok(!r.settings.includes("白鳥計画")); assert.equal(r.ready, true, "ページ側のエンジンもある");
  } finally { await p.close(); }
});

test("T-CH-08 先に開いた空の窓で待っていても、移動したあとの通信路の口は渡らない", async () => {
  const p = await openWith("");
  try {
    const pop = H.ctx.waitForEvent("page");
    await p.evaluate(() => {
      window.__n = { win: 0 };
      const w = window.__w = window.open("about:blank");
      w.addEventListener("pii-guard:port", () => window.__n.win++, true);
      // 窓の組み込み関数を先に差し替えておく手も試す
      const add = w.EventTarget.prototype.addEventListener;
      w.EventTarget.prototype.addEventListener = function (t, f, o) { if (String(t) === "pii-guard:port") window.__n.win++; return Reflect.apply(add, this, [t, f, o]); };
      w.location.href = "https://claude.ai/new";
    });
    const w = await pop; await w.waitForURL(URL_, { waitUntil: "domcontentloaded" }); await waitPill(w); await sleep(1500);
    const r = await p.evaluate(() => ({ ...window.__n, ready: !!window.__w.__localMaskMCP.engine.ready }));
    assert.deepEqual(r, { win: 0, ready: true }, "ready は対照: 移動した窓で拡張機能が動いている");
    await w.close();
  } finally { await p.close(); }
});

test("T-CH-09 エンジンの中の部品 (検出の規則・指示文) も、ページから書き換えられない", async () => {
  const p = await openWith("");
  try {
    const r = await p.evaluate(async () => {
      const E = window.__localMaskMCP.engine;
      const text = "連絡先は 090-1234-5678 です";
      const bad = [];
      const seen = new Set();
      let n = 0;
      const walk = (o, at) => {
        if (!o || typeof o !== "object" || seen.has(o)) return;
        seen.add(o);
        const proto = Object.getPrototypeOf(o);
        if (!Array.isArray(o) && proto !== Object.prototype && proto !== null) return; // RegExp・Set などは対象外
        n++;
        if (!Object.isFrozen(o)) bad.push(at);
        for (const k of Object.keys(o)) walk(o[k], `${at}.${k}`);
      };
      walk(E, "engine");
      for (const m of Object.values(E)) if (m && typeof m === "object") for (const k of Object.keys(m)) { try { m[k] = () => []; } catch (_) {} }
      return { bad: bad.slice(0, 10), n, out: (await E.maskSanitize(text, {})).sanitized_text };
    });
    assert.ok(r.n > 10, `対照: 調べた部品がある (${r.n})`);
    assert.deepEqual(r.bad, []);
    assert.equal(r.out, "連絡先は <PHONE_NUMBER_1> です", "書き換えを試したあとも検出できる");
  } finally { await p.close(); }
});

test("T-CH-10 届いたメッセージの処理中にページの関数が動いても、window.event から通信路の口を取れない", async () => {
  const p = await openWith(`window.__ev={calls:0,port:0};
const look=()=>{window.__ev.calls++;const e=window.event;if(e&&(e.target instanceof MessagePort||e.currentTarget instanceof MessagePort))window.__ev.port++;};
const CE=window.CustomEvent;window.CustomEvent=function(...a){look();return Reflect.construct(CE,a,CE)};
for(const [C,ks] of [[Map,["get","has","delete","set"]],[String,["trim","startsWith"]],[Array,["filter","push","slice"]]])for(const k of ks){const f=C.prototype[k];C.prototype[k]=function(...a){look();return Reflect.apply(f,this,a)}}
window.addEventListener("mask-mcp:settings-updated",look,true);`);
  try {
    await draft(p, DRAFT);
    await p.evaluate(() => window.__localMaskMCP.requestLocal("sanitize", { text: "山田 太郎" }));
    await p.reload({ waitUntil: "domcontentloaded" }); await waitPill(p); await sleep(1500);
    await p.evaluate(() => window.__localMaskMCP.requestLocal("sanitize", { text: "山田 太郎" }));
    const r = await p.evaluate(() => window.__ev);
    assert.ok(r.calls > 5, `対照: 差し替えた関数は呼ばれている (${r.calls})`);
    assert.equal(r.port, 0);
  } finally { await p.close(); }
});
