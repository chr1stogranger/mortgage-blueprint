// src/lib/downPayment.js
//
// Down Payment Optimizer (Chris 2026-12-06): "how much should I put down,
// against keeping the money working in the market?" One pure engine; the
// section (components/DownPaymentOptimizer.jsx) only draws what it returns.
//
// The comparison is between two down payments on the SAME home:
//   - Both paths start with the same cash (the larger down payment). The path
//     that puts less down invests the rest on day one.
//   - Both paths spend the same every month (the dearer payment of the two).
//     The path with the lower payment invests the difference. Without this
//     the comparison is rigged toward putting less down.
//   - The score is home equity plus investments. The home is the same on both
//     paths, so appreciation only moves the answer through the month PMI
//     comes off.
//
// Nothing here knows a rate card or a tax table. The caller hands in:
//   pmiRateFor(ltv)                 annual PMI rate as a fraction (0 at ≤ 80%)
//   taxFor({ loan, interest, year }) the year's tax savings in dollars (the
//                                   Tax Savings engine, with its SALT cap,
//                                   standard deduction and $750K limit)
//   gainTaxFor(gain)                tax on investment gains at the end
//
// PMI comes off on the lender's own rules (lib/miRemoval.js says the same in
// words): on its own at 78% of the original value; on a new value, 75% after
// two years and 80% after five.

export const DOWN_OPTIONS = Object.freeze([5, 10, 15, 20, 25]);
export const DOWN_RETURN_PICKS = Object.freeze([4, 6, 8, 10]);
export const DOWN_APPRECIATION_PICKS = Object.freeze([0, 2, 3, 4, 5]);

export const DOWN_OPT_DEFAULTS = Object.freeze({
  on: false,      // the section is on this Blueprint
  ret: null,      // market return, % a year. Blank until someone picks one.
  years: 10,      // timeframe
  alt: null,      // the down payment compared with the Blueprint's own
  rates: {},      // a typed rate for a down payment, keyed by its percent
});

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const round2 = (v) => Math.round(num(v) * 100) / 100;

/** The stored shape, whatever came in. */
export function normalizeDownOpt(v) {
  const s = v && typeof v === "object" ? v : {};
  const ret = s.ret === null || s.ret === undefined || s.ret === "" ? null : Math.max(0, Math.min(30, num(s.ret)));
  const years = Math.max(1, Math.min(30, Math.round(num(s.years)) || DOWN_OPT_DEFAULTS.years));
  const alt = s.alt === null || s.alt === undefined || s.alt === "" ? null : Math.max(0, Math.min(95, round2(s.alt)));
  const rates = {};
  if (s.rates && typeof s.rates === "object") {
    for (const [k, r] of Object.entries(s.rates)) {
      const key = round2(k), val = num(r);
      if (val > 0 && val < 25) rates[key] = Math.round(val * 1000) / 1000;
    }
  }
  return { on: !!s.on, ret, years, alt, rates };
}

/** Where the comparison makes sense: a purchase on a plain conventional loan. */
export const downOptApplies = (loanType) => loanType === "Conventional" || loanType === "Jumbo";

/** The down payments on the sheet: the standard five plus the Blueprint's own. */
export function downOptions(basePct, min = 0) {
  const base = round2(basePct);
  const set = new Set(DOWN_OPTIONS.filter((d) => d >= min));
  if (base > 0 && base < 100) set.add(base);
  return [...set].sort((a, b) => a - b);
}

/** The option compared with the Blueprint's own when none is picked: the next
 *  step down the ladder, else the next step up. */
export function defaultAlt(basePct, options) {
  const base = round2(basePct);
  const below = options.filter((d) => d < base);
  if (below.length) return below[below.length - 1];
  const above = options.filter((d) => d > base);
  return above.length ? above[0] : null;
}

