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
//   - The market return compounds: each year's growth earns the next year's.
//
// Nothing here knows a rate card or a tax table. The caller hands in:
//   pmiRateFor(ltv)                 annual PMI rate as a fraction (0 at ≤ 80%)
//   taxFor({ loan, interest, year }) the year's tax savings in dollars (the
//                                   Tax Savings engine, with its SALT cap,
//                                   standard deduction and $750K limit)
//   gainTaxFor(gain)                tax on investment gains at the end
//
// Selling investments for the down payment (Chris 2026-12-09): when the cash
// comes from stock, the sale itself is taxed. `stockSale` works out how much
// has to be sold to net a down payment after that tax. The caller hands in
//   saleTaxFor(gain, longTerm)      { fed, niit, state, total } on a gain
//                                   realized today (short-term gains are
//                                   ordinary income)
// In the comparison both paths start with the same holdings: the larger down
// payment sells more of them, the smaller one keeps the difference invested
// with its old cost basis, so the tax on that gain is put off to the end of
// the timeframe, never skipped.
//
// PMI comes off on the lender's own rules (lib/miRemoval.js says the same in
// words): on its own at 78% of the original value; on a new value, 75% after
// two years and 80% after five.

export const DOWN_OPTIONS = Object.freeze([5, 10, 15, 20, 25]);
export const DOWN_OPTIONS_MORE = Object.freeze([30, 40, 50]); // behind "Load more"
export const DOWN_RETURN_PICKS = Object.freeze([4, 6, 8, 10]);
export const DOWN_APPRECIATION_PICKS = Object.freeze([0, 2, 3, 4, 5]);

export const DOWN_OPT_DEFAULTS = Object.freeze({
  on: false,      // the section is on this Blueprint
  ret: null,      // market return, % a year. Blank until someone picks one.
  years: 10,      // timeframe
  alt: null,      // the down payment compared with the Blueprint's own
  rates: {},      // a typed rate for a down payment, keyed by its percent
  more: false,    // the ladder also lists 30 / 40 / 50% down
  stock: Object.freeze({ on: false, value: null, basis: null, term: "long", pick: Object.freeze({ on: false, value: null, basis: null }) }),
});                // pick: the shares chosen to sell first (specific identification),
                   // their value today and what was paid. Blank = average cost.                // stock: the down payment comes from selling investments.
                   // value = what they are worth today, basis = what was paid,
                   // both blank until typed; term = held over a year or not.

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
  return { on: !!s.on, ret, years, alt, rates, more: !!s.more, stock: normalizeStock(s.stock) };
}

function normalizeStock(v) {
  const s = v && typeof v === "object" ? v : {};
  const amt = (x) => (x === null || x === undefined || x === "" || !(num(x) >= 0) ? null : Math.round(num(x)));
  const value = amt(s.value);
  const p = s.pick && typeof s.pick === "object" ? s.pick : {};
  const pv = amt(p.value);
  return { on: !!s.on, value: value > 0 ? value : null, basis: amt(s.basis), term: s.term === "short" ? "short" : "long", pick: { on: !!p.on, value: pv > 0 ? pv : null, basis: amt(p.basis) } };
}

/**
 * What has to be sold to put `need` dollars down, after the tax on the sale.
 * The shares sold carry the holding's average cost basis, unless `first`
 * names the shares picked to sell first ({ value, basis }: specific
 * identification): those go first at their own basis, then the rest of the
 * holding at what basis is left. Returns null with
 * nothing to sell. Otherwise { need, sell, gain, basis, tax, parts, net, cash,
 * covered, share, rateOnGain, rateOnSale }: `cash` is what the holdings do not
 * cover, `share` the part of every dollar sold that is gain, `parts` the
 * tax split { fed, niit, state } when the caller's function gives one.
 */
export function stockSale({ need, value, basis, taxFor = null, first = null }) {
  const N = Math.max(0, num(need)), V = Math.max(0, num(value));
  if (!(V > 0)) return null;
  const B = Math.max(0, num(basis));
  const gainShare = (v, b) => (v > 0 ? Math.max(0, Math.min(1, 1 - b / v)) : 0);
  const fV = first ? Math.max(0, Math.min(V, num(first.value))) : 0;
  const fB = first ? Math.max(0, Math.min(B, num(first.basis))) : 0;
  const s1 = gainShare(fV, fB), s2 = fV > 0 ? gainShare(V - fV, B - fB) : gainShare(V, B);
  const gainOf = (sell) => Math.min(sell, fV) * s1 + Math.max(0, sell - fV) * s2;
  const partsOf = (sell) => {
    const g = gainOf(sell);
    const r = taxFor && g > 0 ? taxFor(g) : 0;
    const total = Math.max(0, Math.min(g, num(r && typeof r === "object" ? r.total : r)));
    return { total, parts: r && typeof r === "object" ? { fed: num(r.fed), niit: num(r.niit), state: num(r.state), niitBase: num(r.niitBase), niitOver: num(r.niitOver) } : null };
  };
  const netOf = (sell) => sell - partsOf(sell).total;
  let sell = V;
  if (netOf(V) > N) {
    let a = Math.min(N, V), b = V;
    for (let k = 0; k < 60; k++) { const mid = (a + b) / 2; if (netOf(mid) >= N) b = mid; else a = mid; }
    sell = b;
  }
  const { total: tax, parts } = partsOf(sell);
  const gain = gainOf(sell), net = sell - tax, share = sell > 0 ? gain / sell : 0;
  return {
    need: N, sell, gain, basis: sell - gain, tax, parts, net, cash: Math.max(0, N - net), covered: net >= N - 0.5, share,
    picked: fV > 0 ? Math.min(sell, fV) : 0,
    rateOnGain: gain > 0 ? tax / gain : 0, rateOnSale: sell > 0 ? tax / sell : 0,
  };
}

