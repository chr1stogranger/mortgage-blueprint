// Income from a business the borrower owns, off the tax return, one pay row at
// a time (Chris 2027-01-01: "when you have 1120-S income it should give you the
// 1120-S calculator, just like the Schedule E one does", and the same for
// Schedule C, 1065 and 1120).
//
// The 1065 and 1120-S math is his sheet's, pinned in the test:
//   business income  = W-2 + K-1 income + the return's adjustments × ownership
//   distributions    = W-2 + K-1 distributions, nothing else
// Rules from the Fannie Mae Selling Guide, read 2027-01-01: B3-3.5-01 (25%
// owners, one or two years), B3-3.6-03 (Schedule C), B3-3.6-07 (K-1 income
// against distributions, and when liquidity has to be shown), B3-3.7-01 / -02 /
// -03 (1065, 1120-S, 1120; an 1120's earnings count only at 100% ownership).
// Line numbers are off the IRS's own 2025 forms.
//
// Checked line by line on 2027-01-01 against those topics and a published
// summary of Form 1084 (June 2019). An 1120's earnings also need the business
// shown to be liquid, every time: there are no distributions to point to.
//
// On the income row: biz = { year, basis, five, years: [latest, prior], liq: [..] }.
// `five` is his sheet's "More than 5 Years": true, false, or not answered.
// A blank line is null and a typed 0 is 0. Which years count is the row's own
// `selection` ("1Y+" / "2Y+"), the same field every averaged row uses.
import { latestTaxYear } from "./schedE.js";

const num = (v) => Number(v) || 0;
const typed = (v) => v !== null && v !== undefined && v !== "";

/** Depreciation inside the IRS business mileage rate, $ a mile (Notice 2026-10). */
export const MILE_DEPRECIATION = { 2022: 0.26, 2023: 0.28, 2024: 0.30, 2025: 0.33, 2026: 0.35 };

// [key, name, where it is on the return, flags]. `neg`: the line can be a loss.
const k1Form = (k1, own, add, less) => ({ kind: "k1", base: [["w2", "W-2 from the business", "W-2, box 5"], ...k1], own, add, less });
export const BIZ_FORMS = {
  "Sch-C": {
    name: "Schedule C", kind: "sole",
    base: [["net", "Net profit or loss", "Line 31", "neg"]],
    add: [
      ["depl", "Depletion", "Line 12"], ["dep", "Depreciation", "Line 13"], ["home", "Business use of home", "Line 30"],
      ["miles", "Business miles", "Line 44a", "miles"], ["amort", "Amortization or casualty loss", "Part V, in line 48"],
    ],
    less: [["meals", "Meals not deducted", "Usually the same as line 24b"], ["other", "Other income, if it won't recur", "Line 6. A one-time loss takes a minus", "neg"]],
  },
  1065: {
    name: "Form 1065",
    ...k1Form([
      ["ord", "Ordinary business income", "K-1, box 1", "neg"], ["rent", "Net rental real estate", "K-1, box 2", "neg"],
      ["rent2", "Other net rental", "K-1, box 3", "neg"], ["gp", "Guaranteed payments", "K-1, box 4c. Two-year history"],
      ["dist", "Distributions", "K-1, box 19, code A", "dist"],
    ], "K-1, item J, capital", [
      ["dep", "Depreciation", "1065, line 16c"], ["depl", "Depletion", "1065, line 17"],
      ["amort", "Amortization or casualty loss", "1065, in line 21"], ["dep8825", "Rental depreciation", "Form 8825, line 14"],
    ], [
      ["otherBiz", "Income from other partnerships", "1065, line 4", "neg"], ["farm", "Net farm profit", "1065, line 5", "neg"],
      ["gain", "Net gain", "1065, line 6", "neg"], ["other", "Other income, if it won't recur", "1065, line 7. A one-time loss takes a minus", "neg"],
      ["notes", "Notes due within a year", "Sch. L, line 16d. Skip credit lines and any that roll over"], ["te", "Travel and meals", "Sch. M-1, line 4b"],
    ]),
  },
  "1120-S": {
    name: "Form 1120-S",
    ...k1Form([
      ["ord", "Ordinary business income", "K-1, box 1", "neg"], ["rent", "Net rental real estate", "K-1, box 2", "neg"],
      ["rent2", "Other net rental", "K-1, box 3", "neg"], ["dist", "Distributions", "K-1, box 16, code D", "dist"],
    ], "K-1, item G", [
      ["dep", "Depreciation", "1120-S, line 14"], ["depl", "Depletion", "1120-S, line 15"],
      ["amort", "Amortization or casualty loss", "1120-S, in line 20"], ["dep8825", "Rental depreciation", "Form 8825, line 14"],
    ], [
      ["gain", "Net gain", "1120-S, line 4", "neg"], ["other", "Other income, if it won't recur", "1120-S, line 5. A one-time loss takes a minus", "neg"],
      ["notes", "Notes due within a year", "Sch. L, line 17d. Skip credit lines and any that roll over"], ["te", "Travel and meals", "Sch. M-1, line 3b"],
    ]),
  },
  1120: {
    name: "Form 1120", kind: "corp",
    base: [["w2", "W-2 from the business", "W-2, box 5"], ["ord", "Taxable income", "1120, line 30", "neg"]],
    own: "1120, Schedule G",
    add: [
      ["dep", "Depreciation", "1120, line 20"], ["depl", "Depletion", "1120, line 21"],
      ["amort", "Amortization or casualty loss", "1120, in line 26"], ["nol", "Net operating loss and special deductions", "1120, line 29c"],
    ],
    less: [
      ["tax", "Total tax", "1120, line 31"], ["gain", "Capital and net gains", "1120, lines 8 and 9", "neg"],
      ["other", "Other income, if it won't recur", "1120, line 10. A one-time loss takes a minus", "neg"],
      ["notes", "Notes due within a year", "Sch. L, line 17d. Skip any that roll over"], ["te", "Travel and meals", "Sch. M-1, line 5c"],
      ["div", "Dividends paid out", "Sch. M-2, line 5a"],
    ],
  },
};