/**
 * One down payment, month by month.
 *
 * Returns { downPct, down, loan, ltv, rate, pi, pmi, pmiOffMonth, cost[],
 * bals[], interestYr[], taxYr[], pmiYr[] }. `cost[m]` is what the loan costs
 * that month after the year's tax savings; `pmi` is the starting monthly PMI
 * and `pmiOffMonth` the payment it is gone by (0 = never had it).
 */
export function downPath({ price, downPct, rate, termYears = 30, pmiRateFor = null, appreciation = 0, taxFor = null }) {
  const P = Math.max(0, num(price));
  const d = Math.max(0, Math.min(100, num(downPct)));
  const loan = P * (1 - d / 100);
  const down = P - loan;
  const ltv = P > 0 ? loan / P : 0;
  const n = Math.max(1, Math.round(num(termYears) * 12));
  const mr = num(rate) / 1200;
  const pi = loan <= 0 ? 0 : mr > 0 ? (loan * mr) / (1 - Math.pow(1 + mr, -n)) : loan / n;
  const pmiRate = ltv > 0.80 && pmiRateFor ? Math.max(0, num(pmiRateFor(ltv))) : 0;
  const pmi = (loan * pmiRate) / 12;
  const g = num(appreciation) / 100;

  const bals = new Array(n), ints = new Array(n), pmis = new Array(n);
  let bal = loan, pmiOn = pmi > 0, pmiOffMonth = 0;
  for (let m = 1; m <= n; m++) {
    if (pmiOn) {
      const value = P * Math.pow(1 + g, (m - 1) / 12);
      const off = bal <= P * 0.78 + 0.005
        || (g > 0 && m > 24 && m <= 60 && bal <= value * 0.75)
        || (g > 0 && m > 60 && bal <= value * 0.80);
      if (off) { pmiOn = false; pmiOffMonth = m; }
    }
    const int = bal * mr;
    ints[m - 1] = int;
    pmis[m - 1] = pmiOn ? pmi : 0;
    bal = Math.max(0, bal - (pi - int));
    bals[m - 1] = bal;
  }

  const years = Math.ceil(n / 12);
  const interestYr = [], taxYr = [], pmiYr = [];
  for (let y = 0; y < years; y++) {
    let i = 0, p = 0;
    for (let m = y * 12; m < Math.min(n, y * 12 + 12); m++) { i += ints[m]; p += pmis[m]; }
    interestYr.push(i); pmiYr.push(p);
    const startBal = y === 0 ? loan : bals[y * 12 - 1];
    taxYr.push(taxFor && i > 0 ? num(taxFor({ loan: startBal, interest: i, year: y + 1 })) : 0);
  }
  const cost = new Array(n);
  for (let m = 0; m < n; m++) cost[m] = pi + pmis[m] - taxYr[Math.floor(m / 12)] / 12;

  return { downPct: d, down, loan, ltv, rate: num(rate), pi, pmi, pmiRate, pmiOffMonth, cost, bals, interestYr, taxYr, pmiYr, months: n, price: P, appreciation: num(appreciation) };
}

/** The home's value after `year` years on a path. */
export const downValueAt = (path, year) => path.price * Math.pow(1 + path.appreciation / 100, year);

/**
 * Two paths side by side at a market return, year by year. `lo` is the smaller
 * down payment. Each row: { year, value, lo: {...}, hi: {...}, gap }, where a
 * side is { bal, equity, invest (after tax), net } and gap = lo.net - hi.net
 * (positive: keeping the money invested is ahead).
 */
