// src/lib/rateShortlist.js
//
// The best-value rates on a ladder, and the shortlist a client sees instead of
// the whole matrix (Chris 2026-12-15). Pure: no React, no DOM. Every figure
// is built from the same pieces compareRungs uses, so a shortlist gap and the
// matrix can never disagree (pinned in rateShortlist.test.js).
//
// Two separate questions, on purpose:
//   1. Which rates are worth offering?  autoStars: Chris's rule, read off the
//      matrix. A step that breaks even inside 36 months ("Makes sense" or
//      better) is worth taking; keep going while the next one is too, and star
//      the rate where it stops being worth it.
//   2. Which of those is cheapest?  It depends only on how long they keep the
//      loan: cash at closing + months × payment, after tax. `cheapestWindows`
//      is the lower envelope of those lines. A starred rate can have no window
//      at all (a middle ground): say so, never invent one.

import { calcPI } from "./finance.js";

export const WORTH_IT_MONTHS = 36; // top of the "Makes sense" band
export const AUTO_STAR_MAX_PTS = 2.25; // never star a rate that costs more than this by itself
export const HOLD_STOPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30];
export const PDF_YEARS = [2, 3, 5, 7, 10, 15];

export const starKey = (rate) => (+rate).toFixed(3);

/** Rates worth offering, as a Set of starKeys. `rows` = computeRateLadder rows. */
export function autoStars(rows = []) {
  // Nothing over 2.25 points is ever starred by itself (Chris 2026-12-22: a
  // long sheet starred 5.625% at 6.138 points and 5.125% at 8.798). Past the
  // cap a rate is the loan officer's own star or nothing, so the run of
  // worthwhile steps ends at the cap.
  const live = rows.filter((r) => !r.dominated && !(Number(r.pts) > AUTO_STAR_MAX_PTS + 1e-9));
  const worth = (r) => !!(r && r.step && r.step.breakeven !== null && r.step.breakeven <= WORTH_IT_MONTHS);
  const out = live.filter((r, i) => worth(r) && !worth(live[i + 1]));
  // Nothing clears the bar: the one step that comes closest.
  if (!out.length) {
    const paid = live.filter((r) => r.step && r.step.breakeven !== null);
    if (paid.length) out.push(paid.reduce((a, b) => (b.step.breakeven < a.step.breakeven ? b : a)));
    else if (live.length) out.push(live.find((r) => r.isBase) || live[0]);
  }
  return new Set(out.map((r) => starKey(r.rate)));
}

/** The automatic stars with the loan officer's own on top (`stars`: { "6.625": true | false }). */
export function starredRates(rows, stars) {
  const set = autoStars(rows);
  for (const [k, on] of Object.entries(stars || {})) { if (on) set.add(k); else set.delete(k); }
  return new Set(rows.filter((r) => !r.dominated && set.has(starKey(r.rate))).map((r) => starKey(r.rate)));
}

/** What a rate costs on its own, after tax: cash at closing (a credit is
 *  negative) and the payment less what the interest write-off is worth. */
export function rateCost(row, { loan, termYears = 30, taxRate = 0, deductPct = 1, pointsDeductible = true }) {
  const points = (loan * row.pts) / 100;
  const deduction = pointsDeductible ? (loan * deductPct * Math.max(0, row.pts) / 100) * taxRate : 0;
  const pi = calcPI(loan, row.rate, termYears);
  return { points, close: points - deduction, pi, monthly: pi - (loan * deductPct * row.rate / 100 * taxRate) / 12 };
}

/** The lower envelope: [{ i, from, to }] in months, over `costs` ({ close, monthly }). */
export function cheapestWindows(costs, maxMonths = 360) {
  if (!costs.length) return [];
  const better = (a, b) => costs[a].close < costs[b].close || (costs[a].close === costs[b].close && costs[a].monthly < costs[b].monthly);
  let cur = 0;
  for (let i = 1; i < costs.length; i++) if (better(i, cur)) cur = i;
  const out = [];
  let from = 0;
  for (;;) {
    let next = -1, at = Infinity;
    costs.forEach((c, i) => {
      const save = costs[cur].monthly - c.monthly;
      if (i === cur || save <= 1e-9) return;
      const m = (c.close - costs[cur].close) / save;
      if (m < at - 1e-9 || (Math.abs(m - at) <= 1e-9 && c.monthly < costs[next].monthly)) { at = m; next = i; }
    });
    if (next < 0 || at >= maxMonths) { out.push({ i: cur, from, to: maxMonths }); return out; }
    if (at > from) out.push({ i: cur, from, to: at });
    from = Math.max(from, at); cur = next;
  }
}