/** The liquidity test off Schedule L: no inventory, so it is the quick ratio. */
export const LIQ_LINES = (payType) => {
  const [ap, notes, other] = payType === "1065" ? [15, 16, 17] : [16, 17, 18];
  return {
    assets: [["cash", "Cash", "Line 1d"], ["ar", "Accounts receivable", "Line 2b"], ["otherCa", "Other current assets", "Line 6d"]],
    debts: [["ap", "Accounts payable", `Line ${ap}d`], ["notes", "Notes due within a year", `Line ${notes}d`], ["otherCl", "Other current liabilities", `Line ${other}d`]],
  };
};

export const isBizPay = (payType) => Object.prototype.hasOwnProperty.call(BIZ_FORMS, payType);

/** One tax year. `ready` is false until it can be trusted; `problem` says why. */
export function bizYear(payType, y, taxYear) {
  const f = BIZ_FORMS[payType];
  const v = (k) => num(y?.[k]);
  const all = [...f.base, ...f.add, ...f.less];
  const entered = all.some(([k]) => typed(y?.[k]));
  const mileRate = MILE_DEPRECIATION[taxYear] ?? null;
  const add = f.add.reduce((s, [k, , , flag]) => s + (flag === "miles" ? v(k) * (mileRate || 0) : v(k)), 0);
  const less = f.less.reduce((s, [k]) => s + v(k), 0);
  const adjust = add - less;
  const own = typed(y?.own) ? v("own") : null;
  const w2 = v("w2"), gp = v("gp"), dist = v("dist");
  const baseTyped = f.base.some(([k]) => typed(y?.[k]));
  // A W-2 alone needs no ownership; anything scaled by it does.
  const needsOwn = f.own && own === null && (Math.abs(adjust) > 0.004 || (f.kind === "corp" && typed(y?.ord)));
  const problem = !entered ? null : !baseTyped ? "base" : needsOwn ? "own" : null;
  const share = f.own ? (own ?? 0) / 100 : 1;

  let k1 = 0, business, excluded = false;
  if (f.kind === "sole") business = v("net") + adjust;
  else if (f.kind === "corp") {
    const earned = (v("ord") + adjust) * share;
    // B3-3.7-03: a corporation's earnings count only at 100%. A loss still does.
    excluded = earned > 0 && own !== null && own < 100;
    business = excluded ? 0 : earned;
  } else {
    k1 = v("ord") + v("rent") + v("rent2");
    business = k1 + gp + adjust * share;
  }
  return {
    entered, ready: entered && !problem, problem, own, excluded, mileRate, add, less, adjust,
    adjustShare: adjust * share, w2, gp, k1, dist,
    ordinary: w2 + business, distributed: w2 + gp + dist,
  };
}

