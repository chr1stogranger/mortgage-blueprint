// src/lib/rateLock.js
//
// A locked rate SHEET (Chris 2026-12-15: "You're not locking into just one
// rate. You're locking that rate sheet."). The loan officer locks the day's
// sheet in Rate & Points and the whole of it is kept: every rate with the
// borrower's points, never the comp. Any rate on it can then be used at its
// locked price, by anyone who can edit, and its points or credit move with it.
// Which rate is in use is the scenario's own `rate`, not part of the lock. A
// newer sheet never changes a locked one until the loan officer locks again.
//
// Stored on the scenario as `rateLock`. The dates are NOT stored here: they
// are Side Notes' own lockDate / lockDays, one set of dates for both places.
// Pure: no React, no DOM.

import { buildLadderView } from "./rateLadder.js";
import { parseYmd, addDays, daysBetween } from "./sideNotes.js";

const SAME = 0.0005;
export const sameRate = (a, b) => Math.abs(Number(a) - Number(b)) < SAME;

const cleanRungs = (list) => (Array.isArray(list) ? list : [])
  .filter((r) => r && Number(r.rate) > 0 && Number.isFinite(Number(r.pts)))
  .map((r) => ({ rate: Number(r.rate), pts: Number(r.pts) }));

/** Whatever was saved (or nothing) → a safe lock, or null when not locked. */
export function normalizeRateLock(v) {
  if (!v || typeof v !== "object") return null;
  const sheet = cleanRungs(v.sheet);
  if (!sheet.length) return null;
  return {
    sheet, loanType: String(v.loanType || ""), term: Number(v.term) || 30,
    // What the sheet was priced for (lib/downPricing.js): it is only shown
    // at a down payment it fits.
    // `prog` (the kind of loan) rides along, so after a reload a locked
    // primary SFR sheet still stays off a scenario flipped to condo or investment.
    ...(v.priced && Number(v.priced.ltv) > 0 && Number(v.priced.loan) > 0 ? { priced: { loan: Number(v.priced.loan), ltv: Number(v.priced.ltv), down: Number(v.priced.down) || 0, cls: String(v.priced.cls || ""), ...(v.priced.prog ? { prog: String(v.priced.prog).slice(0, 120) } : {}) } } : {}),
    ...(v.shortOk ? { shortOk: String(v.shortOk).slice(0, 40) } : {}),
  };
}

/** The "runs out before closing" alert, for one pair of dates. The loan officer
 *  clears it for everyone on the file (`shortOk`, Chris 2026-12-17); a new lock
 *  date or closing date is a new alert. */
export const shortKey = (s) => (s?.expires && s?.closing ? [s.expires, s.closing].map((d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`).join("_") : "");

/** Lock the sheet on screen. Null when there is no real sheet: an estimated
 *  ladder is not a price anyone can hold. */
export const makeRateLock = ({ rateLadder, loanType, term }) =>
  (rateLadder?.estimated ? null : normalizeRateLock({ sheet: rateLadder?.rungs, loanType, term, priced: rateLadder?.priced }));

/** True when the matrix no longer shows the sheet that was locked. */
export const sheetMoved = (lock, rungs) => {
  const key = (list) => cleanRungs(list).map((r) => `${r.rate}:${r.pts}`).sort().join("|");
  return !!lock && key(lock.sheet) !== key(rungs);
};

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
  return { ...(rateLadder || {}), rungs: lock.sheet, estimated: false, asOf: lockDate || rateLadder?.asOf || "", priced: lock.priced || rateLadder?.priced || null };
}

/**
 * The rates to choose from on the locked sheet: the starred ones only (the
 * same shortlist Rate & Points shows, Chris 2026-12-15), plus the one in use
 * when it isn't starred. Highest first. `points` is dollars at closing,
 * negative for a credit; `morePay` is against the rate in use (null when it
 * is off the sheet).
 */
export function lockOptions({ lock, rateLadder, calc, term, isRefi, rate }) {
  if (!lock) return [];
  const loan = calc?.feeLoanBasis || calc?.loan || 0;
  const view = buildLadderView({ calc: { ...calc, loan }, term, isRefi, rateLadder: lockedLadder(rateLadder, lock) });
  const starred = new Set(view.short?.starred || []);
  const all = view.ladder.rows, using = all.find((r) => sameRate(r.rate, rate));
  const rows = all.filter((r) => starred.has(r.rate.toFixed(3)) || r === using);
  return rows.map((r) => ({
    rate: r.rate, pts: r.pts, pi: r.pi, points: (loan * r.pts) / 100,
    inUse: r === using, morePay: using ? r.pi - using.pi : null,
  })).sort((a, b) => b.rate - a.rate);
}

/** A credit is stored in dollars, so it goes stale when the loan changes
 *  under it. Returns the new credit, or null when it was not this sheet's. */
export function creditForLoan({ lock, rate, lenderCredit, oldLoan, loan }) {
  const row = lock?.sheet.find((r) => sameRate(r.rate, rate));
  if (!row || !(row.pts < 0) || !(loan > 0) || !(oldLoan > 0) || oldLoan === loan) return null;
  return Math.abs(rungFields(row, oldLoan).lenderCredit - lenderCredit) <= 1 ? rungFields(row, loan).lenderCredit : null;
}

/** One line for the shortlist's footnote and the PDF, "" when nothing is held. */
export function lockText(lock, notes, loanType, term, today = new Date()) {
  const s = lockStatus({ lock, notes, loanType, term, today });
  if (!s || !s.fits || s.state === "expired" || s.state === "nodate") return "";
  const day = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `Rate sheet locked ${day(s.from)}, good through ${day(s.expires)}`;
}
