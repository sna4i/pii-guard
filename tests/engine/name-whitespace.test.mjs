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

// 1.7.7: 姓のあとの空白に続く、名前ではない語まで伏せない。敬称は伏せ字の外に残す (同じ人が同じ番号になる)
test("T-NAME-04 姓のあとに続く、よくある語は伏せずに残す", async () => {
  const cases = {
    "田中 資料を送ってください": "<JP_SURNAME_1> 資料を送ってください",
    "鈴木 確認お願いします": "<JP_SURNAME_1> 確認お願いします",
    "担当 田中 電話 090-1234-5678": "担当 <JP_SURNAME_1> 電話 <PHONE_NUMBER_1>",
    "高橋 経理部": "<JP_SURNAME_1> 経理部",
    "田中 営業部長": "<JP_SURNAME_1> 営業部長",
    "田中 会議資料": "<JP_SURNAME_1> 会議資料",
    "渡辺 明日 休み": "<JP_SURNAME_1> 明日 休み",
    "伊藤 了解": "<JP_SURNAME_1> 了解",
    "福田 商店": "<JP_SURNAME_1> 商店",
    "佐藤 東京出張": "<JP_SURNAME_1> 東京出張",
    "山田 マネージャー": "<JP_SURNAME_1> マネージャー",
  };
  for (const [text, want] of Object.entries(cases)) assert.equal(await masked(text), want, text);
});
test("T-NAME-05 空白のある姓名に敬称が付いても、敬称は残り、同じ人は同じ番号になる", async () => {
  assert.equal(await masked("山田 太郎様と山田 太郎さん、山田 太郎"), "<JP_SURNAME_1>様と<JP_SURNAME_1>さん、<JP_SURNAME_1>");
});
test("T-NAME-06 漢字 1〜3 字とカタカナの名を、文の中でも伏せる", async () => {
  assert.equal(await masked("担当は佐藤 健です"), "担当は<JP_SURNAME_1>です");
  assert.equal(await masked("鈴木 美咲と高橋 健太郎、田中 ミカ"), "<JP_SURNAME_1>と<JP_SURNAME_2>、<JP_SURNAME_3>");
});
test("T-NAME-07 名のあとに肩書きや「宛」「本人」が続いても、名を残さない", async () => {
  const cases = {
    "田中 太郎部長に連絡": "<JP_SURNAME_1>部長に連絡",
    "田中 太郎課長": "<JP_SURNAME_1>課長",
    "鈴木 一郎主任と": "<JP_SURNAME_1>主任と",
    "伊藤 美咲本人": "<JP_SURNAME_1>本人",
    "佐藤 花子宛": "<JP_SURNAME_1>宛",
  };
  for (const [text, want] of Object.entries(cases)) assert.equal(await masked(text), want, text);
  assert.ok(!(await masked("山田 太郎社長")).includes("太郎"));
});
test("T-NAME-08 ひらがなの名は、敬称が続くときに伏せる", async () => {
  assert.equal(await masked("中村 さくらさん"), "<JP_SURNAME_1>さん");
  assert.equal(await masked("山本 ゆき様"), "<JP_SURNAME_1>様");
  assert.equal(await masked("田中 よろしくお願いします"), "<JP_SURNAME_1> よろしくお願いします");
});
test("T-NAME-09 名のあとに部署やよくある語がじかに続いても、名を残さない", async () => {
  const cases = {
    "田中 太郎営業部長": "<JP_SURNAME_1>営業部長",
    "田中 太郎担当": "<JP_SURNAME_1>担当",
    "山田 花子名義の口座": "<JP_SURNAME_1>名義の口座",
    "佐藤 健確認済み": "<JP_SURNAME_1>確認済み",
    "鈴木 ミカ担当": "<JP_SURNAME_1>担当",
  };
  for (const [text, want] of Object.entries(cases)) assert.equal(await masked(text), want, text);
});
