// tests/engine/background-security.test.mjs — Service Worker の LLM_FETCH / Secure Composer の保安性
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const BACKGROUND = pathToFileURL(new URL("../../browser-extension/background.js", import.meta.url).pathname).href;
let backgroundLoads = 0;
let runtime;
let originalFetch;

function event() {
  const listeners = [];
  return {
    listeners,
    addListener(fn) { listeners.push(fn); },
  };
}

beforeEach(async () => {
  originalFetch = globalThis.fetch;
  const onConnect = event();
  const onMessage = event();
  runtime = { onConnect, onMessage };
  globalThis.chrome = {
    runtime: {
      id: "ext-id",
      getURL: (path) => `chrome-extension://ext-id/${path}`,
      getManifest: () => ({ version: "1.7.5" }),
      onInstalled: event(),
      onConnect,
      onMessage,
    },
    storage: {
      onChanged: event(),
      local: {
        async get(key) {
          if (key === "localLlmUrl") return { localLlmUrl: "http://127.0.0.1:11434" };
          return {};
        },
        async set() {},
        async remove() {},
      },
    },
    action: {
      async setBadgeText() {},
      async setBadgeBackgroundColor() {},
    },
    tabs: { onUpdated: event(), onRemoved: event() },
    offscreen: { async hasDocument() { return true; } },
  };
  await import(`${BACKGROUND}?security-test=${++backgroundLoads}`);
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete globalThis.chrome;
});

function sendRuntimeMessage(message) {
  return new Promise((resolve) => {
    const keepOpen = runtime.onMessage.listeners[0](message, { id: "ext-id" }, resolve);
    assert.equal(keepOpen, true, "LLM_FETCH の応答路が非同期で保持されていない");
  });
}

for (const status of [307, 308]) {
  test(`SEC-09 LLM_FETCH は ${status} redirect で本文を別ホストへ転送しない`, async () => {
    const forwardedBodies = [];
    globalThis.fetch = async (_url, init) => {
      // テスト用の転送先。redirect:"error" が指定されていれば fetch 本体がここで拒否する。
      if (init.redirect === "error") throw new TypeError(`redirect ${status} blocked`);
      forwardedBodies.push(init.body);
      return { ok: true, status: 200, async text() { return "redirected response"; } };
    };

    const response = await sendRuntimeMessage({
      type: "LLM_FETCH",
      url: "http://127.0.0.1:11434/api/chat",
      method: "POST",
      body: "private prompt",
    });

    assert.equal(response.ok, false, "redirect を成功応答として受け入れた");
    assert.deepEqual(forwardedBodies, [], "redirect 先へ本文を転送した");
  });
}

function connectSecurePort(role, frameId) {
  const onMessage = event();
  const onDisconnect = event();
  const isIframe = role === "sc-iframe";
  const port = {
    name: role,
    sender: {
      id: "ext-id",
      tab: { id: 7, url: "https://chatgpt.com/" },
      frameId,
      url: isIframe
        ? "chrome-extension://ext-id/secure-composer/secure-composer.html"
        : "https://chatgpt.com/",
    },
    sent: [],
    open: true,
    onMessage,
    onDisconnect,
    postMessage(message) {
      if (!this.open) throw new Error("disconnected port");
      this.sent.push(message);
    },
    disconnect() { this.open = false; },
    deliver(message) { for (const listener of onMessage.listeners) listener(message); },
    drop() {
      this.open = false;
      for (const listener of onDisconnect.listeners) listener();
    },
  };
  for (const listener of runtime.onConnect.listeners) listener(port);
  return port;
}

function pairedIframeAndContent(frameId = 23) {
  const content = connectSecurePort("sc-content", 0);
  const iframe = connectSecurePort("sc-iframe", frameId);
  content.sent.length = 0;
  iframe.sent.length = 0;
  return { content, iframe };
}

test("SEC-10 複製 iframe は正規ペアを置き換えず、複製削除後も正規 iframe が送信できる", () => {
  const { content, iframe } = pairedIframeAndContent();
  const duplicate = connectSecurePort("sc-iframe", 24);

  assert.equal(iframe.open, true, "複製の接続で正規 iframe が切断された");
  assert.deepEqual(iframe.sent, [], "複製の接続で正規 iframe が retired になった");
  assert.equal(duplicate.open, false, "複製 iframe がペアに残った");
  assert.deepEqual(duplicate.sent, [{ __sc: "retired" }], "複製 iframe が再接続を続けてしまう");

  duplicate.drop();
  const message = { __scReq: "request-1", type: "commit" };
  iframe.deliver(message);
  assert.deepEqual(content.sent.filter((item) => item.__scReq), [message], "複製削除後に正規 iframe の送信が content script へ届かない");
});

test("SEC-10 同一 frame の再読み込み・再接続は新しい iframe が正規ペアを引き継ぐ", () => {
  const { content, iframe } = pairedIframeAndContent();
  const reloaded = connectSecurePort("sc-iframe", 23);

  assert.equal(iframe.open, false, "同一 frame の古い iframe が残った");
  assert.deepEqual(iframe.sent, [{ __sc: "retired" }]);
  assert.equal(reloaded.open, true, "再読み込みした iframe が拒否された");

  iframe.drop();
  const message = { __scReq: "request-2", type: "commit" };
  reloaded.deliver(message);
  assert.deepEqual(content.sent.filter((item) => item.__scReq), [message], "再読み込み後の iframe の送信が content script へ届かない");
});
