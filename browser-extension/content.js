// Content script — isolated-world bridge.
//
// MV3 content scripts run in an isolated JS world by default, which
// means monkey-patching ``window.fetch`` here only patches the
// extension's own wrapper, not the page's real fetch. We therefore:
//
// 1. Inject ``injected.js`` into the page's MAIN world via a script
//    tag. That script patches the real ``window.fetch`` and
//    ``XMLHttpRequest.prototype.send``.
// 2. Provide a dedicated ``MessageChannel`` bridge so the injected script
//    (which has no ``chrome.*`` access) can:
//      a) ask the isolated world to POST to the gateway on its behalf,
//         and
//      b) read the ``enabled`` flag from ``chrome.storage.local``.
//    The isolated world then relays detection counts back to the
//    service worker.
//
// Sensitive injected-script ↔ content-script messages use the dedicated
// channel. Public window messages are limited to diagnostics and legacy draft review.

(() => {
  "use strict";

  const TAG_IN = "mask-mcp-inpage";   // injected → content
  const TAG_OUT = "mask-mcp-content"; // content → injected
  // ページの世界 (injected.js) との専用の通信路 (D-CH-01)。window のメッセージはページのスクリプトも読み書きできるので、
  // 設定・検出結果・下書きは流さない。MessagePort を、ページのスクリプトが 1 つも動いていないうちに手渡す:
  // manifest の content_scripts は、ページの世界の一式 (world: "MAIN") → この一式の順に並べてあり、どちらも
  // document_start に動く。dispatchEvent は同期なので、手渡しはこの行の中で終わり、あとから来たページには見えない
  const channel = new MessageChannel();
  const pagePort = channel.port1;
  function postToPage(message) {
    try { pagePort.postMessage(message); } catch (_) {}
  }
  pagePort.onmessage = (event) => handlePageData(event.data);
  window.dispatchEvent(new MessageEvent("pii-guard:port", { ports: [channel.port2] }));

  // 動作ログ (docs/diagnostic-log.md)。コンソールには何も書かない (R-LG-01)
  const DL = window.PiiGuardDiagLog;
  const dlog = (code, d) => { if (DL) DL.log(code, d); };
  if (DL) DL.captureErrors("content", { ownOnly: true });
  // ページの世界 (injected.js など) からの記録。ページのスクリプトも送れるので、
  // Service Worker で検め直し「ページ側から報告」として残す。1 分に 60 件まで (D-LG-03)
  let pageLogWindow = 0;
  let pageLogCount = 0;
  function forwardPageLog(entry) {
    if (!DL || !entry || typeof entry !== "object" || typeof entry.code !== "string") return;
    const now = Date.now();
    if (now - pageLogWindow > 60000) { pageLogWindow = now; pageLogCount = 0; }
    if (++pageLogCount > 60) return;
    DL.log(entry.code, entry.d && typeof entry.d === "object" ? entry.d : {}, { src: "page" });
  }

  const GATEWAY_URL = "http://127.0.0.1:8081/v1/extension/sanitize";
  const GATEWAY_AGGREGATED_URL =
    "http://127.0.0.1:8081/v1/extension/sanitize/aggregated";
  const GATEWAY_HEALTH_URL = "http://127.0.0.1:8081/health";
  // Bumped from 3000 -> 15000 because the FIRST call from Chrome on
  // Windows to a WSL2-hosted gateway routinely takes several seconds:
  // Chrome's CORS-RFC1918 preflight on public-to-private fetches gets
  // re-negotiated on every fresh tab, and Windows's ephemeral port
  // mapping into the WSL2 VM has cold-start overhead that does NOT
  // show up when curling from inside WSL. Once warm the call is
  // milliseconds, but the first click in a fresh tab needs head-room.
  const GATEWAY_TIMEOUT_MS = 15000;

  // Cached gateway reachability. Hybrid dispatch in injected.js
  // consults this (via a postMessage round-trip) to decide whether to
  // call the gateway or fall back to the standalone engine. The
  // pre-warm below flips ``gatewayReachable`` true on a successful
  // /health response; injected.js can also ask for a refresh.
  let gatewayReachable = null; // null = unknown yet, true/false once probed
  const GATEWAY_PROBE_TIMEOUT_MS = 500;

  async function probeGateway() {
    try {
      const controller = new AbortController();
      const timer = setTimeout(
        () => controller.abort(),
        GATEWAY_PROBE_TIMEOUT_MS
      );
      try {
        const resp = await fetch(GATEWAY_HEALTH_URL, {
          method: "GET",
          mode: "cors",
          credentials: "omit",
          signal: controller.signal,
        });
        gatewayReachable = resp.ok;
        return resp.ok;
      } finally {
        clearTimeout(timer);
      }
    } catch (_) {
      gatewayReachable = false;
      return false;
    }
  }

  // Pre-warm: hit /health in the background on content script load.
  // Also completes the PNA preflight + TCP warmup for the common
  // gateway-mode path. Sets gatewayReachable for Hybrid dispatch.
  (async () => {
    await probeGateway();
  })();

  // ページの世界の部品 (エンジン・確認画面・injected.js) は、manifest の world: "MAIN" で読み込む (1.7.7、D-CH-01)。

  // Push the current ``interactive`` + ``uiMode`` preferences into
  // MAIN world as soon as we can. The injected script reads them off
  // ``window.__localMaskMCP.settings`` before every fetch, so a
  // toggle in the popup takes effect on the very next intercept.
  // ``uiMode`` defaults to ``"sidebar"`` (Milestone 8 Wave B); the
  // legacy modal experience is opt-in via the popup radio.
  // F-SC-11 (fail-open 修正): Secure Composer の overlay が「実際に生きている」間だけ true。
  // adapter が iframe の ready で true、teardown/blocked/入力欄消失で false にする。これが
  // false の間は、SC 設定が ON でも injected.js は横取りを続ける (fail-closed)。既定 false =
  // overlay が確認できるまで素通ししない。機密の非配布 (V-02) はこれとは別に「設定」で常時効く。
  let scOverlayLive = false;
  // V-02: 除外リスト・常に伏せる語が変わったことだけを MAIN world に知らせる番号 (中身からは作らない)
  let listsVersion = 0;

  // ML がオンなら、ページを開いた時点でモデルを読み込んでおく (docs/release-1.7.1.md の D-SC-12)。送るときに
  // 読み込み (初回は取得に 1 分近く、キャッシュからでも温まるまでは 13〜22 秒) を待たずに済むようにする。ページごとに 1 回。読み込み済みなら
  // Service Worker は何もしない。content script は対応サイトすべてで動くので、保護入力欄以外の経路にも効く
  let mlPrewarmSent = false;
  function prewarmMl() {
    if (mlPrewarmSent) return;
    mlPrewarmSent = true;
    try { chrome.runtime.sendMessage({ type: "ML_PREWARM" }, () => void chrome.runtime.lastError); }
    catch (_) { /* 拡張機能が更新された直後など、Service Worker に届かないとき */ }
  }

  async function broadcastSettings() {
    let interactive = true;
    let uiMode = "sidebar";
    let maskAllowlist = [];
    let maskForceList = [];
    let enabled = true;
    let mlEnabled = false;
    // scOwnsComposer: このタブで Secure Composer が入力を受け持っているか (ChatGPT かつ
    // secureComposerEnabled)。MAIN world に配る非機密フラグ。injected.js はこれが true の間、
    // ChatGPT の送信を横取りしない (SC が唯一の経路。二重確認・再試行バイパスの根治, F-SC-11)。
    let scOwnsComposer = false;
    // [SECURITY] 除外リスト・常に伏せる語といった機密を MAIN world に配ると、ページ JS が読める
    // (V-02)。2026-10-18 から全サイトで配らない: ページ (injected.js / sidebar.js) のマスクと
    // 確認画面は、この ISOLATED world のエンジンに "local-mask" で頼み、渡された文についての
    // 結果だけを受け取る (handleLocalMask)。配るのは「リストがあるか」と変わった合図だけ。
    let hasSecretLists = false;
    const secureComposerHost = /(^|\.)(chatgpt\.com|openai\.com)$/.test(location.hostname);
    try {
      const stored = await chrome.storage.local.get([
        "interactive", "uiMode", "maskAllowlist", "maskForceList", "mlEnabled", "enabled", "secureComposerEnabled",
      ]);
      if (typeof stored.mlEnabled === "boolean") mlEnabled = stored.mlEnabled;
      interactive = stored.interactive !== false;
      if (stored.uiMode === "modal" || stored.uiMode === "sidebar") {
        uiMode = stored.uiMode;
      }
      enabled = stored.enabled !== false;
      const scEnabled = secureComposerHost && stored.secureComposerEnabled !== false;
      // 2 つを分離する:
      //  - secretsStayLocal (V-02): 機密を MAIN world に出さないのは「設定」で決める。overlay の
      //    生死に連動させると、起動直後 (overlay が live になる前) の配布に機密が乗ってページに
      //    読まれてしまう。設定が ON なら常に出さない。
      //  - scOwnsComposer (F-SC-11 fail-open 修正): injected.js を素通しさせるのは overlay が実際に
      //    live なときだけ。overlay が無ければ injected.js がマスクに戻る (fail-closed)。
      scOwnsComposer = scEnabled && scOverlayLive;
      // リストの値は配らない (maskAllowlist / maskForceList は空のまま)。有無だけ知らせる:
      // ISOLATED に頼めないときに、MAIN world のエンジン (リスト無し) で黙って続けず止めるため。
      hasSecretLists = (Array.isArray(stored.maskAllowlist) && stored.maskAllowlist.length > 0) ||
        (Array.isArray(stored.maskForceList) && stored.maskForceList.length > 0);
    } catch (_) {
      interactive = true;
      uiMode = "sidebar";
    }
    if (mlEnabled) prewarmMl();
    postToPage(
      {
        source: TAG_OUT,
        type: "settings",
        settings: { interactive, uiMode, maskAllowlist, maskForceList, mlEnabled, enabled, scOwnsComposer, hasSecretLists, listsVersion },
      }
    );
  }
  // adapter (同じ isolated world) が overlay の生死を知らせる口。live が変わるたびに再配布し、
  // injected.js の scOwnsComposer と機密配布を即座に切り替える (fail-closed, F-SC-11)。
  window.__localMaskMCP = window.__localMaskMCP || {};
  // 保護入力欄が送っている間か (D-SC-60)。injected.js はこの間だけ ChatGPT への送信を素通しする
  window.__localMaskMCP.__scSetCommitting = (on) => { postToPage({ source: TAG_OUT, type: "sc-commit", on: !!on }); };
  window.__localMaskMCP.__scSetOverlayLive = (v) => {
    const next = !!v;
    if (next === scOverlayLive) return;
    scOverlayLive = next;
    broadcastSettings();
  };
  broadcastSettings();
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      if ("maskAllowlist" in changes || "maskForceList" in changes) listsVersion++;
      if ("interactive" in changes || "uiMode" in changes || "maskAllowlist" in changes || "maskForceList" in changes || "mlEnabled" in changes || "enabled" in changes || "secureComposerEnabled" in changes) {
        broadcastSettings();
      }
    });
  } catch (_) {
    // ``chrome.storage`` is always available in an MV3 content
    // script; the guard exists only to avoid bricking the page if
    // the API ever throws at boot.
  }

  // ---- V-02: ページのマスクを、リスト込みでこの ISOLATED world のエンジンで行う ----------------
  // kind: "sanitize" (maskSanitize) / "aggregated" (maskAggregated、除外リストの行に masked:false と
  // allowlisted:true の印) / "lists" (確認画面の再計算用: 渡された値のうち除外リストにあるもの、
  // 渡された文の中の「常に伏せる語」の位置)。返すのは渡された文についての結果だけ。
  // ページは任意の文を投げて、ある語がリストにあるかを試せる (問い合わせによる推測)。マスクの結果は
  // ページの通信に載るので避けられない限界。リストそのものを丸ごと読める状態よりは狭い。
  const isoEngine = () => {
    const e = window.__localMaskMCP && window.__localMaskMCP.engine;
    return e && e.ready && typeof e.maskSanitize === "function" ? e : null;
  };
  async function waitIsoEngine(ms) {
    const end = Date.now() + ms;
    while (Date.now() < end && !isoEngine()) await new Promise((r) => setTimeout(r, 50));
    return isoEngine();
  }
  const forceEntryOf = (e) => (typeof e === "string" ? { value: e, category: "OTHER" }
    : e && typeof e.value === "string" ? { value: e.value, category: typeof e.category === "string" ? e.category : "OTHER" } : null);
  async function handleLocalMask(data) {
    const { id, kind, text } = data;
    let result = null;
    try {
      if (typeof text === "string" && text.length <= 2 * 1024 * 1024) {
        const engine = await waitIsoEngine(3000);
        if (engine) {
          const st = await chrome.storage.local.get(["maskAllowlist", "maskForceList", "mlEnabled"]);
          const allow = new Set((Array.isArray(st.maskAllowlist) ? st.maskAllowlist : []).filter((v) => typeof v === "string"));
          const force = (Array.isArray(st.maskForceList) ? st.maskForceList : []).map(forceEntryOf).filter(Boolean);
          const opts = { userForceMaskEntries: force, mlEnabled: st.mlEnabled === true };
          if (kind === "aggregated") {
            result = await engine.maskAggregated(text, opts);
            for (const row of (result && Array.isArray(result.aggregated) ? result.aggregated : [])) {
              if (row && allow.has(row.value)) { row.masked = false; row.allowlisted = true; }
            }
          } else if (kind === "lists") {
            const values = (Array.isArray(data.values) ? data.values : []).filter((v) => typeof v === "string").slice(0, 500);
            const ufm = engine.userForceMask;
            result = {
              allowValues: values.filter((v) => allow.has(v)),
              forceDetections: ufm && typeof ufm.detectUserForceMask === "function" && force.length ? ufm.detectUserForceMask(text, force) : [],
            };
          } else {
            result = await engine.maskSanitize(text, opts);
          }
        }
      }
    } catch (_) { result = null; }
    postToPage({ source: TAG_OUT, id, type: "local-mask-result", result });
  }

  // F-EG-03: このサイトで前に覚えた持ち出しガードの記憶を、起動時に SW から取っておく。
  // 記憶 (前のページで検出した値と下書きの原文) はこの isolated world に置き、ページの世界へは件数だけ渡す
  // (D-EG-20)。ページの世界で照合すると、ページが先に差し替えた String や Map の関数を原文が通る。
  // 照合はページの世界から "egress-check" で頼まれて、ここで回す (D-EG-21)
  const EGI = window.__localMaskMCP && window.__localMaskMCP.egress;
  const RESTORED_TTL = 30 * 60 * 1000;
  const restored = {
    sensitive: EGI ? EGI.createSensitiveSet() : null,
    drafts: [],
    at: 0,
    grams: null,
    firstParty: EGI ? EGI.firstPartyFor(location.hostname) : () => true,
  };
  function restoredCount() {
    if (!restored.sensitive) return 0;
    restored.sensitive.prune();
    if (restored.drafts.length && Date.now() - restored.at > RESTORED_TTL) { restored.drafts = []; restored.grams = null; }
    return restored.sensitive.size + restored.drafts.length;
  }
  const egressRestore = new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ type: "EGRESS_RESTORE" }, (resp) => {
        void chrome.runtime.lastError;
        resolve(resp && resp.ok ? resp : { values: [], drafts: [] });
      });
    } catch (_) { resolve({ values: [], drafts: [] }); }
    setTimeout(() => resolve({ values: [], drafts: [] }), 1500);
  }).then((r) => {
    if (restored.sensitive) {
      for (const v of Array.isArray(r.values) ? r.values : []) if (v && typeof v.v === "string") restored.sensitive.add(v.v, v.label);
      for (const d of Array.isArray(r.drafts) ? r.drafts : []) if (typeof d === "string" && d.trim()) restored.drafts.push(d.trim());
      restored.drafts = restored.drafts.slice(0, 30);
      restored.at = Date.now();
    }
    return restoredCount();
  });
  // ページの世界の 1 件の通信を、引き継いだ記憶だけで判定する。本文はページがもともと持っていたもの。
  // 返す本文は、それを伏せたもの (原文の値は入らない)
  function checkRestored(data) {
    const url = typeof data.url === "string" ? data.url : "";
    let host = "";
    try { host = new URL(url, location.href).hostname; } catch (_) {}
    const body = data.unreadable === true ? { unreadable: true }
      : data.bytes instanceof Uint8Array ? { bytes: data.bytes }
      : typeof data.text === "string" ? { text: data.text } : { unreadable: true };
    if (!EGI || !restoredCount()) return { action: "pass" };
    // 形を知っている送信 (Claude / Gemini): 本文の欄は利用者が確認画面で決めたので触らず、ほかの欄だけを伏せる
    // (injected.js の scrubOthers と同じ)。伏せきれなければ止める
    const known = data.adapter === "claude-rpc" ? EGI.adapters.claudeRpc : data.adapter === "gemini-session" ? EGI.adapters.geminiSession : null;
    if (typeof data.adapter === "string" && !known) return { action: "block", reason: "unknown-adapter" };
    if (known) {
      const raw = known === EGI.adapters.claudeRpc ? body.bytes : body.text;
      // 本文の欄は決まった位置 (knownPath) だけで探す。ページから届く下書きで探すと、照らし合わせない欄を
      // ページが選べてしまう。見つからなければ全部の欄を照らし合わせる (伏せすぎる側に倒す)
      const model = raw != null ? known.decode(raw, []) : null;
      if (!model) return { action: "block", reason: "known-undecodable" };
      const other = known.scrubOthers(model, restored.sensitive);
      if (other.stuck) return { action: "block", reason: "known-send-unscrubbable" };
      const enc = known.encode(other.model);
      if (typeof enc === "string") return enc === raw ? { action: "pass" } : { action: "scrub", text: enc };
      return { action: "scrub", bytes: enc };
    }
    if (!restored.grams) restored.grams = EGI.draftGrams(restored.drafts, 16);
    const r = EGI.decide({ url, host, ...body }, { sensitive: restored.sensitive, drafts: restored.drafts, firstParty: restored.firstParty, grams: restored.grams, echoMin: 16 });
    const out = { action: r.action === "scrub" || r.action === "pass" ? r.action : "block", reason: typeof r.reason === "string" ? r.reason : "" };
    if (r.action === "scrub") {
      if (typeof r.text === "string") out.text = r.text;
      else if (r.bytes instanceof Uint8Array) out.bytes = r.bytes;
      else out.action = "block";
    }
    return out;
  }

  // injected.js から専用の通信路で届いた依頼
  function handlePageData(data) {
    if (!data || data.source !== TAG_IN) return;

    if (data.type === "diag-log") { forwardPageLog(data.entry); return; }

    // Allowlist add (no id — fire-and-forget write to chrome.storage).
    // 除外リストと常に伏せる語の変更 (サイドバーから)。ページ側 (MAIN world) からの
    // メッセージはサイトのスクリプトにも送れるので、ここでは保存しない。isolated world の
    // 閉じた UI (composer-toggle.js) が利用者に確認を出し、押されたときだけ保存する (1.6.0)
    if ((data.type === "add-allowlist" || data.type === "add-forcelist" || data.type === "remove-forcelist") && typeof data.value === "string") {
      const confirm = window.__localMaskMCP && window.__localMaskMCP.composerToggle && window.__localMaskMCP.composerToggle.confirmPersist;
      if (typeof confirm === "function") {
        confirm({ type: data.type, value: data.value, category: typeof data.category === "string" ? data.category : null });
      } else {
        dlog("error", { where: "persist", name: "NotSupportedError" });
      }
      return;
    }

    // F-EG-03: 持ち出しガードの記憶の保存と復元 (SW の chrome.storage.session、サイトごと)。
    // ページからも送れるメッセージだが、SW は送り手のタブのサイトの記憶しか触らせない。
    if (data.type === "egress-remember") {
      try {
        chrome.runtime.sendMessage({
          type: "EGRESS_REMEMBER",
          values: Array.isArray(data.values) ? data.values.slice(0, 200) : [],
          drafts: Array.isArray(data.drafts) ? data.drafts.slice(0, 20) : [],
        });
      } catch (_) { /* SW が眠っていても致命的ではない */ }
      return;
    }
    if (data.type === "egress-restore-request") {
      egressRestore.then((n) => { postToPage({ source: TAG_OUT, type: "egress-restore", restored: n }); });
      return;
    }
    if (data.type === "egress-check" && typeof data.id === "string") {
      const id = data.id;
      egressRestore.then(() => {
        let r;
        try { r = checkRestored(data); } catch (_) { r = { action: "block", reason: "check-error" }; }
        postToPage({ source: TAG_OUT, id, type: "egress-check-result", ...r, restored: restoredCount() });
      });
      return;
    }

    // ページ側のスクリプトが受け取りの準備をしてから設定を取りに来る (1.5.1)。
    // 起動直後に送った設定は、受け取り手の読み込み前だと失われ、除外リストも
    // 常に伏せる語も効かなかった。id を持たない要求なので、下の id 判定より前で受ける
    if (data.type === "request-settings") {
      broadcastSettings();
      return;
    }

    if (typeof data.id !== "string") return;

    if (data.type === "local-mask") {
      handleLocalMask(data);
    } else if (data.type === "sanitize") {
      handleSanitize(data);
    } else if (data.type === "sanitize-aggregated") {
      handleSanitizeAggregated(data);
    } else if (data.type === "is-enabled") {
      handleIsEnabled(data);
    } else if (data.type === "backend-probe") {
      handleBackendProbe(data);
    } else if (data.type === "hybrid-pref") {
      handleHybridPref(data);
    }
    else if (data.type === "llm-config") {
      handleLlmConfig(data);
    } else if (data.type === "llm-call") {
      handleLlmCall(data);
    } else if (data.type === "detection-count") {
      // Fire-and-forget badge update.
      try {
        chrome.runtime.sendMessage({
          type: "DETECTION_COUNT",
          count: Number(data.count) || 0,
        });
      } catch (_) {
        // Service worker might be asleep; not fatal.
      }
    }
  }
  const PUBLIC_TYPES = new Set(["diag-log", "add-allowlist", "add-forcelist", "remove-forcelist"]);
  function handlePageEvent(event) {
    if (event.source !== window) return;
    const data = event.data;
    // window のメッセージはページも送れる。受けるのは、動作ログと、利用者の確認を経て保存するリストの変更だけ
    if (data && PUBLIC_TYPES.has(data.type)) handlePageData(data);
  }
  window.addEventListener("message", handlePageEvent);

  async function handleSanitize(data) {
    const { id, payload } = data;
    const responseBody = await callGateway(GATEWAY_URL, payload);
    postToPage(
      { source: TAG_OUT, id, type: "sanitize-result", result: responseBody }
    );
  }

  async function handleSanitizeAggregated(data) {
    const { id, payload } = data;
    const responseBody = await callGateway(GATEWAY_AGGREGATED_URL, payload);
    postToPage(
      {
        source: TAG_OUT,
        id,
        type: "sanitize-aggregated-result",
        result: responseBody,
      }
    );
  }

  // Shared transport for the two sanitize endpoints. Identical
  // request semantics; only the URL changes. Returns null on any
  // failure so the caller can fall back to ``confirmSendUnmasked``.
  async function callGateway(url, payload) {
    let responseBody = null;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), GATEWAY_TIMEOUT_MS);
      try {
        const resp = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
          mode: "cors",
          credentials: "omit",
        });
        if (resp.ok) {
          responseBody = await resp.json();
        } else {
          dlog("gateway.status", { status: resp.status });
        }
      } finally {
        clearTimeout(timer);
      }
    } catch (_) {
      dlog("gateway.status", { status: 0 });
    }
    return responseBody;
  }

  // Hybrid mode: report current gateway reachability to the injected
  // script. Refresh on demand if ``data.refresh === true``, otherwise
  // return the cached value (populated by the warmup probe or the last
  // refresh call). Result is also used to display a badge update when
  // we fall back to standalone mode.
  async function handleBackendProbe(data) {
    const { id } = data;
    if (data.refresh === true || gatewayReachable === null) {
      await probeGateway();
    }
    const reachable = gatewayReachable === true;
    try {
      chrome.runtime.sendMessage({
        type: "BACKEND_MODE",
        mode: reachable ? "gateway" : "standalone",
      });
    } catch (_) {
      // service worker asleep — not fatal.
    }
    postToPage(
      {
        source: TAG_OUT,
        id,
        type: "backend-probe-result",
        reachable,
      }
    );
  }

  // Returns the user's Hybrid-mode preference from chrome.storage.local.
  // Recognised values:
  //   "auto"       — probe gateway, fall back to standalone (default)
  //   "standalone" — never call gateway, always use local engine
  //   "gateway"    — always use gateway (legacy behaviour); fail loudly
  //                  if unreachable. Expert-mode only.
  async function handleHybridPref(data) {
    const { id } = data;
    // Web Store build: default to standalone (no Docker required).
    // Power users can opt into "gateway" / "auto" via DevTools but
    // the shipped UX assumes a self-contained browser-only engine.
    let pref = "standalone";
    try {
      const stored = await chrome.storage.local.get(["mask_mcp_pref_hybrid"]);
      const v = stored.mask_mcp_pref_hybrid;
      if (v === "standalone" || v === "gateway" || v === "auto") {
        pref = v;
      }
    } catch (_) {
      pref = "standalone";
    }
    postToPage(
      {
        source: TAG_OUT,
        id,
        type: "hybrid-pref-result",
        pref,
      }
    );
  }

  // v0.5.0 — Local LLM proxy. The page world never directly calls
  // the user-configured LLM URL; it asks us via postMessage and we
  // execute the fetch from the isolated content script (which, after
  // the user grants `http://*/*` via permissions.request() from the
  // options page, holds the runtime host permission).
  //
  // v1.2.0: the handlers below ship to the Chrome Web Store build too.
  // They are no-ops until the user (a) sets localLlmEnabled + URL from
  // the options page, and (b) approves the `http://*/*` optional host
  // permission prompt. Without those, handleLlmConfig returns
  // `config: null` and handleLlmCall short-circuits.
  async function handleLlmConfig(data) {
    const { id } = data;
    // [SECURITY] MAIN world (= ページが読める) には機密を出さない。LLM の URL・モデル・
    // 種別は isolated world と SW だけが持つ。ページには「有効か」「モード」「タイムアウト」
    // という非機密の表示用の値だけ返す。実際の URL/モデルは handleLlmCall が chrome.storage
    // から組み立てる (V-03 の解消, threat-model INV-4)。
    let cfg = null;
    try {
      const stored = await chrome.storage.local.get([
        "localLlmEnabled", "localLlmUrl", "localLlmMode", "localLlmTimeoutMs",
      ]);
      if (
        stored.localLlmEnabled === true &&
        typeof stored.localLlmUrl === "string" &&
        stored.localLlmUrl
      ) {
        cfg = {
          mode: stored.localLlmMode === "replace" ? "replace" : "detect",
          timeoutMs: Number(stored.localLlmTimeoutMs) || 120000,
        };
      }
    } catch (_) {}
    postToPage(
      { source: TAG_OUT, id, type: "llm-config-result", config: cfg }
    );
  }

  async function handleLlmCall(data) {
    const { id, system, user } = data;
    let result = null;
    // [SECURITY] ページが渡してきた config は信用しない。URL・パス・モデル・種別は
    // すべて chrome.storage の保存値から組み立てる。これで偽装した llm-call に任意の
    // パス (/api/pull など) やモデルを叩かせない (V-04 の解消, threat-model INV-3)。
    let config = null;
    try {
      const stored = await chrome.storage.local.get([
        "localLlmEnabled", "localLlmUrl", "localLlmModel", "localLlmKind", "localLlmTimeoutMs",
      ]);
      if (stored.localLlmEnabled === true && typeof stored.localLlmUrl === "string" && stored.localLlmUrl) {
        config = {
          url: stored.localLlmUrl.replace(/\/+$/, ""),
          model: stored.localLlmModel || "",
          kind: stored.localLlmKind === "openai-compat" ? "openai-compat" : "ollama",
          timeoutMs: Number(stored.localLlmTimeoutMs) || 120000,
        };
      }
    } catch (_) { config = null; }
    if (!config || !config.url) {
      postToPage({ source: TAG_OUT, id, type: "llm-call-result", result: null });
      return;
    }
    // Route the actual fetch through the service worker (background.js)
    // so Chrome's Private Network Access blocker doesn't reject an
    // HTTPS-page content script calling http://localhost.
    const isOpenAi = config.kind === "openai-compat";
    const url = config.url + (isOpenAi ? "/v1/chat/completions" : "/api/chat");
    // Ollama request needs THREE things for thinking-capable models
    // (Qwen3 family, Deepseek-R1, etc.) to emit visible tokens:
    //   1. think: false        — disables the built-in reasoning trace.
    //      Without this, the model burns the entire num_predict budget
    //      on internal <think>…</think> tokens that Ollama hides from
    //      the .message.content field, leaving content = "" at the end.
    //   2. format: "json"      — grammar-constrains the output to valid
    //      JSON so we don't need to strip markdown fences.
    //   3. num_predict: 2048   — enough for a 30-entity detect response
    //      without blowing the context window.
    const body = JSON.stringify(
      isOpenAi
        ? {
            model: config.model || "default",
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
            stream: false,
            temperature: 0,
            response_format: { type: "json_object" },
            max_tokens: 2048,
          }
        : {
            model: config.model || "qwen3:1.7b",
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
            stream: false,
            think: false,
            format: "json",
            options: {
              temperature: 0,
              num_predict: 2048,
            },
          }
    );
    // Retry loop for Ollama cold-start. A 9B/8B model can take 30–60s
    // to load into VRAM on first invocation and Ollama returns
    //   500 {"error":"unexpected server status: llm server loading model"}
    // (or a 503) during that window. The body comes back fast, so we
    // can retry cheaply without waiting for the full timeout. We only
    // retry on "loading model" responses — 403 CORS and hard errors
    // bail immediately.
    // Retry budget — split by cause. Cold-start 500/503 "loading
    // model" answers come back fast, so we can poll cheaply. Timeouts
    // (AbortError) are genuine inference stalls — we allow a small
    // number of re-runs so 9B thinking models that exceed one timeout
    // window still get a second chance after the KV cache is warm.
    const WARMUP_MAX = 6;      // 500/503 loading-model retries
    const WARMUP_DELAY_MS = 3000;
    const TIMEOUT_MAX = 2;     // AbortError retries (inference too slow)
    const TIMEOUT_DELAY_MS = 2000;
    let warmupTries = 0;
    let timeoutTries = 0;
    while (true) {
      try {
        const resp = await chrome.runtime.sendMessage({
          type: "LLM_FETCH",
          url,
          method: "POST",
          body,
          timeoutMs: config.timeoutMs || 120000,
        });
        if (resp && resp.ok && resp.body) {
          const j = JSON.parse(resp.body);
          result = isOpenAi
            ? j?.choices?.[0]?.message?.content
            : j?.message?.content;
          result = result || null;
          break;
        }
        const warming =
          resp &&
          (resp.status === 500 || resp.status === 503) &&
          typeof resp.body === "string" &&
          /loading model|model is still loading|server loading/i.test(resp.body);
        if (warming && warmupTries < WARMUP_MAX) {
          warmupTries++;
          await new Promise((r) => setTimeout(r, WARMUP_DELAY_MS));
          continue;
        }
        // SW-side fetch abort surfaces as { ok:false, error:"signal is
        // aborted without reason" } (or similar). Treat this the same
        // as a JS-side AbortError — allow a couple of re-runs.
        const abortLike =
          resp && !resp.ok && typeof resp.error === "string" &&
          /abort|aborted|AbortError/i.test(resp.error);
        if (abortLike && timeoutTries < TIMEOUT_MAX) {
          timeoutTries++;
          await new Promise((r) => setTimeout(r, TIMEOUT_DELAY_MS));
          continue;
        }
        // 応答の中身は残さない (LLM の出力に入力が含まれる)。番号だけ
        dlog("llm.http", { status: resp && Number.isInteger(resp.status) ? resp.status : 0 });
        break;
      } catch (err) {
        const isAbort = err && err.name === "AbortError";
        if (isAbort && timeoutTries < TIMEOUT_MAX) {
          timeoutTries++;
          await new Promise((r) => setTimeout(r, TIMEOUT_DELAY_MS));
          continue;
        }
        dlog("error", DL ? DL.errorFields(err, "llm") : {});
        break;
      }
    }
    postToPage({ source: TAG_OUT, id, type: "llm-call-result", result });
  }

  async function handleIsEnabled(data) {
    const { id } = data;
    let enabled = true;
    try {
      const stored = await chrome.storage.local.get("enabled");
      enabled = stored.enabled !== false;
    } catch (_) {
      enabled = true;
    }
    postToPage(
      { source: TAG_OUT, id, type: "is-enabled-result", enabled }
    );
  }
})();
