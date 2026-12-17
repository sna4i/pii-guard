// tests/engine/overlap.test.mjs — unit tests for the span overlap
// resolver and the tag-substitution pass.
//
// These live outside tests/vectors/*.json because the JSON vectors can
// only feed *text* through the engine, and every regex/dictionary
// detection is hardcoded to score 1.0 (engine.js). The bugs covered
// here only appear once detections carry *differing* scores, which
// happens the moment the ML detector is enabled (onnx-detector.js
// forwards the model softmax, always < 1.0).
//
// Run: node --test tests/engine/
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ENGINE = "../../browser-extension/engine/";
const engine = require(ENGINE + "engine.js");
const aggregate = require(ENGINE + "aggregate.js");

const det = (entity_type, start, end, text, score) => ({
  entity_type, start, end, text, score, action: "masked",
});

test("longer span wins over a nested shorter one even when it scores lower", () => {
  // The most common Japanese case once ML is on: the NER model returns
  // the full name 山田太郎 with a softmax score, while the surname
  // dictionary returns 山田 with the hardcoded 1.0.
  const kept = engine.resolveOverlaps([
    det("PROPER_NOUN_PERSON", 3, 7, "山田太郎", 0.87),
    det("JP_SURNAME", 3, 5, "山田", 1.0),
  ]);

  assert.equal(kept.length, 1, "the nested shorter span must be dropped");
  assert.equal(kept[0].entity_type, "PROPER_NOUN_PERSON");
  assert.equal(kept[0].text, "山田太郎");
});

test("partially overlapping spans are reduced to one", () => {
  // 東京都渋谷区 (dict) vs 渋谷区神南1-1 (regex) — neither contains the
  // other, so containment-only resolution leaves both and the tag pass
  // corrupts the string.
  const kept = engine.resolveOverlaps([
    det("JP_PREFECTURE_DICT", 0, 6, "東京都渋谷区", 1.0),
    det("ADDRESS", 3, 11, "渋谷区神南1-1", 1.0),
  ]);

  assert.equal(kept.length, 1, "overlapping spans must not both survive");
});

test("disjoint spans are all kept", () => {
  const kept = engine.resolveOverlaps([
    det("JP_SURNAME", 0, 2, "山田", 1.0),
    det("EMAIL_ADDRESS", 5, 15, "a@b.example", 1.0),
  ]);

  assert.equal(kept.length, 2);
});

test("applyTagMask never emits a partially overwritten placeholder", () => {
  // Regression guard for the corruption itself: even if a caller hands
  // applyTagMask overlapping spans, the output must not contain a torn
  // placeholder such as "<JP_SURNAME_1>ROPER_NOUN_PERSON_1>".
  const out = aggregate.applyTagMask("担当は山田太郎さんです", [
    det("PROPER_NOUN_PERSON", 3, 7, "山田太郎", 0.87),
    det("JP_SURNAME", 3, 5, "山田", 1.0),
  ]);

  // Strip every well-formed <LABEL_n> placeholder; nothing placeholder
  // shaped may be left behind.
  const residue = out.replace(/<[A-Z_]+_\d+>/g, "");
  assert.ok(
    !/[A-Z_]{3,}_\d+>/.test(residue),
    `torn placeholder in output: ${JSON.stringify(out)}`,
  );
});

test("identical spans resolve to the more severe label", () => {
  // Two rules matching the same span must not be settled by label name,
  // or a credential leak silently downgrades to whatever sorts first.
  // DATE (low) vs SECRET (critical) is chosen deliberately: alphabetical
  // order picks the WRONG one here, so this fails unless severity is
  // actually consulted. (URL vs SECRET would pass by luck.)
  const kept = engine.resolveOverlaps([
    det("DATE", 0, 20, "2026-01-01 00:00:00", 1.0),
    det("SECRET", 0, 20, "2026-01-01 00:00:00", 1.0),
  ]);

  assert.equal(kept.length, 1);
  assert.equal(kept[0].entity_type, "SECRET");
});

test("severity tie-break does not override the longer span", () => {
  // Severity only breaks ties. A longer medium-severity span must still
  // beat a shorter critical one, or ML full-name spans would collapse
  // back to their dictionary fragments.
  const kept = engine.resolveOverlaps([
    det("URL", 0, 30, "https://example.com/a/b/c/dddd", 1.0),
    det("SECRET", 0, 10, "https://ex", 1.0),
  ]);

  assert.equal(kept.length, 1);
  assert.equal(kept[0].entity_type, "URL");
});

test("maskAggregated and maskSanitize agree on the label for one span", async () => {
  // A bare 12-digit run matches both MY_NUMBER and DRIVERS_LICENSE over
  // the identical span. Whichever wins, both entry points must agree —
  // the sidebar shows one label while the other is what actually gets
  // substituted into the outgoing text.
  const text = "番号は 123456789012 です";
  const agg = await engine.maskAggregated(text, {});
  const san = await engine.maskSanitize(text, {});

  const aggLabels = agg.aggregated.map((e) => e.label);
  const sanLabels = san.detections.map((d) => d.entity_type);

  assert.deepEqual(
    [...new Set(sanLabels)].sort(),
    [...new Set(aggLabels)].sort(),
    "the two entry points disagree on the label for the same span",
  );
});

test("the same name written with or without a space shares a placeholder", async () => {
  // A record writes 「山田 太郎」 in a labelled field and 「山田太郎様」 in
  // prose. Keying the placeholder on the raw surface makes them two
  // different entities, so un-masking turns one person into two.
  const text = "氏名：山田 太郎\n担当の山田太郎様より連絡";
  const agg = await engine.maskAggregated(text, {});
  const names = agg.aggregated.filter((e) => e.label === "JP_SURNAME");

  assert.ok(names.length >= 2, "expected both spellings to be detected");
  assert.equal(
    new Set(names.map((e) => e.placeholder)).size,
    1,
    `same person got ${names.length} placeholders: ${names.map((e) => `${e.placeholder}<-${e.value}`).join(", ")}`,
  );
});

test("SEC-07 crossing user force-masks do not leave a trailing fragment", async () => {
  const san = await engine.maskSanitize("abcdef", {
    userForceMaskEntries: [{ value: "abc" }, { value: "bcdef" }],
  });

  assert.equal(san.sanitized_text, "<USER_DEFINED_OTHER_1>");
});

test("SEC-11 different space-separated names get distinct placeholders everywhere", async () => {
  const text = "氏名：山田 太郎\n氏名：山田 花子";
  const agg = await engine.maskAggregated(text, {});
  const san = await engine.maskSanitize(text, {});
  const names = agg.aggregated.filter((e) => e.label === "JP_SURNAME");

  assert.deepEqual(names.map((e) => e.placeholder), ["<JP_SURNAME_1>", "<JP_SURNAME_2>"]);
  assert.equal(san.sanitized_text, "氏名：<JP_SURNAME_1>\n氏名：<JP_SURNAME_2>");
});
