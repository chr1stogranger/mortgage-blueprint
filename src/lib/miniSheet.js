// ─── Side Notes calculator: a three-column sheet (2026-12-02) ────────────────
// The Calculator card in components/SideNotesPanel.jsx. Cells work the way a
// spreadsheet's do:
//
//   450000          a number ($ , % k m all read: $450,000  6.5%  850k)
//   Down payment    anything else is a label
//   =B1*20%         starts with "=": math on other cells
//   =sum(B1:B4)     a range, inside any of noteCalc's functions
//   =price-B2       the loan's own figures by name (the Notes tab's names)
//
// The math is lib/noteCalc.js, so a cell reads exactly like a Notes calc line.
// What a scenario stores is just { A1: "typed text", ... } under
// sideNotes.sheet; results are never saved.
import { evalCalcLines } from "./noteCalc.js";

export const SHEET_COLS = ["A", "B", "C"];
export const SHEET_MIN_ROWS = 6;
export const SHEET_MAX_ROWS = 40;
const MAX_TEXT = 200;

const REF_RE = /^([A-C])([1-9][0-9]?)$/;
const parseRef = (ref) => {
  const m = REF_RE.exec(String(ref || "").toUpperCase());
  if (!m) return null;
  const row = Number(m[2]);
  return row >= 1 && row <= SHEET_MAX_ROWS ? { col: m[1], row } : null;
};

/** Whatever was saved → { A1: "text" } with only real cells that hold something. */
export function normalizeSheet(v) {
  const out = {};
  if (!v || typeof v !== "object") return out;
  for (const [k, raw] of Object.entries(v)) {
    const ref = parseRef(k);
    if (!ref || (typeof raw !== "string" && typeof raw !== "number")) continue;
    const text = String(raw).trim().slice(0, MAX_TEXT);
    if (text) out[ref.col + ref.row] = text;
  }
  return out;
}

/** Rows to draw: one blank row under the last used one, never fewer than six. */
export function sheetRows(cells) {
  let last = 0;
  for (const k of Object.keys(cells || {})) { const r = parseRef(k); if (r && r.row > last) last = r.row; }
  return Math.min(SHEET_MAX_ROWS, Math.max(SHEET_MIN_ROWS, last + 1));
}

// "B1:B4" → "B1,B2,B3,B4" (a block when the columns differ).
const expandRanges = (expr) => expr.replace(/\b([A-Ca-c])([0-9]{1,2})\s*:\s*([A-Ca-c])([0-9]{1,2})\b/g, (_, c1, r1, c2, r2) => {
  const a = SHEET_COLS.indexOf(c1.toUpperCase()), b = SHEET_COLS.indexOf(c2.toUpperCase());
  const lo = Math.min(Number(r1), Number(r2)), hi = Math.min(SHEET_MAX_ROWS, Math.max(Number(r1), Number(r2)));
  const refs = [];
  for (let c = Math.min(a, b); c <= Math.max(a, b); c += 1) for (let r = lo; r <= hi; r += 1) refs.push(SHEET_COLS[c] + r);
  return refs.join(",");
});

// A cell that is only a number: 450000  $450,000.00  -1,250  6.5%  850k
const NUMBER_RE = /^-?\s*\$?\s*(\d[\d,]*\.?\d*|\.\d+)\s*[kKmM]?\s*%?$/;

/**
 * Work out every cell.
 *   cells — { A1: "typed text" }
 *   vars  — the loan's figures by name: { price: { v, k }, ... }
 * Returns { A1: { type, value, kind, error } } for the cells that hold
 * something. type is "text" (a label), "num" (a typed number), "formula" or
 * "error" (a formula that can't be worked out; `error` says why).
 */
export function evalSheet(cells, vars = {}) {
  const src = normalizeSheet(cells);
  const done = {};
  const busy = new Set();
  const fail = (error) => ({ type: "error", value: null, kind: null, error });

  const cell = (ref) => {
    if (done[ref]) return done[ref];
    const raw = src[ref];
    if (raw === undefined) return null;
    if (!raw.startsWith("=")) {
      const r = NUMBER_RE.test(raw) ? evalCalcLines(raw)[0] : null;
      done[ref] = r && r.value !== null && r.value !== undefined
        ? { type: "num", value: r.value, kind: r.kind, error: null }
        : { type: "text", value: null, kind: null, error: null };
      return done[ref];
    }
    if (busy.has(ref)) return fail("refers back to itself");
    busy.add(ref);
    const expr = expandRanges(raw.slice(1));
    const scope = { ...vars };
    let bad = null;
    for (const m of expr.matchAll(/\b[A-Ca-c][0-9]{1,2}\b/g)) {
      const dep = m[0].toUpperCase();
      if (!parseRef(dep) || scope[dep]) continue;
      const d = cell(dep);
      if (d && d.type === "error") { bad = d.error === "refers back to itself" ? d.error : `${dep} has an error`; break; }
      // An empty cell or a label counts as zero, as in a spreadsheet's SUM.
      scope[dep] = d && d.value !== null ? { v: d.value, k: d.kind } : { v: 0, k: "num" };
    }
    busy.delete(ref);
    if (bad) { done[ref] = fail(bad); return done[ref]; }
    if (!expr.trim()) { done[ref] = fail("nothing after ="); return done[ref]; }
    // Parentheses keep noteCalc from reading "name = ..." or "Label: ..." here.
    const r = evalCalcLines(`(${expr})`, scope)[0];
    done[ref] = r && r.value !== null && r.value !== undefined
      ? { type: "formula", value: r.value, kind: r.kind, error: null }
      : fail((r && r.error) || "can't work this out");
    return done[ref];
  };

  const out = {};
  for (const ref of Object.keys(src)) out[ref] = cell(ref);
  return out;
}
