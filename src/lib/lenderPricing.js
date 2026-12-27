// src/lib/lenderPricing.js
//
// A lender's rate sheet, pasted in, priced for the borrower (Chris 2026-12-15).
// On a correspondent line the loan officer sets their own comp: "I want to make
// 2 points on this file." The sheet's Final Price plus that comp is what the
// borrower pays at each rate, and that is all the Rate & Points matrix gets.
//
// The sheet and the comp never go on the scenario: the borrower's link can read
// the scenario, so the comp would leave with it. They are saved beside it in
// Ops, for the book's loan officers only (`useLenderSheet.js`), or on this
// device when that is out of reach, and only rate + borrower points reach
// `rateLadder.rungs`. The usual comp (`loadComp`) is the person's own.
//
// Lender paid comp (Chris 2026-12-17, on a NewRez file): the lender pays it out
// of the price, so the sheet's prices already have it in. `comp.paidBy:
// "lender"` records the figure and adds nothing.
//
// Two ways in, one check:
//   parsePricingText  text copied off the lender's page (UWM's table, or any
//                     table with a rate first and a price after it)
//   rowsFromReading   what api/pricing-read.js copied off a screenshot
//   checkRows         every row must agree with itself: the dollar amount is
//                     the price times the loan, and P&I is the rate's payment
//                     on the loan. A row that disagrees is left out and shown.
//
// Prices are in points with the lender's sign: negative is a credit to the
// borrower (UWM's ($3,399.84)), the same sign the matrix uses. A sheet quoted
// on a 100 base (101.250 = 1.250 credit) is turned into points first.
// Pure: no React, no DOM (storage helpers take a storage object).

import { calcPI } from "./finance.js";
import { bookKey } from "./book.js";

const round3 = (v) => Math.round(v * 1000) / 1000;
const round2 = (v) => Math.round(v * 100) / 100;