/** Quick ratio for one year: null until something owed or owned is typed. */
export function bizLiquidity(l, notes) {
  const assets = num(l?.cash) + num(l?.ar) + num(l?.otherCa);
  const owed = num(l?.ap) + num(typed(l?.notes) ? l.notes : notes) + num(l?.otherCl);
  const entered = ["cash", "ar", "otherCa", "ap", "notes", "otherCl"].some((k) => typed(l?.[k]));
  return { entered, assets, owed, ratio: entered && owed > 0 ? assets / owed : null, ok: entered && assets > 0 && assets >= owed };
}

/** Anything typed into the row's calculator? Until then an older yearly total still counts. */
export const bizEntered = (inc) => isBizPay(inc?.payType)
  && [0, 1].some((i) => bizYear(inc.payType, inc.biz?.years?.[i], 0).entered);

/**
 * The row's figure. Null for a pay type with no calculator. `on` means the
 * calculator is what counts (something is typed into it).
 */
export function bizOf(inc, now = new Date()) {
  const payType = inc?.payType;
  if (!isBizPay(payType)) return null;
  const f = BIZ_FORMS[payType], s = inc.biz || {};
  const year = num(s.year) || latestTaxYear(now);
  const years = [0, 1].map((i) => bizYear(payType, s.years?.[i], year - i));
  const basis = f.kind === "k1" && s.basis === "dist" ? "dist" : "ordinary";
  const [a, b] = years;
  const figuresFor = (key) => {
    const two = a.ready && b.ready;
    const declining = two && a[key] < b[key] - 0.005;
    return { oneYr: a.ready ? a[key] / 12 : null, twoYr: two ? (a[key] + b[key]) / 24 : null, declining };
  };
  const wantTwo = !["1Y+", "1Y_YTD"].includes(inc.selection);
  const monthlyOf = (x) => (x.oneYr === null ? 0 : wantTwo && x.twoYr !== null && !x.declining ? x.twoYr : x.oneYr);
  const byBasis = { ordinary: figuresFor("ordinary"), dist: figuresFor("distributed") };
  const fig = byBasis[basis];
  const method = wantTwo && fig.twoYr !== null && !fig.declining ? "2Y+" : "1Y+";
  // K-1 income past what was paid out needs the business shown to be liquid.
  // An 1120's counted earnings always do (B3-3.7-03).
  const shortYears = f.kind === "corp" ? years.map((y, i) => (y.ready && y.ordinary - y.w2 > 0.5 ? year - i : null)).filter(Boolean)
    : f.kind !== "k1" ? [] : years.map((y, i) => (y.ready && y.k1 + y.adjustShare > y.dist + 0.5 && y.k1 + y.adjustShare > 0 ? year - i : null)).filter(Boolean);
  return {
    form: f, year, years, basis, ...fig, method,
    // One return is enough only at five years in business (B3-3.5-01).
    five: typeof s.five === "boolean" ? s.five : null, oneReturn: a.ready && method === "1Y+" && !fig.declining,
    on: a.entered || b.entered, ready: a.ready,
    annual: { p1: a.ready ? a[basis === "dist" ? "distributed" : "ordinary"] : 0, p2: b.ready ? b[basis === "dist" ? "distributed" : "ordinary"] : 0 },
    monthly: monthlyOf(fig),
    monthlyBy: { ordinary: a.ready ? monthlyOf(byBasis.ordinary) : null, dist: a.ready ? monthlyOf(byBasis.dist) : null },
    needsLiquidity: basis === "ordinary" && shortYears.length > 0, shortYears,
    liquidity: years.map((y, i) => bizLiquidity(s.liq?.[i], s.years?.[i]?.notes)),
  };
}
