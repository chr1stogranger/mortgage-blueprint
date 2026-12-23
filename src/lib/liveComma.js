// Commas while you type (Chris 2026-12-08): every number box in the app
// groups thousands as the digits go in, 100 → 1,000 → 10,000, the way the
// shared Inp box always has. One rule for every hand-built box.
//
//   onChange={(e) => { const r = liveComma(e); if (r) { setEdit(r.text); restoreCaret(e.target, r.caret); } }}
//
// Only the integer part is grouped; a decimal part is left exactly as typed
// ("1,234.5" stays "1,234.5" mid-typing). Anything that is not a number
// ("-", "", "1.2.3", letters) comes back unchanged, so a box that keeps a
// free-form edit string never loses what was typed.

// Group the integer part of a plain number string: "1234567.89" → "1,234,567.89".
export function groupDigits(s) {
  const str = String(s ?? "");
  const m = /^(-?)(\d*)(\.\d*)?$/.exec(str);
  if (!m) return str;
  const [, sign, int, dec = ""] = m;
  const trimmed = int.replace(/^0+(?=\d)/, "");
  return sign + trimmed.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + dec;
}

// Format a value typed into a box and say where the caret goes, so it stays
// after the same digit when a comma lands in front of it.
// `input` is the raw string, `caret` its selectionStart.
export function commaEdit(input, caret = String(input ?? "").length) {
  const raw = String(input ?? "");
  const bare = raw.replace(/,/g, "");
  if (!/^-?\d*\.?\d*$/.test(bare)) return { text: raw, caret };
  const text = groupDigits(bare);
  // Count the characters before the caret that are not commas, then find the
  // spot in the new text that has as many in front of it.
  const keep = raw.slice(0, caret).replace(/,/g, "").length;
  let pos = 0, seen = 0;
  while (pos < text.length && seen < keep) { if (text[pos] !== ",") seen++; pos++; }
  return { text, caret: pos };
}

// A dollar amount at rest in a box: commas, and both cents whenever there are
// any ("15,208.40", never "15,208.4"). Whole dollars stay whole.
export function dollarText(v) {
  if (v === "" || v == null) return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  const c = Math.round(n * 100) / 100;
  return groupDigits(Number.isInteger(c) ? String(c) : c.toFixed(2));
}

// What a number box shows at rest, by its own sign: dollars as above, a percent
// to three decimals (0.556, never 0.555556), anything else as it is.
export function boxText(v, prefix, suffix) {
  if (v === "" || v == null) return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return groupDigits(String(v));
  if (prefix === "$") return dollarText(n);
  if (String(suffix || "").startsWith("%")) return groupDigits(String(Math.round(n * 1000) / 1000));
  return groupDigits(String(v));
}

// For an <input onChange> event: the formatted text and caret.
export function liveComma(e) {
  const el = e.target;
  return commaEdit(el.value, el.selectionStart ?? el.value.length);
}

// Put the caret back after React writes the new value.
export function restoreCaret(el, caret) {
  if (!el || caret == null) return;
  requestAnimationFrame(() => {
    try { if (document.activeElement === el) el.setSelectionRange(caret, caret); } catch { /* not a text box */ }
  });
}

// The number a comma'd string stands for ("1,234.5" → 1234.5), NaN when none.
export function parseCommaNumber(s) {
  return parseFloat(String(s ?? "").replace(/[,\s$]/g, ""));
}