export function downCompare(lo, hi, { ret = 0, gainTaxFor = null, until = null } = {}) {
  const full = Math.min(lo.months, hi.months);
  const n = until ? Math.min(full, Math.round(until) * 12) : full;
  const top = Math.max(lo.down, hi.down);
  const g = num(ret) / 1200;
  const tax = (gain) => (gainTaxFor && gain > 0 ? Math.max(0, Math.min(gain, num(gainTaxFor(gain)))) : 0);
  let sa = top - lo.down, sb = top - hi.down, ca = sa, cb = sb;
  const rows = [];
  for (let m = 0; m < n; m++) {
    const budget = Math.max(lo.cost[m], hi.cost[m]);
    sa = sa * (1 + g) + (budget - lo.cost[m]); ca += budget - lo.cost[m];
    sb = sb * (1 + g) + (budget - hi.cost[m]); cb += budget - hi.cost[m];
    if ((m + 1) % 12 === 0) {
      const year = (m + 1) / 12;
      const value = downValueAt(lo, year);
      const side = (s, c, bal) => {
        const invest = s - tax(s - c);
        return { bal, equity: value - bal, invest, net: value - bal + invest };
      };
      const a = side(sa, ca, lo.bals[m]), b = side(sb, cb, hi.bals[m]);
      rows.push({ year, value, lo: a, hi: b, gap: a.net - b.net });
    }
  }
  return rows;
}

/**
 * The market return at which the two paths tie after `years`. Returns
 * { ret, kind }: "value" with the percent, "any" when keeping the money
 * invested wins at any return from 0% up, "none" when it loses even at 30%.
 */
export function downBreakeven(lo, hi, years, { gainTaxFor = null } = {}) {
  const N = Math.max(1, Math.min(Math.floor(Math.min(lo.months, hi.months) / 12), Math.round(num(years)) || 1));
  const gapAt = (r) => downCompare(lo, hi, { ret: r, gainTaxFor, until: N })[N - 1].gap;
  let a = 0, b = 30;
  if (gapAt(a) >= 0) return { ret: 0, kind: "any" };
  if (gapAt(b) < 0) return { ret: 30, kind: "none" };
  for (let k = 0; k < 40; k++) {
    const mid = (a + b) / 2;
    if (gapAt(mid) > 0) b = mid; else a = mid;
  }
  return { ret: (a + b) / 2, kind: "value" };
}

/** The year the smaller down payment pulls ahead for good at this return, as
 *  a fraction of a year; null when it never does (or is ahead from the start). */
export function downCrossover(rows) {
  for (let i = rows.length - 1; i >= 1; i--) {
    if (rows[i].gap > 0 && rows[i - 1].gap <= 0) {
      const a = rows[i - 1].gap, b = rows[i].gap;
      return rows[i - 1].year + (-a) / (b - a);
    }
  }
  return null;
}

/**
 * What the extra down payment earns, a year, as a percent of the extra cash:
 * the interest and PMI it saves in year one, less the tax savings it gives up.
 * `withPmi` is while PMI is on, `afterPmi` once it is off (the same figure
 * when there is no PMI to save).
 */
export function extraDownEarns(lo, hi) {
  const extra = hi.down - lo.down;
  if (!(extra > 0)) return null;
  const interest = lo.interestYr[0] - hi.interestYr[0];
  const taxLost = lo.taxYr[0] - hi.taxYr[0];
  const pmi = (lo.pmi - hi.pmi) * 12;
  const after = ((interest - taxLost) / extra) * 100;
  return { extra, withPmi: after + (pmi / extra) * 100, afterPmi: after, pmiSaved: pmi, interestSaved: interest, taxLost, hasPmi: pmi > 0.5 };
}

/**
 * How much of the extra interest on the smaller down payment can be written
 * off under the federal loan limit (750,000): 1 = all of it, 0 = none.
 */
export function deductibleShare(lo, hi, limit = 750000) {
  const extra = lo.loan - hi.loan;
  if (!(extra > 0)) return 1;
  return Math.max(0, Math.min(lo.loan, limit) - Math.min(hi.loan, limit)) / extra;
}

/** "9.4%" for the band and the ladder. */
export function breakevenText(be) {
  if (!be) return "--";
  if (be.kind === "any") return "Any return";
  if (be.kind === "none") return "Over 30%";
  return `${be.ret.toFixed(1)}%`;
}

