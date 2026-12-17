// manifest の content_scripts の並びと、ファイルの中身の決まり (1.7.7、T-MF-01〜05)。
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build, OUT } from "../../scripts/build-page-engine.mjs";
const EXT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../browser-extension");
const load = (f) => JSON.parse(fs.readFileSync(path.join(EXT, f), "utf8"));
for (const f of ["manifest.json", "manifest.store.json"]) {
  const m = load(f);
  test(`T-MF-01 ${f}: ページの世界の一式が先で、どちらも document_start (通信路の手渡しの前提、D-CH-01)`, () => {
    const [main, iso] = m.content_scripts;
    assert.equal(m.content_scripts.length, 2);
    assert.equal(main.world, "MAIN"); assert.equal(iso.world, undefined);
    assert.equal(main.run_at, "document_start"); assert.equal(iso.run_at, "document_start");
    assert.deepEqual(main.matches, iso.matches);
    assert.equal(main.js.at(-1), "injected.js");
    assert.ok(iso.js.includes("content.js"));
    assert.ok(Number(m.minimum_chrome_version) >= 111, "world: MAIN は Chrome 111 から");
  });
  test(`T-MF-02 ${f}: content script のファイルがあり、Chrome が拒む文字 (U+FFFF など) を含まない`, () => {
    const files = new Set(m.content_scripts.flatMap((c) => c.js));
    assert.ok(files.size > 20, "対照: 調べるファイルがある");
    for (const js of files) {
      const t = new TextDecoder("utf-8", { fatal: true }).decode(fs.readFileSync(path.join(EXT, js)));
      for (const c of t) { const o = c.codePointAt(0); assert.ok(!((o & 0xfffe) === 0xfffe || (o >= 0xfdd0 && o <= 0xfdef)), `${js}: U+${o.toString(16)}`); }
    }
  });
  test(`T-MF-03 ${f}: ページに公開するのは保護入力欄のファイルだけ`, () => {
    for (const r of m.web_accessible_resources.flatMap((w) => w.resources)) assert.match(r, /^secure-composer\//);
  });
  test(`T-MF-04 ${f}: 同じファイルを 2 つの世界に並べない (Chrome は片方にしか読み込まない、D-CH-03)`, () => {
    const [main, iso] = m.content_scripts;
    assert.deepEqual(main.js.filter((x) => iso.js.includes(x)), []);
  });
}
test("T-MF-05 ページの世界のエンジンが、元のファイルから作り直した最新のもの", () => {
  assert.equal(fs.readFileSync(OUT, "utf8"), build(), "node scripts/build-page-engine.mjs を実行して");
});