/** What the smaller down payment keeps invested when both are funded from the
 *  same holdings: the stock not sold (at its old basis) plus any cash not used. */
export function stockKept(saleLo, saleHi) {
  const stock = Math.max(0, saleHi.sell - saleLo.sell), cash = Math.max(0, saleHi.cash - saleLo.cash);
  return { value: stock + cash, basis: Math.max(0, saleHi.basis - saleLo.basis) + cash, stock, cash, taxNow: Math.max(0, saleHi.tax - saleLo.tax) };
}

/** Where the comparison makes sense: a purchase on a plain conventional loan. */
export const downOptApplies = (loanType) => loanType === "Conventional" || loanType === "Jumbo";

/** The down payments on the sheet: the standard five plus the Blueprint's own. */
export function downOptions(basePct, min = 0, more = false) {
  const base = round2(basePct);
  const set = new Set((more ? [...DOWN_OPTIONS, ...DOWN_OPTIONS_MORE] : DOWN_OPTIONS).filter((d) => d >= min));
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
export function downCompare(lo, hi, { ret = 0, gainTaxFor = null, until = null, kept = null } = {}) {
  const full = Math.min(lo.months, hi.months);
  const n = until ? Math.min(full, Math.round(until) * 12) : full;
  const top = Math.max(lo.down, hi.down);
  // The market return is a yearly figure and it compounds: the monthly growth
  // is the twelfth root, so twelve months at 8% a year come to exactly 8%.
  // (The loan's rate is a nominal one, charged monthly, so 6.5% on the loan is
  // 6.70% a year compounded: that is what the investments have to match.)
  const g = Math.pow(1 + num(ret) / 100, 1 / 12) - 1;
  const tax = (gain) => (gainTaxFor && gain > 0 ? Math.max(0, Math.min(gain, num(gainTaxFor(gain)))) : 0);
  let sa = top - lo.down, sb = top - hi.down, ca = sa, cb = sb;
  // Funded from stock: the smaller down payment keeps the unsold shares, gain and all.
  if (kept) { sa = num(kept.value); ca = num(kept.basis); }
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
export function downBreakeven(lo, hi, years, { gainTaxFor = null, kept = null } = {}) {
  const N = Math.max(1, Math.min(Math.floor(Math.min(lo.months, hi.months) / 12), Math.round(num(years)) || 1));
  const gapAt = (r) => downCompare(lo, hi, { ret: r, gainTaxFor, until: N, kept })[N - 1].gap;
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
export function extraDownEarns(lo, hi, kept = null) {
  // Funded from stock, the extra down payment costs the shares sold for it.
  const extra = kept ? num(kept.value) : hi.down - lo.down;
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
  pmiRateFor = null, taxFor = null, taxDetailFor = null, gainTaxFor = null, saleTaxFor = null,
  cashToClose = 0, income = 0, baseDti = null, maxDti = null, confLimit = 0, highBalLimit = 0, interestLimit = 750000, minDown = 0,
}) {
  const P = num(price), base = round2(basePct);
  if (!(P > 0) || !(base >= 0) || base >= 100) return null;
  const o = normalizeDownOpt(downOpt);
  // A larger down payment already being compared stays on the sheet.
  const more = o.more || (o.alt !== null && DOWN_OPTIONS_MORE.includes(o.alt));
  const pcts = downOptions(base, minDown, more);
  if (!pcts.includes(base)) { pcts.push(base); pcts.sort((a, b) => a - b); }
  const maxYears = Math.max(1, Math.floor(num(termYears)) || 30);
  const years = Math.min(o.years, maxYears);
  const rateOf = (pct) => (pct !== base && o.rates[pct] > 0 ? o.rates[pct] : num(rate));
  const paths = new Map(pcts.map((pct) => [pct, downPath({ price: P, downPct: pct, rate: rateOf(pct), termYears, pmiRateFor, appreciation, taxFor: taxFor ? (a) => taxFor({ ...a, rate: rateOf(pct) }) : null })]));
  const basePath = paths.get(base);
  const alt = o.alt !== null && o.alt !== base && pcts.includes(o.alt) ? o.alt : defaultAlt(base, pcts);
  const category = (loan) => (highBalLimit > 0 && loan > highBalLimit ? "Jumbo" : confLimit > 0 && loan > confLimit ? "High balance" : "Conforming");
  const pair = (pct) => (pct < base ? [paths.get(pct), basePath] : [basePath, paths.get(pct)]);
  // Selling investments: one sale per down payment, off the same holdings.
  const st = o.stock;
  const stockReady = st.on && st.value > 0 && st.basis !== null && !!saleTaxFor;
  // Shares picked to sell first: used only when they fit inside the holding.
  const pk = st.pick || {};
  const pickTyped = !!pk.on && pk.value > 0 && pk.basis !== null;
  const pickBad = pickTyped && (pk.value > st.value || pk.basis > num(st.basis));
  const first = pickTyped && !pickBad ? { value: pk.value, basis: pk.basis } : null;
  const sellFor = (need, f = first) => stockSale({ need, value: st.value, basis: st.basis, first: f, taxFor: (g) => saleTaxFor(g, st.term !== "short") });
  const sales = stockReady ? new Map(pcts.map((pct) => [pct, sellFor(paths.get(pct).down)])) : null;
  const keptOf = (lo, hi) => (sales ? stockKept(sales.get(lo.downPct), sales.get(hi.downPct)) : null);

  // The tax savings behind each down payment: year one (with the Tax Savings
  // engine's own breakdown when the caller hands it over) and the timeframe's
  // total. A view of what the paths already count, never a second calculation.
  const sumYears = (a) => a.slice(0, years).reduce((t, v) => t + num(v), 0);
  const taxOf = (p) => (taxFor ? {
    year1: num(p.taxYr[0]), total: sumYears(p.taxYr), interest1: num(p.interestYr[0]), interestTotal: sumYears(p.interestYr),
    detail: taxDetailFor ? taxDetailFor({ loan: p.loan, interest: p.interestYr[0], rate: p.rate }) : null,
  } : null);
  const baseTax = taxOf(basePath);
  const options = pcts.map((pct) => {
    const p = paths.get(pct), isBase = pct === base;
    let be = null, gap = null;
    if (!isBase) {
      const [lo, hi] = pair(pct);
      const kept = keptOf(lo, hi);
      be = downBreakeven(lo, hi, years, { gainTaxFor, kept });
      if (o.ret !== null) {
        const g = downCompare(lo, hi, { ret: o.ret, gainTaxFor, until: years, kept })[years - 1].gap;
        gap = pct < base ? g : -g;
      }
    }
    const dti = !isBase && income > 0 && baseDti !== null && baseDti !== undefined
      ? baseDti + ((p.pi + p.pmi) - (basePath.pi + basePath.pmi)) / income : null;
    const cat = category(p.loan);
    return {
      tax: taxOf(p),
      pct, isBase, isAlt: pct === alt, path: p, typedRate: !isBase && o.rates[pct] > 0,
      keep: basePath.down - p.down, be, gap, sale: sales ? sales.get(pct) : null,
      dti, dtiOver: dti !== null && maxDti > 0 && dti > maxDti + 1e-9,
      category: cat, categoryChanged: cat !== category(basePath.loan),
    };
  });

  for (const o of options) if (o.tax) { o.tax.lost1 = baseTax.year1 - o.tax.year1; o.tax.lostTotal = baseTax.total - o.tax.total; }

  const stockOf = (lo, hi) => ({
    on: st.on, ready: stockReady, value: st.value, basis: st.basis, term: st.term,
    needs: !st.on ? null : !saleTaxFor ? "income" : !(st.value > 0) ? "value" : st.basis === null ? "basis" : null,
    base: sales ? sales.get(base) : null, lo: sales && lo ? sales.get(lo.downPct) : null, hi: sales && hi ? sales.get(hi.downPct) : null,
    kept: lo && hi ? keptOf(lo, hi) : null,
    pick: { on: !!pk.on, value: pk.value ?? null, basis: pk.basis ?? null, used: !!first, bad: pickBad },
    // The same sale at average cost, to show what picking the shares saves.
    avgBase: sales && first ? sellFor(basePath.down, null) : null,
    // The sale that would also cover closing costs and prepaids.
    closing: num(cashToClose) > basePath.down + 1 ? { cashToClose: num(cashToClose), costs: num(cashToClose) - basePath.down, sale: sales ? sellFor(num(cashToClose)) : null } : null,
  });
  if (alt === null) return { options, base, alt, years, maxYears, ret: o.ret, more, lo: null, hi: null, stock: stockOf(null, null) };
  const [lo, hi] = pair(alt);
  const be = options.find((x) => x.pct === alt).be;
  const kept = keptOf(lo, hi);
  const rows = o.ret !== null ? downCompare(lo, hi, { ret: o.ret, gainTaxFor, kept }) : null;
  return {
    options, base, alt, years, maxYears, ret: o.ret, more, lo, hi, be, stock: stockOf(lo, hi),
    earns: extraDownEarns(lo, hi, kept), share: deductibleShare(lo, hi, interestLimit),
    rows, at: rows ? rows[years - 1] : null, cross: rows ? downCrossover(rows) : null,
  };
}
