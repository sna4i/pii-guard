// tests/store/clear-buttons.test.mjs — 消すボタンの名前と、それを案内する文のずれ (1.7.2 から)
//
// 設定画面には「全削除」(除外リスト) と「すべて消す」(動作ログ) の 2 つがある。1.7.2 の CHANGELOG と
// PRIVACY は、色の値 (chatTint) を消すのに「すべて消す」と書いたが、それは動作ログを消すボタンで、
// 色の値は消えなかった。案内の文と、実際にそのボタンが消すものを突き合わせる。
//
// Run: node --test tests/store/
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const optionsJs = read("browser-extension/options.js");

// ボタンの id ごとに、その handler がどの storage のキーを書くかを取り出す。
// handler が関数を呼ぶだけなら、その関数の中まで見る (clear-btn は clearAllowlist を呼ぶ)
function keysWrittenBy(id) {
  const line = optionsJs.split("\n").find((l) => l.includes(`$("${id}").addEventListener`));
  assert.ok(line, `${id} の handler が見つからない`);
  let body = line;
  const call = line.match(/,\s*([A-Za-z0-9_]+)\s*\)/);
  if (call) {
    const fn = optionsJs.match(new RegExp(`(?:async )?function ${call[1]}\\([^)]*\\) \\{([\\s\\S]*?)\\n\\}`));
    if (fn) body += "\n" + fn[1];
  }
  return [...body.matchAll(/chrome\.storage\.local\.set\(\{\s*([A-Za-z0-9_]+)/g)].map((x) => x[1]);
}

test("「全削除」は除外リストだけを消す", () => {
  assert.deepEqual(keysWrittenBy("clear-btn"), ["maskAllowlist"]);
});

test("「すべて消す」は動作ログの日付のキーを消す (例外リストだけではない)", () => {
  const m = optionsJs.match(/\$\("log-clear"\)\.addEventListener\("click", async \(\) => \{([\s\S]*?)\n\}\);/);
  assert.ok(m, "log-clear の handler が見つからない");
  assert.match(m[1], /diagLog/, "「すべて消す」が動作ログを消していない");
  assert.doesNotMatch(m[1], /maskAllowlist/, "「すべて消す」が除外リストを消している");
});

test("色の値 (chatTint) を消す案内は、そのボタンが実際に消すかを書いている", () => {
  const changelog = read("browser-extension/CHANGELOG.md");
  const privacy = read("browser-extension/PRIVACY.md");
  // 「すべて消す」で chatTint を消せると書いていないこと (今は消えない)。
  // 消せないことを書いているかは、次の 3 つのどれかで確かめる
  for (const [name, text] of [["CHANGELOG.md", changelog], ["PRIVACY.md", privacy]]) {
    const line = (text.split("\n").find((l) => l.includes("chatTint") && l.includes("消す"))) || "";
    assert.ok(line, `${name} に chatTint を消す案内の行が無い`);
    assert.match(
      line,
      /消えません|消えない|消さない|自分で消して|残り続け/,
      `${name}: 「すべて消す」では消えないことを書いていない → ${line}`,
    );
  }
});
