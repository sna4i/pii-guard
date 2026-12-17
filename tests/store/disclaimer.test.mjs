// 注意書き (F-173-05): すべての個人情報を見つけられるわけではないことを、掲載文と README の冒頭で伝える。
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => fs.readFileSync(path.join(REPO, p), "utf8");
export const DISCLAIMER_JA = "すべての個人情報を見つけられるわけではありません";

test("the store listing says, near the top, that not every piece of personal data is found", () => {
  const desc = read("browser-extension/STORE_DESCRIPTION.txt");
  const i = desc.indexOf(DISCLAIMER_JA);
  assert.ok(i >= 0, "注意書きが無い");
  assert.ok(i < desc.indexOf("■"), "最初の見出し (■) より前に置く");
});

test("the Japanese README says it before the first section", () => {
  const md = read("README.md");
  const i = md.indexOf(DISCLAIMER_JA);
  assert.ok(i >= 0, "注意書きが無い");
  assert.ok(i < md.indexOf("\n## "), "最初の節 (##) より前に置く");
});

test("the English README says it before the first section", () => {
  const md = read("README.en.md");
  const i = md.indexOf("does not find every piece of personal data");
  assert.ok(i >= 0, "disclaimer missing");
  assert.ok(i < md.indexOf("\n## "), "place it before the first section (##)");
});