/** 55.2 → "4 yr 7 mo"; 24 → "2 yr"; 8 → "8 mo". */
export function spanLabel(months) {
  const m = Math.max(0, Math.round(months)), y = Math.floor(m / 12), r = m % 12;
  return [y ? `${y} yr` : "", r || !y ? `${r} mo` : ""].filter(Boolean).join(" ");
}

export const windowLabel = (w, maxMonths) => !w ? "Middle ground: between the others in cash and in payment"
  : w.from <= 0 && w.to >= maxMonths ? "Cheapest for any length"
  : w.from <= 0 ? `Cheapest under ${spanLabel(w.to)}`
  : w.to >= maxMonths ? `Cheapest past ${spanLabel(w.from)}`
  : `Cheapest from ${spanLabel(w.from)} to ${spanLabel(w.to)}`;

/** The shortlist, from a buildLadderView view. null with no rates. */
export function buildShortlist({ ladder, loan, termYears = 30, tax, holdYears, isRefi, stars }) {
  const rows = ladder?.rows || [];
  if (!rows.length || !(loan > 0)) return null;
  const opts = { loan, termYears, taxRate: tax.taxRate, deductPct: tax.deductPct, pointsDeductible: !isRefi };
  const maxMonths = termYears * 12, hold = Math.min(holdYears * 12, maxMonths);
  const starred = starredRates(rows, stars), auto = autoStars(rows);
  const picked = rows.filter((r) => starred.has(starKey(r.rate)) && !r.dominated);
  const costs = picked.map((r) => rateCost(r, opts));
  const windows = cheapestWindows(costs, maxMonths);
  const total = (c, m) => c.close + m * c.monthly;
  const extraAt = (m) => { const t = costs.map((c) => total(c, m)); const lo = Math.min(...t); return t.map((v) => v - lo); };
  const extra = extraAt(hold);
  const options = picked.map((r, i) => {
    const w = windows.find((x) => x.i === i) || null;
    return { rate: r.rate, pts: r.pts, isBase: !!r.isBase, ...costs[i], window: w ? { from: w.from, to: w.to } : null, label: !w && i === picked.length - 1 && i > 0 ? `Takes over ${termYears} years to come out ahead` : windowLabel(w, maxMonths), extra: extra[i], best: false };
  });
  if (options.length) options[extra.indexOf(Math.min(...extra))].best = true;
  // A rate left off the list that would cost less at this hold: the loan
  // officer is told, so "cheapest" on the list is never mistaken for more.
  let cheaperOff = null;
  if (options.length) {
    const lo = Math.min(...costs.map((c) => total(c, hold)));
    rows.filter((r) => !r.dominated && !starred.has(starKey(r.rate))).forEach((r) => {
      const by = lo - total(rateCost(r, opts), hold);
      if (by > 50 && (!cheaperOff || by > cheaperOff.by)) cheaperOff = { rate: r.rate, by };
    });
  }
  return {
    options, best: options.find((o) => o.best) || null, windows: windows.map((w) => ({ rate: picked[w.i]?.rate, from: w.from, to: w.to })).filter((w) => w.rate != null),
    starred: [...starred], auto: [...auto], custom: starred.size !== auto.size || [...starred].some((k) => !auto.has(k)),
    cheaperOff, holdYears, maxMonths,
    years: PDF_YEARS.filter((y) => y <= termYears).map((y) => ({ year: y, extra: extraAt(y * 12) })),
  };
}

// The hold slider's scale: the early years, where the answer changes, get the
// room. Position 0..1 for a number of years, linear between stops.
export function holdPos(years) {
  const n = HOLD_STOPS.length - 1;
  if (years <= HOLD_STOPS[0]) return 0;
  for (let i = 1; i <= n; i++) if (years <= HOLD_STOPS[i]) return (i - 1 + (years - HOLD_STOPS[i - 1]) / (HOLD_STOPS[i] - HOLD_STOPS[i - 1])) / n;
  return 1;
}
export const nearestStop = (years) => HOLD_STOPS.reduce((b, s, i) => (Math.abs(s - years) < Math.abs(HOLD_STOPS[b] - years) ? i : b), 0);
