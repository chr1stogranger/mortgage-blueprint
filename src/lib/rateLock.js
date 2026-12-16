// src/lib/rateLock.js
//
// A locked rate (Chris 2026-12-15). The loan officer locks one rate off the
// sheet in Rate & Points; that day's sheet is kept with the lock, so a newer
// sheet can never change a locked file. Anyone who can edit the Blueprint may
// then try any rate on the locked sheet: the rate and its points or credit
// move together. The lock itself (what the lender holds) only moves when the
// loan officer moves it.
//
// Stored on the scenario as `rateLock`. The dates are NOT stored here: they
// are Side Notes' own lockDate / lockDays, one set of dates for both places.
// Pure: no React, no DOM.

import { buildLadderView } from "./rateLadder.js";
import { parseYmd, addDays, daysBetween } from "./sideNotes.js";

const SAME = 0.0005;
const MIN_OPTIONS = 5;
export const sameRate = (a, b) => Math.abs(Number(a) - Number(b)) < SAME;

const cleanRungs = (list) => (Array.isArray(list) ? list : [])
  .filter((r) => r && Number(r.rate) > 0 && Number.isFinite(Number(r.pts)))
  .map((r) => ({ rate: Number(r.rate), pts: Number(r.pts) }));

/** Whatever was saved (or nothing) → a safe lock, or null when not locked. */
export function normalizeRateLock(v) {
  if (!v || typeof v !== "object" || !(Number(v.rate) > 0)) return null;
  const rate = Number(v.rate), pts = Number(v.pts) || 0;
  const sheet = cleanRungs(v.sheet);
  if (!sheet.some((r) => sameRate(r.rate, rate))) sheet.push({ rate, pts });
  return { rate, pts, sheet, loanType: String(v.loanType || ""), term: Number(v.term) || 30, loan: Number(v.loan) || 0 };
}

/** Lock `rate`. With the rate on the sheet, the whole sheet is kept and the
 *  points are the sheet's; a rate typed without a sheet is kept on its own. */
export function makeRateLock({ rate, pts = 0, rungs, loanType, term, loan }) {
  const sheet = cleanRungs(rungs);
  const row = sheet.find((r) => sameRate(r.rate, rate));
  return normalizeRateLock({ rate, pts: row ? row.pts : pts, sheet: row ? sheet : [], loanType, term, loan });
}

/** What a rate off the sheet sets on the scenario: the rate with its points,
 *  or with its credit, never both. */
export function rungFields(row, loan) {
  const pts = Number(row.pts) || 0;
  return {
    rate: row.rate,
    discountPts: pts > 0 ? +pts.toFixed(3) : 0,
    lenderCredit: pts < 0 ? Math.round((loan * Math.abs(pts)) / 100) : 0,
  };
}

/** The points a Blueprint is carrying now, net of any lender credit. */
export const ptsNow = ({ pointsCost, lenderCredit, loan }) =>
  (loan > 0 ? (((Number(pointsCost) || 0) - (Number(lenderCredit) || 0)) / loan) * 100 : 0);

/**
 * Where the lock stands.
 *   state: "held" | "short" (ends before closing) | "expired" | "nodate"
 *   fits:  the loan type and term on screen are the ones that were locked
 */
export function lockStatus({ lock, notes, closing, loanType, term, today = new Date() }) {
  if (!lock) return null;
  const from = parseYmd(notes?.lockDate);
  const expires = from ? addDays(from, Number(notes.lockDays) || 0) : null;
  const daysLeft = expires ? daysBetween(today, expires) : null;
  const short = expires && closing ? Math.max(0, daysBetween(expires, closing)) : 0;
  return {
    from, expires, closing: closing || null, today, daysLeft, short,
    state: !expires ? "nodate" : daysLeft < 0 ? "expired" : short > 0 ? "short" : "held",
    fits: (!lock.loanType || lock.loanType === loanType) && lock.term === (Number(term) || 30),
  };
}

/** The ladder a locked file shows its client: the sheet it was locked on. */
export function lockedLadder(rateLadder, lock, lockDate) {
  if (!lock) return rateLadder;
  return { ...(rateLadder || {}), rungs: lock.sheet, estimated: false, asOf: lockDate || rateLadder?.asOf || "" };
}

/**
 * The rates to choose from on the locked sheet: the starred ones (the same
 * shortlist Rate & Points shows), the locked rate and the one in use, then
 * the nearest rates to the locked one until there are five to try. A rate the
 * loan officer took the star off stays out, and so does one that costs more
 * than a lower rate. Highest rate first. `points` is dollars at closing, negative for a credit.
 */
export function lockOptions({ lock, rateLadder, calc, term, isRefi, rate }) {
  if (!lock) return [];
  const loan = calc?.feeLoanBasis || calc?.loan || 0;
  const view = buildLadderView({ calc: { ...calc, loan }, term, isRefi, rateLadder: lockedLadder(rateLadder, lock) });
  const starred = new Set(view.short?.starred || []);
  const on = (r) => starred.has(r.rate.toFixed(3)) || sameRate(r.rate, lock.rate) || sameRate(r.rate, rate);
  const all = view.ladder.rows, rows = all.filter(on);
  const spare = all.filter((r) => !on(r) && !r.dominated && rateLadder?.stars?.[r.rate.toFixed(3)] !== false)
    .sort((a, b) => Math.abs(a.rate - lock.rate) - Math.abs(b.rate - lock.rate) || b.rate - a.rate);
  rows.push(...spare.slice(0, Math.max(0, MIN_OPTIONS - rows.length)));
  const held = rows.find((r) => sameRate(r.rate, lock.rate));
  return rows.map((r) => {
    const points = (loan * r.pts) / 100;
    return {
      rate: r.rate, pts: r.pts, pi: r.pi, points,
      locked: sameRate(r.rate, lock.rate), inUse: sameRate(r.rate, rate),
      morePay: held ? r.pi - held.pi : 0, moreClose: held ? points - (loan * held.pts) / 100 : 0,
    };
  }).sort((a, b) => b.rate - a.rate);
}

/** A credit is stored in dollars, so it goes stale when the loan changes
 *  under it. Returns the new credit, or null when it was not this sheet's. */
export function creditForLoan({ lock, rate, lenderCredit, oldLoan, loan }) {
  const row = lock?.sheet.find((r) => sameRate(r.rate, rate));
  if (!row || !(row.pts < 0) || !(loan > 0) || !(oldLoan > 0) || oldLoan === loan) return null;
  return Math.abs(rungFields(row, oldLoan).lenderCredit - lenderCredit) <= 1 ? rungFields(row, loan).lenderCredit : null;
}