/** "($3,399.84)" → -3399.84, "$5,122.49" → 5122.49, "-0.425" → -0.425 */
export function parseNum(tok) {
  const s = String(tok || "").trim();
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || /^-|^−/.test(s.replace(/^\(/, ""));
  const n = parseFloat(s.replace(/[()$,\s−-]/g, ""));
  if (!isFinite(n)) return null;
  return neg ? -n : n;
}

const isNumTok = (t) => /^\(?[-−]?\$?\d[\d,]*(\.\d+)?\)?%?$/.test(t);
const isDollarTok = (t) => /\$/.test(t) || (/^\(.*\)$/.test(t) && /,/.test(t));

/** An off rate like 5.999 or 6.49: not on the ⅛ grid. */
export const offGrid = (rate) => Math.abs(rate * 8 - Math.round(rate * 8)) > 1e-6;

/** Loan amount printed on the sheet ("Total Loan Amount: $800,000.00"). */
function sheetLoanOf(text) {
  const m = String(text).match(/loan\s*amount[^$\d]*\$?\s*([\d,]+(?:\.\d+)?)/i);
  const v = m ? parseNum(m[1]) : null;
  return v && v > 10000 ? v : null;
}

/** "Rates effective as of 12/15/2026 9:30" → "2026-12-15" */
function sheetDateOf(text) {
  const m = String(text).match(/effective[^\d]*(\d{1,2})\/(\d{1,2})\/(\d{4})/i) || String(text).match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (!m) return "";
  return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

/** The program heading, when the paste carries one ("CONVENTIONAL ELITE 30 YEAR FIXED"). */
function productOf(text) {
  const line = String(text).split(/\r?\n/).map((l) => l.trim()).find((l) => /\b(fixed|arm|year|yr)\b/i.test(l) && /[a-z]/i.test(l) && !/\d\.\d/.test(l) && l.length < 70);
  return line || "";
}

/** A price on a 100 base (101.25) to points (-1.25 credit). */
const toPoints = (p) => (p > 80 && p < 120 ? round3(100 - p) : p);

/**
 * Pick the Final Price among a row's price columns. With a dollar column, the
 * one whose dollars match it (UWM: base -0.100, final -0.425, ($3,399.84) on
 * $800,000 is the final). Without one, the last price before the dollars.
 */
function pickFinal(prices, dollar, loan) {
  if (!prices.length) return null;
  if (dollar !== null && loan > 0 && prices.length > 1) {
    let best = prices[prices.length - 1], bd = Infinity;
    for (const p of prices) {
      const d = Math.abs(Math.abs(toPoints(p) * loan / 100) - Math.abs(dollar));
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  return prices[prices.length - 1];
}

/**
 * Text copied off the lender's page → { rows, sheetLoan, asOf, product }.
 * A row is a line that starts with a rate (1 to 15) and has a price after it.
 * Lines that start with words (headings, the pricing breakdown) are skipped.
 */
export function parsePricingText(text, { loan = 0 } = {}) {
  const src = String(text || "");
  // Locked base | locked final | today's base | today's final: read the lock.
  const locked = /locked\s+final/i.test(src);
  const sheetLoan = sheetLoanOf(src);
  const L = sheetLoan || loan;
  const rows = [];
  for (const raw of src.split(/\r?\n/)) {
    const toks = raw.replace(/\//g, " ").split(/[\s\t]+/).filter(Boolean);
    if (toks.length < 2 || !isNumTok(toks[0]) || isDollarTok(toks[0])) continue;
    const rate = parseNum(toks[0]);
    if (!(rate >= 1 && rate <= 15)) continue;
    const rest = toks.slice(1).filter(isNumTok);
    const firstDollar = rest.findIndex(isDollarTok);
    const priceToks = (firstDollar === -1 ? rest : rest.slice(0, firstDollar)).filter((t) => !isDollarTok(t));
    const prices = priceToks.map(parseNum).filter((v) => v !== null && Math.abs(v) <= 120);
    if (!prices.length) continue;
    const dollars = rest.filter(isDollarTok).map(parseNum);
    const dollar = dollars.length ? dollars[0] : null;
    // Columns are never mixed (CLAUDE.md): on a locked page a wrapped or
    // partial row with no locked price is dropped, never read as today's.
    if (locked && prices.length < 4) continue;
    const final = locked ? prices[1] : pickFinal(prices, dollar, L);
    rows.push({ rate: round3(rate), final: toPoints(final), dollar, pi: dollars.length > 1 ? dollars[1] : null });
  }
  return { rows, sheetLoan, asOf: sheetDateOf(src), product: productOf(src), locked: locked && rows.length > 0 };
}

/** What api/pricing-read.js copied off a screenshot → the same shape. */
export function rowsFromReading(reading) {
  const r = reading || {};
  // A locked loan's sheet prints the locked day's prices beside today's. The
  // file is priced off the lock (Chris 2026-12-22): once any row has a locked
  // final price, only that column is read, never mixed with today's.
  const has = (v) => v !== null && v !== undefined && isFinite(+v);
  const locked = (Array.isArray(r.rows) ? r.rows : []).some((x) => has(x?.locked_final_price));
  const rows = (Array.isArray(r.rows) ? r.rows : []).map((x) => {
    const rate = +x?.rate;
    const fp = locked ? x?.locked_final_price : (x?.final_price ?? x?.base_price);
    if (!(rate >= 1 && rate <= 15) || fp === null || fp === undefined || !isFinite(+fp)) return null;
    return {
      rate: round3(rate), final: toPoints(+fp),
      dollar: isFinite(+x.dollar_amount) && x.dollar_amount !== null ? +x.dollar_amount : null,
      pi: isFinite(+x.principal_interest) && x.principal_interest !== null ? +x.principal_interest : null,
    };
  }).filter(Boolean);
  const loan = +r.loan_amount;
  const m = String(r.effective_date || "").match(/(\d{4})-(\d{2})-(\d{2})/);
  return { rows, sheetLoan: loan > 10000 ? loan : null, asOf: m ? m[0] : "", product: String(r.product || "").slice(0, 80), lender: String(r.lender || "").slice(0, 60), locked };
}

/**
 * Hold every row to its own figures. Dollar amount must be the price on the
 * sheet's loan (within $5, UWM's are off by cents); P&I must be the rate's
 * payment on that loan (within $1.50). A row with neither figure is kept and
 * marked unchecked. Duplicate rates keep the first (UWM repeats the selected
 * rate above the table).
 */
export function checkRows(rows, { loan, termYears = 30 }) {
  const seen = new Set();
  const out = [];
  for (const r of rows || []) {
    if (seen.has(r.rate)) continue;
    seen.add(r.rate);
    const problems = [];
    if (loan > 0 && r.dollar !== null && r.dollar !== undefined) {
      if (Math.abs(Math.abs(r.final * loan / 100) - Math.abs(r.dollar)) > 5) problems.push("dollar amount doesn't match the price");
    }
    if (loan > 0 && r.pi !== null && r.pi !== undefined) {
      if (Math.abs(calcPI(loan, r.rate, termYears) - r.pi) > 1.5) problems.push("P&I doesn't match the rate");
    }
    const checked = loan > 0 && ((r.dollar ?? null) !== null || (r.pi ?? null) !== null);
    out.push({ ...r, ok: problems.length === 0, checked, problems });
  }
  return out.sort((a, b) => b.rate - a.rate);
}

/** Does the lender pay the comp out of the sheet's own prices? */
export const lenderPaid = (comp) => comp?.paidBy === "lender";

/** Has the comp been dealt with? At $0 and borrower paid, nobody has set it, and
 *  the client would be shown the lender's price with nothing in it. */
export const compSettled = (comp, loan) => lenderPaid(comp) || compPoints(comp, loan) > 0;

/** Comp in points for this loan: points as typed, or dollars over the loan. */
export function compPoints(comp, loan) {
  if (!comp) return 0;
  if (comp.mode === "usd") return loan > 0 ? round3((+comp.usd || 0) / loan * 100) : 0;
  return round3(+comp.pts || 0);
}

/** Comp in dollars for this loan. */
export function compDollars(comp, loan) {
  if (!comp) return 0;
  if (comp.mode === "usd") return Math.round(+comp.usd || 0);
  return Math.round((+comp.pts || 0) * loan / 100);
}

/**
 * The borrower's price at each rate: lender's final price + comp (nothing is
 * added when the lender pays it). `keep`
 * limits the rows to that many rates either side of the borrower's par
 * (0 = every rate); off-grid rates (5.999) are left out unless asked for.
 * Returns the rows for the loan officer's preview and the rungs for the matrix.
 */
export function priceForBorrower(checked, { comp, loan, keep = 6, offRates = false, adj = 0 }) {
  const cp = lenderPaid(comp) ? 0 : compPoints(comp, loan);
  const shift = Number(adj) || 0; // the escrow add-on, put on or taken off (escrowShift)
  let rows = (checked || []).filter((r) => r.ok && (offRates || !offGrid(r.rate)))
    .map((r) => ({ ...r, comp: cp, pts: round3(r.final + cp + shift) }))
    .sort((a, b) => b.rate - a.rate);
  let parIdx = -1;
  if (rows.length) {
    parIdx = 0;
    rows.forEach((r, i) => { if (Math.abs(r.pts) < Math.abs(rows[parIdx].pts) - 1e-9) parIdx = i; });
    if (keep > 0) {
      const lo = Math.max(0, parIdx - keep), hi = Math.min(rows.length, parIdx + keep + 1);
      rows = rows.slice(lo, hi);
      parIdx -= lo;
    }
  }
  return { rows, par: parIdx >= 0 ? rows[parIdx] : null, compPts: cp, rungs: rows.map((r) => ({ rate: r.rate, pts: r.pts })) };
}

/* ── The escrow add-on (Chris 2026-12-23) ───────────────────────
   Some lenders charge for waiving escrows: on a NewRez Smart Edge file the
   price is 0.125 points worse when the borrower pays tax and insurance
   themselves, and the hit goes away when both are in the payment. A sheet
   carries it as `escrow: { pts, basis }`:
     pts    the add-on, in points of the loan
     basis  what the sheet's own prices were quoted for: "waived" (the hit is
            already in them) or "escrowed" (it is not)
   A sheet with no add-on prices the same either way. */

/** Whatever was saved → { pts, basis }, or null when the sheet has none. */
export function escrowAdj(v) {
  const pts = round3(Number(v?.pts) || 0);
  return pts > 0 && pts <= 5 ? { pts, basis: v.basis === "escrowed" ? "escrowed" : "waived" } : null;
}

/** Points to add to the sheet's own price for a loan that has (`escrowed`
 *  true) or has not (false) both tax and insurance in the payment. With
 *  `escrowed` unknown the sheet is read as quoted. */
export function escrowShift(esc, escrowed) {
  const e = escrowAdj(esc);
  if (!e || escrowed === undefined || escrowed === null) return 0;
  return e.basis === "waived" ? (escrowed ? -e.pts : 0) : (escrowed ? 0 : e.pts);
}

/* ── The loan officer's device only ─────────────────────────── */

const SHEET_KEY = "bp_lender_pricing";
const COMP_KEY = "bp_lo_comp";
const MAX_SHEETS = 40;

const store = (s) => s || (typeof localStorage !== "undefined" ? localStorage : null);
const readJson = (s, k) => { try { return JSON.parse(store(s)?.getItem(k) || "null"); } catch { return null; } };

/** The loan officer's usual comp, per book (Gina works for two loan officers). */
export function loadComp(storage) {
  const c = readJson(storage, bookKey(COMP_KEY));
  return c && (c.mode === "pts" || c.mode === "usd") ? { mode: c.mode, pts: +c.pts || 0, usd: +c.usd || 0 } : { mode: "pts", pts: 0, usd: 0 };
}
export function saveComp(comp, storage) {
  try { store(storage)?.setItem(bookKey(COMP_KEY), JSON.stringify(comp)); } catch { /* full or blocked */ }
}

/** The whole panel off the screen, for a screenshot or a screen share. On the
 *  device and for every scenario: it stays off until the eye brings it back. */
const HIDE_KEY = "bp_lender_pricing_hidden";
export function loadPricingHidden(storage) {
  try { return store(storage)?.getItem(HIDE_KEY) === "1"; } catch { return false; }
}
export function savePricingHidden(on, storage) {
  try { if (on) store(storage)?.setItem(HIDE_KEY, "1"); else store(storage)?.removeItem(HIDE_KEY); } catch { /* storage off */ }
}
/** The sheet pasted for one scenario, with the comp used on it. */
export function loadSheet(id, storage) {
  if (!id) return null;
  const all = readJson(storage, SHEET_KEY) || {};
  return all[id] || null;
}
export function saveSheet(id, sheet, storage) {
  if (!id) return;
  const all = readJson(storage, SHEET_KEY) || {};
  if (sheet) all[id] = { ...sheet, at: Date.now() }; else delete all[id];
  const ids = Object.keys(all).sort((a, b) => (all[b].at || 0) - (all[a].at || 0)).slice(0, MAX_SHEETS);
  const kept = Object.fromEntries(ids.map((k) => [k, all[k]]));
  try { store(storage)?.setItem(SHEET_KEY, JSON.stringify(kept)); } catch { /* full or blocked */ }
}

export { round2 };
