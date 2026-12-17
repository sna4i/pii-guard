// tint.js — 入力欄の見た目が決める色の計算 (読む・輝度・重ねる)。色を選ぶ機能は 1.7.2 で消えた。
//
// content script (composer-toggle.js) と adapter から使う。DOM に触れない純粋な関数だけを置き、
// Node でもテストできるようにする (tests/engine/tint.test.mjs)。
"use strict";

(function attach(root) {
  // "#rrggbb" か "#rgb" を小文字の "#rrggbb" にする。読めなければ null
  function normalizeTint(value) {
    if (typeof value !== "string") return null;
    const s = value.trim().toLowerCase();
    let m = /^#([0-9a-f]{6})$/.exec(s);
    if (m) return "#" + m[1];
    m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s);
    if (m) return "#" + m[1] + m[1] + m[2] + m[2] + m[3] + m[3];
    return null;
  }

  // "#rrggbb"、"rgb(r, g, b)"、"rgba(r, g, b, a)"、"rgb(r g b / a)" を
  // { r, g, b, a } にする。読めなければ null。oklch() などは呼び出し側
  // (ブラウザ) で sRGB に直してから渡す
  function parseColor(value) {
    if (typeof value !== "string") return null;
    const s = value.trim().toLowerCase();
    const hex = normalizeTint(s);
    if (hex) {
      return { r: parseInt(hex.slice(1, 3), 16), g: parseInt(hex.slice(3, 5), 16), b: parseInt(hex.slice(5, 7), 16), a: 1 };
    }
    const m = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*(?:[,/]\s*([\d.]+)(%?)\s*)?\)$/.exec(s);
    if (!m) return null;
    const [r, g, b] = [m[1], m[2], m[3]].map(Number);
    if (![r, g, b].every((x) => Number.isFinite(x) && x >= 0 && x <= 255)) return null;
    let a = 1;
    if (m[4] !== undefined) {
      a = Number(m[4]) / (m[5] === "%" ? 100 : 1);
      if (!Number.isFinite(a) || a < 0 || a > 1) return null;
    }
    return { r: Math.round(r), g: Math.round(g), b: Math.round(b), a };
  }

  function luminance(c) {
    return (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
  }

  // 下から上へ並べた色 (layers[0] がいちばん下) を、不透明な土台 base の上に重ねた色。
  // ChatGPT の保護入力欄の面の色を、半透明の箱とその下の色から求めるのに使う (docs/release-1.7.1.md の D-SC-01)
  function flatten(layers, base) {
    let r = base.r, g = base.g, b = base.b;
    for (const c of layers || []) {
      if (!c) continue;
      const a = Math.max(0, Math.min(1, typeof c.a === "number" ? c.a : 1));
      r = c.r * a + r * (1 - a);
      g = c.g * a + g * (1 - a);
      b = c.b * a + b * (1 - a);
    }
    return { r: Math.round(r), g: Math.round(g), b: Math.round(b), a: 1 };
  }

  const api = { parseColor, luminance, flatten };
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.PiiGuardTint = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
