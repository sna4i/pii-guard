// 姓名の間の空白を含む名前を、姓だけでなく全体として伏せる (T-NAME-01〜03)。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const engine = require("../../browser-extension/engine/engine.js");
async function masked(text) { return (await engine.maskSanitize(text, {})).sanitized_text; }
test("T-NAME-01 半角空白を含む姓名を全体として伏せる", async () => {
  assert.equal(await masked("山田 太郎"), "<JP_SURNAME_1>");
  assert.equal(await masked("山田 花子 と 佐藤 太郎"), "<JP_SURNAME_1> と <JP_SURNAME_2>");
});
test("T-NAME-02 全角空白を含む姓名も全体として伏せる", async () => {
  assert.equal(await masked("山田　太郎"), "<JP_SURNAME_1>");
});
test("T-NAME-03 役職や会社名の一部は姓名に含めない", async () => {
  assert.equal(await masked("山田 部長"), "<JP_SURNAME_1> 部長");
  assert.equal(await masked("山田 電機"), "<JP_SURNAME_1> 電機");
});
