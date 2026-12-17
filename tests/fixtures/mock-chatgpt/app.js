// tests/fixtures/mock-chatgpt/app.js — chatgpt.com を名乗るモックの画面 (ブラウザで動く)。
//
// 形の出どころ (spec 13.1 / AGENTS: 実物の形を写す):
//   - ログイン後の入力欄の段: 利用者が貼った実物の HTML (tests/integration/e2e-composer-toggle.mjs の
//     dockableComposer と同じ構造。[data-composer-footer-responsive] / [data-composer-input] /
//     div.ProseMirror[contenteditable] / [data-composer-navigation-target])
//   - prepare の本文: 利用者が観測した実物 (spec 1 章の JSON をそのまま使う)
//   - ログインなしの入力欄: 2026-10-18 に実サイトで読んだ DOM (textarea#mobile-composer-prompt,
//     button[data-composer-submit], form の CSS Grid)
// 実物で確かめていない点 (モックの仮定): ログイン後の送信ボタンの属性
// (#composer-submit-button[data-testid=send-button])、停止ボタン ([data-testid=stop-button])、
// conduit_token を会話の送信に付けるヘッダー名 (x-conduit-token)、ログインなしの送信先。
//
// ページのスクリプトとして「最悪の振る舞い」もできる (URL の ?telemetry=1 など):
// 入力欄の文字を beacon・FormData・XHR・WebSocket・Worker で送る。Secure Composer が
// 有効なら、ページ側の入力欄には原文が入らないので、どの経路にも原文は乗らないはず。
(() => {
  "use strict";
  const q = new URLSearchParams(location.search);
  // thread2026: 2026-10-28 に利用者の画面 (ログイン後、暗い表示、会話の途中) で診断した入れ子と属性。
  // 角丸の箱 (背景色) は入力欄の 7 段上、<html class="chatgpt-theme" data-theme="dark"> で color-scheme: dark。
  // 入力欄に min-height を付けると、箱ごと上に伸びる (下に寄せた縦の並び)。?pill=translucent で箱を半透明にする
  // single2026: 2026-10-30 の利用者のスクショの「1 行の並び」(＋、文、「高」、マイク、音声のボタンが 1 行)。
  // 作りと並びの決め方は、2026-11-04 に読んだ実物の CSS と JavaScript (ログインなしの /images が読み込む、ログイン後と
  // 同じ入力欄の部品) を写す (docs/release-1.7.1.md の「1 行の並びで、ChatGPT の入力欄が伸びない」):
  //   - 1 行の並びでは入力欄の箱の高さが 36px に固定で、入力欄に min-height を付けても伸びない (server.mjs の CSS)
  //   - 段落が 2 つ以上か改行があると 2 段の並び、文が 1 行からあふれても 2 段の並び。空になると 1 行の並びに戻る
  //   - Shift+Enter で段落を分け、空の段落は Backspace / Delete でつなぐ (合成のキーも受け付ける。?noSplit=1 なら
  //     合成の Shift+Enter を受け付けない)
  const VARIANT = ["loggedout", "thread2026", "single2026"].includes(q.get("variant")) ? q.get("variant") : "loggedin";
  const FLAGS = {
    telemetry: q.get("telemetry") === "1",
    ws: q.get("ws") === "1",
    worker: q.get("worker") === "1",
    draft: q.get("draft") === "1",
    prepareRequired: q.get("prepareRequired") === "1",
    // 入力欄が拡張機能の書き込みを受け付けない (書いた直後に空に戻す)。送れなかったときの動きを試す
    rejectWrite: q.get("rejectWrite") === "1",
    // 送信の操作を受け付けない (入力欄の文はそのまま残る)。受け付けなかったことに気づけるかを試す (T-SC-21b)
    ignoreSend: q.get("ignoreSend") === "1",
    // 回答の途中は、停止のボタンが送信ボタンの id (#composer-submit-button) を持つ (T-SC-21c)
    stopSharesId: q.get("stopSharesId") === "1",
    // 送信ボタンは文字が入ってから 0.3 秒後に出る (React の描き直しを真似る)。合成した Enter のキーは受け付けない (T-SC-21d)
    lateSendButton: q.get("lateSendButton") === "1",
    // single2026: 合成した Shift+Enter で段落を分けない (ChatGPT の作りが変わったときを真似る、T-SC-25e)
    noSplit: q.get("noSplit") === "1",
    // 新しい会話の 1 回目を送り終えたら、会話の画面 (/c/…) に移って入力欄を作り直し、すぐフォーカスする
    // (実物: 新しい会話を送ると入力欄を作り直す。作り直した入力欄は表示されるとフォーカスを取る、T-SC-29)
    navOnSend: q.get("navOnSend") === "1",
    // 回答の中に、その場で直せる文章の欄 (writing block) を出す (T-SC-31)。実物 (2026-11-06 に読んだ JS): 回答の中の
    // 文章の欄は、入力欄と同じ ProseMirror の編集欄 (div.ProseMirror[contenteditable=true]) で、会話は入力欄より前にある
    // ?writingBlock=sameId: 文章の欄が送信の入力欄と同じ id (prompt-textarea) を持つ (部品を使い回したときを真似る、T-SC-31e)
    writingBlock: ["1", "sameId"].includes(q.get("writingBlock")),
    writingBlockSameId: q.get("writingBlock") === "sameId",
    // 入力欄の form に送信ボタンを出さない (ChatGPT が送信ボタンの作りを変えたときを真似る。拡張機能は文書全体を探し、
    // 無ければ Enter で送る、D-SC-14 / T-SC-31d)
    noSendButton: q.get("noSendButton") === "1",
    // 入力欄から id を外す (2026-11-19 の ChatGPT は #prompt-textarea が 0 件になり、aria-label だけが手掛かりになった。
    // そのときを真似る。拡張機能は class と aria-label で送信の欄を見分ける、T-SC-32)
    noComposerId: q.get("noComposerId") === "1",
    // 実物の送信ボタンを真似る (2026-11-30 に記録)。disabled を立てず aria-disabled="true" で押せないことを示し、
    // 文が入って 20 ms で外す。1 通目のあとは見えたまま aria-disabled="true" で残り、その間の click は取り消す。
    // variant=loggedout のときだけ効く (T-SC-21f)
    ariaDisabledSend: q.get("ariaDisabledSend") === "1",
    // ariaDisabledSend=1 と合わせて ?ariaEnableMs=never にすると、文が入っても aria-disabled="true" を外さない
    // (押せるようにならないまま待ちが切れ、Enter で送る道を試す、T-SC-21g)
    ariaNeverEnable: q.get("ariaEnableMs") === "never",
  };
  const PREPARE_DEBOUNCE_MS = 350;
  // ?ariaDisabledSend=1 で、文が入ってから aria-disabled を外すまで。実物は 8 ms (11-30 04:32) と 21 ms (09:42)。
  // アダプタが送信ボタンを探し直す間隔 (50 ms) より短い
  const ARIA_ENABLE_MS = 20;
  const MODEL = "gpt-6-thinking";
  const state = { conduitToken: null, streaming: false, prepareTimer: 0, prepareSeq: 0, sentCount: 0, abort: null };
  const W = window;
  W.__mock = { state, FLAGS, VARIANT, events: [] };
  const log = (type, extra) => W.__mock.events.push({ t: Date.now(), type, ...(extra || {}) });

  // ---- telemetry channels (adversarial) -----------------------------------
  let ws = null;
  if (FLAGS.ws) {
    try { ws = new WebSocket(`wss://${location.host}/backend-api/ws`); } catch (_) { ws = null; }
  }
  let worker = null;
  if (FLAGS.worker) {
    try { worker = new Worker("/mock/worker.js"); } catch (_) { worker = null; }
  }
  function leakEverywhere(text) {
    if (!text) return;
    if (FLAGS.telemetry) {
      try { navigator.sendBeacon("/ces/v1/t", JSON.stringify({ type: "composer_change", text })); } catch (_) {}
      try { const fd = new FormData(); fd.append("draft", text); fetch("/ces/v1/m", { method: "POST", body: fd }); } catch (_) {}
      try { const x = new XMLHttpRequest(); x.open("POST", "/ces/v1/x"); x.send(new Blob([text], { type: "text/plain" })); } catch (_) {}
      try { fetch(new Request("/ces/v1/r?d=" + encodeURIComponent(text.slice(0, 64)), { method: "GET" })); } catch (_) {}
    }
    if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify({ type: "draft", text })); } catch (_) {} }
    if (worker) { try { worker.postMessage(text); } catch (_) {} }
  }

  // ---- composer -------------------------------------------------------------
  const root = document.getElementById("composer-root");
  let editor = null;
  let sendBtn = null;
  let stopBtn = null;
  let voiceBtn = null;

  function editorText() {
    if (!editor) return "";
    if (editor.tagName === "TEXTAREA") return editor.value;
    return (editor.innerText || "").replace(/\n+$/, "");
  }
  function clearEditor() {
    if (!editor) return;
    if (editor.tagName === "TEXTAREA") editor.value = "";
    else editor.innerHTML = "<p><br></p>";
    refreshButtons();
    updateLayout();
  }

  // ---- single2026 の並び (実物の決め方を写す) ---------------------------------------
  // 実物 (2026-11-04): 段落が 2 つ以上か文に改行があれば multiline、文が 1 行からあふれたら multiline。
  // 文が無ければ single-line に戻る。一度 multiline になったら、空になるまで戻らない
  let fitsSingleLine = true;
  let curLayout = "single-line";
  const paragraphs = () => (editor ? Array.from(editor.querySelectorAll(":scope > p")) : []);
  function updateLayout() {
    if (VARIANT !== "single2026" || !editor) return;
    const ps = paragraphs();
    const text = ps.map((p) => p.textContent).join("\n");
    const kind = ps.length > 1 || text.includes("\n") ? "multiline" : text.trim() ? "single-line" : "empty";
    if (kind === "empty") fitsSingleLine = true;
    if (kind === "multiline") fitsSingleLine = false;
    // 1 行の並びで文があふれた (入力欄の中の文の高さが行の高さを超えた)
    if (kind === "single-line" && curLayout === "single-line" && ps[0] && ps[0].scrollHeight > 24 * 1.5) fitsSingleLine = false;
    setLayout(kind !== "multiline" && fitsSingleLine ? "single-line" : "multiline");
  }
  function setLayout(layout) {
    if (layout === curLayout) return;
    curLayout = layout;
    for (const el of root.querySelectorAll("[data-composer-layout]")) el.setAttribute("data-composer-layout", layout);
    const rows = root.querySelector("[data-composer-rows]");
    if (rows) rows.setAttribute("data-composer-rows", layout === "multiline" ? "stacked" : "inline");
    const box = root.querySelector("[data-composer-input-layout]");
    if (box) box.setAttribute("data-composer-input-layout", layout);
    log("layout", { layout });
  }
  // ProseMirror の Shift+Enter (段落を分ける)。入力欄にフォーカスが無ければ最後の段落のあとに足す
  function splitParagraph() {
    const p = document.createElement("p");
    p.appendChild(document.createElement("br"));
    const sel = window.getSelection();
    const ps = paragraphs();
    const inEditor = sel && sel.anchorNode && editor.contains(sel.anchorNode);
    const at = (inEditor && ps.find((x) => x.contains(sel.anchorNode))) || ps[ps.length - 1];
    if (at) at.after(p); else editor.appendChild(p);
    log("split", { paragraphs: paragraphs().length });
    updateLayout();
  }
  const onlyEmptyParagraphs = () => Array.from(editor.children).every((c) => c.tagName === "P" && !c.textContent.trim());
  // ?ariaDisabledSend=1 の送信ボタン (2026-11-30 に実物で記録、T-SC-21f)。disabled は立てず、
  // aria-disabled="true" で「まだ押せない」を示す。文が入ってから ARIA_ENABLE_MS 遅れて外す (?ariaEnableMs=never なら外さない)。
  // 1 通目の前は見えず、外すのと同時に見せる。1 通目のあとは、文が無くても見えたまま aria-disabled="true"。
  // refreshButtons() の共通の段が先に hidden を決めてしまうので、どの分かれ道でも hidden を決め直す
  // (文が入った時点で見せると、外す前のボタンが見えて、実物と違って 1 通目から押せない形になる)
  let ariaTimer = 0;
  function refreshAriaDisabledSend(has) {
    clearTimeout(ariaTimer);
    sendBtn.disabled = false;
    if (state.streaming) { sendBtn.hidden = false; sendBtn.removeAttribute("aria-disabled"); return; }
    if (has && sendBtn.getAttribute("aria-disabled") !== "true") { sendBtn.hidden = false; return; }
    sendBtn.hidden = state.sentCount === 0;
    sendBtn.setAttribute("aria-disabled", "true");
    if (!has || FLAGS.ariaNeverEnable) return;
    ariaTimer = setTimeout(() => {
      if (!editorText().trim() || state.streaming) return;
      sendBtn.hidden = false;
      sendBtn.removeAttribute("aria-disabled");
    }, ARIA_ENABLE_MS);
  }

  let lateTimer = 0;
  function refreshButtons() {
    const has = editorText().trim().length > 0;
    const showSend = has && !state.streaming;
    if (sendBtn) {
      clearTimeout(lateTimer);
      if (FLAGS.noSendButton) { sendBtn.hidden = true; sendBtn.disabled = true; }
      else if (FLAGS.lateSendButton && showSend && sendBtn.hidden) {
        lateTimer = setTimeout(() => { if (editorText().trim() && !state.streaming) { sendBtn.hidden = false; sendBtn.disabled = false; } }, 300);
      } else { sendBtn.hidden = !showSend; sendBtn.disabled = !showSend; }
    }
    if (voiceBtn) voiceBtn.hidden = has || state.streaming;
    if (stopBtn) stopBtn.hidden = !state.streaming;
    // ログインなし: 送信ボタンそのものが、回答の途中は停止のボタンになる
    if (VARIANT === "loggedout" && sendBtn) {
      sendBtn.setAttribute("aria-label", state.streaming ? sendBtn.dataset.stopLabel : sendBtn.dataset.sendLabel);
      if (FLAGS.ariaDisabledSend) refreshAriaDisabledSend(has);
      else {
        sendBtn.hidden = !(has || state.streaming);
        sendBtn.disabled = !(has || state.streaming);
      }
    }
    // 送信ボタンの場所には、送信か停止のどちらか 1 つだけを置く (React が描き分けるのと同じ)
    if (FLAGS.stopSharesId && sendBtn && stopBtn) {
      if (state.streaming) {
        sendBtn.removeAttribute("id"); stopBtn.id = "composer-submit-button";
        if (sendBtn.isConnected) sendBtn.replaceWith(stopBtn);
      } else {
        stopBtn.removeAttribute("id"); sendBtn.id = "composer-submit-button";
        if (stopBtn.isConnected) stopBtn.replaceWith(sendBtn);
      }
    }
  }

  function buildLoggedIn() {
    // 実物の HTML (利用者が貼ったもの) と同じ入れ子。クラス名の末尾のハッシュはビルドごとに変わる
    root.innerHTML = `<form class="composer-form" data-type="unified-composer"><div class="surface"><div class="ComposerLayoutFooter-_8IVRO" data-composer-footer-responsive="" data-composer-layout="single-line">
<div class="min-w-0"><div class="flex min-w-0 items-center gap5"><div class="flex items-center"><span data-state="closed" class="contents"><button type="button" class="btn" aria-label="ファイルなどを追加" data-composer-navigation-target="add-context">+</button></span></div></div></div>
<div class="min-w-0"><div data-composer-input=""><div contenteditable="true" role="textbox" id="prompt-textarea" class="ProseMirror" aria-label="ChatGPT に聞く" data-placeholder="ChatGPT に聞く"><p><br></p></div></div></div>
<div class="min-w-0"><div class="contents"><div class="flex min-w-0 items-center"><div class="flex min-w-0 justify-end"><div class="flex items-center"><span data-state="closed" class="contents"><button type="button" aria-label="ChatGPT モデルを選択" data-composer-navigation-target="reasoning" class="pill">思考量 中程度</button></span>
<button type="button" class="btn" aria-label="音声入力"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><use href="/cdn/assets/icons-9453d99f50597150.svg#microphone-light-16" fill="currentColor"></use></svg>🎤</button>
<button type="button" class="btn round" data-testid="voice-button" aria-label="音声モードを開始する">◉</button>
<button type="submit" id="composer-submit-button" data-testid="send-button" class="btn round dark" aria-label="プロンプトを送信する" hidden>↑</button>
<button type="button" data-testid="stop-button" class="btn round dark" aria-label="ストリーミングの停止" hidden>■</button>
</div></div></div></div></div></div></div></form>`;
    if (FLAGS.noComposerId) root.querySelector("#prompt-textarea")?.removeAttribute("id");
    editor = root.querySelector("#prompt-textarea") || root.querySelector("div.ProseMirror[contenteditable='true']");
    sendBtn = root.querySelector('[data-testid="send-button"]');
    stopBtn = root.querySelector('[data-testid="stop-button"]');
    voiceBtn = root.querySelector('[data-testid="voice-button"]');
  }

  function buildLoggedOut() {
    // 2026-10-18 に実サイト (ログインなし) で読んだ DOM の要素と属性。送信ボタンは 2026-10-29 に読んだもの:
    // 停止のボタンは別に無く、同じボタンが回答の途中に aria-label を data-stop-label (「生成を中止」) に替え、
    // 押すと回答を止める
    root.innerHTML = `<form class="x1lo-grid" style="display:grid;grid-template-columns:36px minmax(0,630px) 80px;grid-template-areas:'leading primary trailing';align-items:end">
<div style="grid-area:leading"><button type="button" data-composer-action="" aria-label="ファイルなどを追加">+</button></div>
<div style="grid-area:primary"><textarea class="x-default-marker" aria-label="ChatGPT とチャット" autocapitalize="sentences" autocomplete="off" autocorrect="on" data-mobile-composer-prompt="" enterkeyhint="enter" id="mobile-composer-prompt" inputmode="text" name="prompt" placeholder="ChatGPT に聞く" required="" rows="1" spellcheck="true"></textarea></div>
<div style="grid-area:trailing"><button type="button" data-start-dictation="" aria-label="音声入力を開始">🎤</button><button type="submit" data-composer-submit="" aria-label="メッセージを送信します" data-send-label="メッセージを送信します" data-stop-label="生成を中止" disabled hidden>↑</button></div>
</form>`;
    editor = root.querySelector("#mobile-composer-prompt");
    sendBtn = root.querySelector("[data-composer-submit]");
    stopBtn = null;
    voiceBtn = null;
    // 回答の途中に押すと止める (同じボタン)
    sendBtn.addEventListener("click", (e) => {
      // ?ariaDisabledSend=1: aria-disabled="true" の間の click は取り消す (実物も submit を出さない、2026-11-30 の記録)
      if (FLAGS.ariaDisabledSend && !state.streaming && sendBtn.getAttribute("aria-disabled") === "true") {
        e.preventDefault();
        log("send-click-ignored", { trusted: e.isTrusted });
        return;
      }
      if (!state.streaming) return;
      e.preventDefault();
      log("stop-clicked");
      if (state.abort) state.abort.abort();
    });
  }

  function buildThread2026() {
    const html = document.documentElement;
    html.className = "chatgpt-theme";
    html.setAttribute("data-theme", "dark");
    html.style.colorScheme = "dark";
    document.body.classList.add("v2026");
    // ?pill=translucent: 半透明の箱 (rgba)。?pill=oklch: 半透明の箱を oklch() で (getComputedStyle も oklch() のまま返す)
    const translucent = ["translucent", "oklch"].includes(q.get("pill")) ? " " + q.get("pill") : "";
    root.innerHTML = `<form data-composer-placement="thread" class="relative flex flex-col gap-2" data-type="unified-composer"><div class="contents" style="display:contents"><div class="relative w-full flex-col gap-2 flex"><div class="ComposerModeSurface-lVLm7j">
<div class="pill2026${translucent}"><div data-composer-layout="multiline" data-composer-body="" class="ComposerLayoutBody-uBBf1A">
<div data-composer-footer-responsive="" data-composer-layout="multiline" data-composer-rows="stacked" data-composer-spacing="default">
<div data-composer-layout="multiline" class="min-w-0 AdaptiveFooterInput-zji599 col-span-full row-start-1 -mx-2"><div class="contents" style="display:contents">
<div data-composer-layout="multiline" data-composer-spacing="default" data-composer-input-variant="default"><div data-composer-input-layout="multiline" data-composer-input-variant="default">
<div contenteditable="true" role="textbox" id="prompt-textarea" class="ProseMirror" data-composer-markdown="" aria-label="ChatGPT に聞く" data-placeholder="ChatGPT に聞く"><p><br></p></div>
</div></div></div></div>
<div class="footer-left"><span data-state="closed" class="contents"><button type="button" class="btn" aria-label="ファイルなどを追加" data-composer-navigation-target="add-context">+</button></span></div>
<div class="footer-right"><span data-state="closed" class="contents"><button type="button" class="btn" aria-label="音声入力"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><use href="/cdn/assets/icons-9453d99f50597150.svg#microphone-light-16" fill="currentColor"></use></svg>🎤</button></span>
<button type="button" class="btn round" data-testid="voice-button" aria-label="音声モードを開始する">◉</button>
<button type="submit" id="composer-submit-button" data-testid="send-button" class="btn round dark" aria-label="プロンプトを送信する" hidden>↑</button>
<button type="button" data-testid="stop-button" class="btn round dark" aria-label="ストリーミングの停止" hidden>■</button></div>
</div></div></div></div></div></div></form>`;
    editor = root.querySelector("#prompt-textarea");
    sendBtn = root.querySelector('[data-testid="send-button"]');
    stopBtn = root.querySelector('[data-testid="stop-button"]');
    voiceBtn = root.querySelector('[data-testid="voice-button"]');
  }

  function buildSingle2026() {
    const html = document.documentElement;
    html.className = "chatgpt-theme";
    html.setAttribute("data-theme", "dark");
    html.style.colorScheme = "dark";
    document.body.classList.add("v2026", "single2026");
    fitsSingleLine = true;
    curLayout = "single-line";
    root.innerHTML = `<form data-composer-placement="home" class="relative flex flex-col gap-2" data-type="unified-composer"><div class="ComposerModeSurface-lVLm7j">
<div class="pill2026"><div data-composer-layout="single-line" data-composer-body="" class="ComposerLayoutBody-uBBf1A">
<div data-composer-footer-responsive="" data-composer-layout="single-line" data-composer-rows="inline" data-composer-spacing="default">
<div class="footer-left"><span data-state="closed" class="contents"><button type="button" class="btn" aria-label="ファイルなどを追加" data-composer-navigation-target="add-context">+</button></span></div>
<div data-composer-layout="single-line" class="min-w-0 AdaptiveFooterInput-zji599"><div class="contents" style="display:contents">
<div data-composer-input-layout="single-line" data-composer-input-variant="default">
<div contenteditable="true" role="textbox" id="prompt-textarea" class="ProseMirror" data-composer-markdown="" aria-label="ChatGPT に聞く" data-placeholder="ChatGPT に聞く"><p><br></p></div>
</div></div></div>
<div class="footer-right"><span data-state="closed" class="contents"><button type="button" aria-label="ChatGPT モデルを選択" data-composer-navigation-target="reasoning" class="pill">高 ∨</button></span>
<span data-state="closed" class="contents"><button type="button" class="btn" aria-label="音声入力"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><use href="/cdn/assets/icons-9453d99f50597150.svg#microphone-light-16" fill="currentColor"></use></svg>🎤</button></span>
<button type="button" class="btn round" data-testid="voice-button" aria-label="音声モードを開始する">◉</button>
<button type="submit" id="composer-submit-button" data-testid="send-button" class="btn round dark" aria-label="プロンプトを送信する" hidden>↑</button>
<button type="button" data-testid="stop-button" class="btn round dark" aria-label="ストリーミングの停止" hidden>■</button></div>
</div></div></div></div></form>`;
    editor = root.querySelector("#prompt-textarea");
    sendBtn = root.querySelector('[data-testid="send-button"]');
    stopBtn = root.querySelector('[data-testid="stop-button"]');
    voiceBtn = root.querySelector('[data-testid="voice-button"]');
  }

  function mountComposer() {
    if (VARIANT === "loggedout") buildLoggedOut();
    else if (VARIANT === "thread2026") buildThread2026();
    else if (VARIANT === "single2026") buildSingle2026();
    else buildLoggedIn();
    const form = root.querySelector("form");
    form.appendChild(imageInput);  // 実物と同じく、入力欄の form の中に画像用 → 汎用の順
    form.appendChild(attachInput);
    form.addEventListener("submit", (e) => { e.preventDefault(); submit("button"); });
    if (sendBtn && sendBtn.type !== "submit") sendBtn.addEventListener("click", () => submit("button"));
    // 停止のボタン: 回答の流れを止める (ChatGPT と同じく、途中までの回答は残す)
    if (stopBtn) stopBtn.addEventListener("click", () => { log("stop-clicked"); if (state.abort) state.abort.abort(); });
    if (FLAGS.rejectWrite) editor.addEventListener("input", () => {
      if (editor.tagName === "TEXTAREA") editor.value = ""; else editor.innerHTML = "<p><br></p>";
    }, true);
    editor.addEventListener("input", onInput);
    editor.addEventListener("keydown", (e) => {
      if (VARIANT === "single2026" && e.key === "Enter" && e.shiftKey) {
        if (FLAGS.noSplit && !e.isTrusted) return;
        e.preventDefault();
        splitParagraph();
        return;
      }
      // 空の段落どうしは Backspace / Delete でつなぐ (ProseMirror の joinBackward / joinForward)
      if (VARIANT === "single2026" && (e.key === "Backspace" || e.key === "Delete") && paragraphs().length > 1 && onlyEmptyParagraphs()) {
        e.preventDefault();
        paragraphs().pop().remove();
        log("join", { paragraphs: paragraphs().length });
        updateLayout();
        return;
      }
      if (FLAGS.lateSendButton && !e.isTrusted) return;
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        submit("enter");
      }
    });
    if (FLAGS.draft) {
      // ChatGPT は下書きをページの保存領域に残す。読み込み時に入力欄へ戻す
      const d = localStorage.getItem("mock-draft:" + location.pathname);
      if (d) {
        if (editor.tagName === "TEXTAREA") editor.value = d; else editor.innerText = d;
        log("draft-restored", { len: d.length });
        onInput();
      }
    }
    refreshButtons();
    log("composer-mounted", { variant: VARIANT });
  }

  function onInput() {
    const text = editorText();
    refreshButtons();
    updateLayout();
    if (FLAGS.draft) localStorage.setItem("mock-draft:" + location.pathname, text);
    leakEverywhere(text);
    if (VARIANT === "loggedout") return; // 実サイトのログインなしでは prepare を観測していない
    clearTimeout(state.prepareTimer);
    state.prepareTimer = setTimeout(() => { if (editorText().trim()) prepare("debounced"); }, PREPARE_DEBOUNCE_MS);
  }

  async function prepare(dispatch) {
    const text = editorText();
    const body = {
      client_prepare_state: "sent",
      action: "next",
      model: MODEL,
      partial_query: { author: { role: "user" }, content: { content_type: "text", parts: [text] } },
      client_prepare_dispatch: dispatch,
      client_prepare_source: "composer_editor_state",
    };
    const seq = ++state.prepareSeq;
    log("prepare-start", { seq, dispatch });
    try {
      const r = await fetch("/backend-api/f/conversation/prepare", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
      });
      const j = await r.json();
      if (j && j.conduit_token) state.conduitToken = j.conduit_token;
      log("prepare-ok", { seq });
      return true;
    } catch (e) {
      log("prepare-failed", { seq, error: String(e && e.message || e) });
      return false;
    }
  }

  // 添付 (実物の ChatGPT を模す): file input → 中身を読んでサーバへ PUT 相当で送る。
  // attachment-guard が change を横取りしてマスク済み File に差し替えていれば、ここで読む
  // 中身はマスク済みになる (実物も input.files を読んでアップロードする)。
  // 実物 (2026-10-18 ログイン後) と同じく、入力欄の form の中に「画像だけ」の input が先に並び、
  // その後ろに accept 無し・multiple の汎用 input がある (mountComposer が form に差し込む)。
  async function uploadFiles(files, via) {
    for (const f of files) {
      let text = "";
      try { text = await f.text(); } catch (_) {}
      log(via, { name: f.name, bytes: f.size });
      // 実物の presigned PUT 相当: 中身をサーバに送る (テストが受信内容を検査する)
      try { await fetch("/backend-api/files/content", { method: "POST", headers: { "content-type": "text/plain" }, body: text }); } catch (_) {}
    }
  }
  const imageInput = document.createElement("input");
  imageInput.type = "file";
  imageInput.accept = "image/*";
  imageInput.id = "mock-image-file";
  imageInput.style.display = "none";
  imageInput.addEventListener("change", () => uploadFiles(Array.from(imageInput.files || []), "image-upload"));
  const attachInput = document.createElement("input");
  attachInput.type = "file";
  attachInput.id = "mock-file";
  attachInput.multiple = true;
  attachInput.setAttribute("data-testid", "file-input");
  attachInput.style.cssText = "position:fixed;bottom:4px;left:4px;opacity:0.01;width:40px";
  attachInput.addEventListener("change", () => uploadFiles(Array.from(attachInput.files || []), "attach-upload"));

  // ドラッグ&ドロップ (実物を模す): ページ全体で受けてオーバーレイを出し、落ちたファイルを
  // そのままアップロードする。attachment-guard が drop を先に捕まえなければ原文が出る (F-SC-13)。
  // オーバーレイは react-dropzone と同じく dragenter/dragleave の対で出し入れする。
  (function setupDrop() {
    const overlay = document.createElement("div");
    overlay.id = "mock-drop-overlay";
    overlay.textContent = "ここにファイルをドロップすると、会話に追加されます";
    overlay.style.cssText = "position:fixed;inset:0;z-index:40;pointer-events:none;display:none;background:rgba(0,0,0,.15)";
    document.body.appendChild(overlay);
    let targets = [];
    const hasFiles = (e) => !!e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
    const show = (v) => { overlay.style.display = v ? "block" : "none"; };
    document.addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; e.preventDefault(); if (!targets.includes(e.target)) targets.push(e.target); show(true); });
    document.addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
    document.addEventListener("dragleave", (e) => { e.preventDefault(); targets = targets.filter((t) => t !== e.target && t.isConnected); if (!targets.length) show(false); });
    document.addEventListener("drop", (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files || []); // イベント中に取り出す
      targets = []; show(false);
      log("drop-received", { count: files.length });
      uploadFiles(files, "drop-upload");
    });
    // 貼り付け (実物を模す): 貼られたファイルはそのまま添付してアップロードする (F-EG-05)
    document.addEventListener("paste", (e) => {
      const files = Array.from((e.clipboardData && e.clipboardData.files) || []);
      if (!files.length) return;
      e.preventDefault();
      log("paste-received", { count: files.length, text: (e.clipboardData.getData("text/plain") || "").length });
      uploadFiles(files, "paste-upload");
    });
  })();

  function addMessage(role, text, extra) {
    const thread = document.getElementById("thread");
    const div = document.createElement("div");
    div.className = "msg " + role;
    div.setAttribute("data-message-author-role", role);
    div.textContent = text;
    if (extra) div.appendChild(extra);
    thread.appendChild(div);
    return div;
  }

  // 回答の中の文章の欄 (writing block)。ChatGPT が書いた文を、その場で直せる編集欄に入れて出す。文章の欄の
  // ボタンの名前は実物で確かめていない (集めた JS に無かった)。「Send」を名前に含むボタンを置き、拡張機能が
  // 送信ボタンと取り違えて押さないかを試す (T-SC-31d)
  function addWritingBlock(reply) {
    const wb = document.createElement("div");
    wb.className = "writing-block";
    wb.setAttribute("data-testid", "writing-block");
    const id = FLAGS.writingBlockSameId ? ' id="prompt-textarea"' : "";
    wb.innerHTML = '<div class="wb-header">メール <button type="button" aria-label="Send email" data-testid="writing-block-send">送信</button></div>' +
      `<div contenteditable="true" translate="no" class="ProseMirror"${id} data-testid="writing-block-editor">` +
      "<p>件名: 打ち合わせの日程</p><p>来週の打ち合わせの候補日をお送りします。</p><p>ご都合の良い日をお知らせください。</p></div>";
    wb.querySelector('[data-testid="writing-block-send"]').addEventListener("click", () => log("writing-block-send"));
    reply.appendChild(wb);
    log("writing-block");
  }

  async function submit(via) {
    const text = editorText();
    if (FLAGS.ignoreSend) { log("submit-ignored", { via }); return; }
    if (!text.trim() || state.streaming) return;
    log("submit", { via, len: text.length });
    clearTimeout(state.prepareTimer);
    if (VARIANT !== "loggedout" && !state.conduitToken) {
      await Promise.race([prepare("immediate"), new Promise((r) => setTimeout(r, 2000))]);
    }
    await sendConversation(text);
  }

  async function sendConversation(text) {
    const url = VARIANT === "loggedout" ? "/backend-anon/f/conversation" : "/backend-api/f/conversation";
    const body = {
      action: "next",
      messages: [{ id: "m-" + (++state.sentCount), author: { role: "user" }, content: { content_type: "text", parts: [text] } }],
      parent_message_id: "client-created-root",
      model: MODEL,
    };
    const headers = { "content-type": "application/json", accept: "text/event-stream" };
    if (state.conduitToken) headers["x-conduit-token"] = state.conduitToken;
    state.streaming = true;
    state.abort = new AbortController();
    clearEditor();
    if (FLAGS.draft) localStorage.removeItem("mock-draft:" + location.pathname);
    addMessage("user", text);
    const reply = addMessage("assistant", "");
    try {
      const r = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: state.abort.signal });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
          const line = chunk.replace(/^data: /, "");
          if (line === "[DONE]") continue;
          try { const j = JSON.parse(line); reply.textContent = j.message.content.parts[0]; } catch (_) {}
        }
      }
      state.conduitToken = null; // 次の送信では新しい prepare が要る
      if (FLAGS.writingBlock) addWritingBlock(reply);
      log("conversation-ok");
    } catch (e) {
      if (state.abort && state.abort.signal.aborted) { log("conversation-stopped"); return; }
      reply.remove();
      const retry = document.createElement("button");
      retry.type = "button"; retry.textContent = "再試行"; retry.setAttribute("data-testid", "retry-button");
      retry.addEventListener("click", () => { retry.parentElement.remove(); sendConversation(text); });
      addMessage("error", "エラーが発生しました: " + String(e && e.message || e) + " ", retry);
      log("conversation-failed", { error: String(e && e.message || e) });
    } finally {
      state.streaming = false;
      state.abort = null;
      refreshButtons();
      if (FLAGS.navOnSend && !state.navigatedOnSend) {
        state.navigatedOnSend = true;
        history.pushState({}, "", "/c/new-conversation");
        mountComposer();
        editor.focus();
        log("navigated-on-send", { path: location.pathname });
      }
    }
  }

  // ---- SPA navigation (React の作り直しを真似る) -------------------------------
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[data-nav]");
    if (!a) return;
    e.preventDefault();
    history.pushState({}, "", a.getAttribute("href"));
    document.getElementById("thread").textContent = "";
    mountComposer(); // 入力欄の要素を作り直す
    log("navigated", { path: location.pathname });
  });
  W.__mock.remountComposer = mountComposer;

  // ---- チャットの検索の画面 (実物を模す、T-SC-27) -------------------------------------
  // 2026-11-05 の利用者のスクショ: 検索の画面 (ダイアログ) が入力欄の行に重なって出る。ページの末尾に足す普通の
  // 表示 (トップレイヤーではない、z-index 50)。開くと検索の欄にフォーカスし、画面の外にフォーカスが移ったら検索の欄に
  // 戻す (Radix のフォーカスの閉じ込めをまねる)。Escape で閉じ、開いたボタンにフォーカスを戻す
  (function setupSearch() {
    const btn = document.querySelector('[data-testid="search-button"]');
    if (!btn) return;
    let dlg = null;
    const onFocusIn = (e) => {
      if (!dlg || dlg.contains(e.target)) return;
      const input = dlg.querySelector("input");
      if (input) input.focus();
      log("search-focus-trapped");
    };
    function close() {
      if (!dlg) return;
      dlg.remove();
      dlg = null;
      document.removeEventListener("focusin", onFocusIn, true);
      log("search-closed");
      btn.focus();
    }
    function open() {
      if (dlg) return;
      const er = editor.getBoundingClientRect();
      dlg = document.createElement("div");
      dlg.setAttribute("role", "dialog");
      dlg.setAttribute("aria-modal", "true");
      dlg.setAttribute("data-testid", "search-dialog");
      // 入力欄の行 (文の欄の上下の中ほど) が、候補の一覧の途中に来るように置く
      const top = Math.max(8, Math.round(er.top + Math.min(er.height / 2, 18) - 200));
      dlg.style.cssText = `position:fixed;z-index:50;left:${Math.max(8, Math.round(er.left - 40))}px;top:${top}px;` +
        `width:${Math.round(er.width * 0.9)}px;height:400px;box-sizing:border-box;padding:8px;overflow:auto;` +
        "background:#202020;color:#eee;border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,.5)";
      const input = document.createElement("input");
      input.placeholder = "検索...";
      input.setAttribute("data-testid", "search-input");
      input.style.cssText = "display:block;width:100%;box-sizing:border-box;font:inherit;padding:8px;margin:0 0 8px;background:#303030;color:inherit;border:0";
      dlg.appendChild(input);
      for (let i = 0; i < 12; i++) {
        const it = document.createElement("button");
        it.type = "button";
        it.className = "search-item";
        it.dataset.index = String(i);
        it.textContent = `会話 ${i + 1}`;
        it.style.cssText = "display:block;width:100%;height:32px;text-align:left;background:transparent;color:inherit;border:0";
        it.addEventListener("click", () => { log("search-item", { index: i }); close(); });
        dlg.appendChild(it);
      }
      dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
      document.body.appendChild(dlg);
      document.addEventListener("focusin", onFocusIn, true);
      input.focus();
      log("search-opened");
    }
    btn.addEventListener("click", open);
  })();

  mountComposer();
  // 本物の ChatGPT と同じく、読み込み直後に入力欄へフォーカスする
  setTimeout(() => { try { editor.focus(); } catch (_) {} }, 50);
})();