/**
 * Everything the section draws, from the Blueprint's own figures.
 *
 *   price, basePct (the Blueprint's down payment), rate, termYears
 *   downOpt        the stored assumptions (normalizeDownOpt)
 *   appreciation   % a year, the Blueprint's own (Equity uses the same one)
 *   pmiRateFor, taxFor, gainTaxFor   see the top of this file
 *   income         qualifying income a month; baseDti / maxDti as fractions
 *   confLimit, highBalLimit          the county's loan limits
 *   interestLimit  the federal mortgage-interest loan limit
 *
 * Returns null when there is no price. Otherwise { options[], base, alt, lo,
 * hi, years, ret, be, earns, share, rows, at, cross }: `lo` / `hi` are the
 * two options being compared (smaller down payment first), `rows` / `at` /
 * `cross` are null until a market return is picked.
 */
export function downOptView({
  price, basePct, rate, termYears = 30, downOpt, appreciation = 0,
  pmiRateFor = null, taxFor = null, gainTaxFor = null,
  income = 0, baseDti = null, maxDti = null, confLimit = 0, highBalLimit = 0, interestLimit = 750000, minDown = 0,
}) {
  const P = num(price), base = round2(basePct);
  if (!(P > 0) || !(base >= 0) || base >= 100) return null;
  const o = normalizeDownOpt(downOpt);
  const pcts = downOptions(base, minDown);
  if (!pcts.includes(base)) { pcts.push(base); pcts.sort((a, b) => a - b); }
  const maxYears = Math.max(1, Math.floor(num(termYears)) || 30);
  const years = Math.min(o.years, maxYears);
  const rateOf = (pct) => (pct !== base && o.rates[pct] > 0 ? o.rates[pct] : num(rate));
  const paths = new Map(pcts.map((pct) => [pct, downPath({ price: P, downPct: pct, rate: rateOf(pct), termYears, pmiRateFor, appreciation, taxFor: taxFor ? (a) => taxFor({ ...a, rate: rateOf(pct) }) : null })]));
  const basePath = paths.get(base);
  const alt = o.alt !== null && o.alt !== base && pcts.includes(o.alt) ? o.alt : defaultAlt(base, pcts);
  const category = (loan) => (highBalLimit > 0 && loan > highBalLimit ? "Jumbo" : confLimit > 0 && loan > confLimit ? "High balance" : "Conforming");
  const pair = (pct) => (pct < base ? [paths.get(pct), basePath] : [basePath, paths.get(pct)]);

  const options = pcts.map((pct) => {
    const p = paths.get(pct), isBase = pct === base;
    let be = null, gap = null;
    if (!isBase) {
      const [lo, hi] = pair(pct);
      be = downBreakeven(lo, hi, years, { gainTaxFor });
      if (o.ret !== null) {
        const g = downCompare(lo, hi, { ret: o.ret, gainTaxFor, until: years })[years - 1].gap;
        gap = pct < base ? g : -g;
      }
    }
    const dti = !isBase && income > 0 && baseDti !== null && baseDti !== undefined
      ? baseDti + ((p.pi + p.pmi) - (basePath.pi + basePath.pmi)) / income : null;
    const cat = category(p.loan);
    return {
      pct, isBase, isAlt: pct === alt, path: p, typedRate: !isBase && o.rates[pct] > 0,
      keep: basePath.down - p.down, be, gap,
      dti, dtiOver: dti !== null && maxDti > 0 && dti > maxDti + 1e-9,
      category: cat, categoryChanged: cat !== category(basePath.loan),
    };
  });

  if (alt === null) return { options, base, alt, years, maxYears, ret: o.ret, lo: null, hi: null };
  const [lo, hi] = pair(alt);
  const be = options.find((x) => x.pct === alt).be;
  const rows = o.ret !== null ? downCompare(lo, hi, { ret: o.ret, gainTaxFor }) : null;
  return {
    options, base, alt, years, maxYears, ret: o.ret, lo, hi, be,
    earns: extraDownEarns(lo, hi), share: deductibleShare(lo, hi, interestLimit),
    rows, at: rows ? rows[years - 1] : null, cross: rows ? downCrossover(rows) : null,
  };
}
