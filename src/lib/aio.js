// ─── All In One: the math behind the loan type (Chris 2026-12-04) ────────────
// A first-lien, 30-year home equity line with a checking account built in.
// Every deposit lands on the loan balance the day it arrives and stays
// available to spend; interest is charged each night on that day's ending
// balance. Money that would have sat in checking lowers the balance in the
// meantime, so less interest is charged and the loan pays down sooner.
//
// Pure helpers; the engine's payment, the All In One tab and the Overview
// section all read them, so the figures can't disagree.
//
// The program's rules, from the lender's broker resource center and its
// comparison simulator (read 2026-12-04):
//   • Rate = the 30-Day Average SOFR + a margin fixed for the life of the
//     loan (2.50% to 4.00%). The index is reset on the 1st of each month.
//   • Floor: 3.75% on a primary or second home, 4.75% on an investment
//     property. Lifetime cap: the starting rate + 6.00%.
//   • Interest is each day's ending balance × rate ÷ 365, added up over the
//     month and drafted from the line itself on the 21st of the next month.
//     There is no required principal payment while the balance is under the
//     limit.
//   • The credit limit is the opening loan amount for 10 years, then steps
//     down by 1/240th a month, reaching zero at year 30. A balance over the
//     limit has to be paid down to it.
//
// Nothing here invents a household figure: with no deposits typed in, the
// simulation is not run at all.

export const AIO = "All In One";
export const isAio = (loanType) => loanType === AIO;

export const AIO_RULES = Object.freeze({
  indexName: "30-Day Average SOFR",
  index: 3.93,              // the simulator's published index value
  indexAsOf: "2026-12-04",  // the day it was read
  indexUpPerYear: 0.792,    // average yearly rise in a rising cycle (the simulator's figure)
  indexDownPerYear: 0.672,  // average yearly fall in a falling cycle
  indexHistorical: 1.824,   // long-run average of the index
  margins: [4, 3.75, 3.5, 3.25, 3, 2.75, 2.5],
  margin: 4,
  floor: 3.75,
  floorInvestment: 4.75,
  capOver: 6,
  termMonths: 360,
  flatMonths: 120,
  maxLtv: 80,
  maxLtvInvestment: 75,
  // From the lender's wholesale rate sheet (published 2025-12-01, the newest
  // one on file). It prices eligibility, not underwriting: it has no DTI,
  // qualifying-payment or reserve rule, so none is set here.
  rulesAsOf: "2025-12-01",
  minFico: 700,             // the lowest score the sheet prices
  highLtvFico: 720,         // the score a primary home needs to go past 80%
  maxLtvHigh: 90,           // primary home, 720+, with one-time mortgage insurance
  maxLine: 3000000,         // no pricing above it ($2.5M to $3M needs an exception)
  exceptionLine: 2500000,
  // One-time, borrower-paid mortgage insurance above 80%: % of the whole line.
  // Rows: [LTV over, LTV to, [[score from, %], ...]].
  upfrontMi: [
    [80, 85, [[760, 0.43], [740, 0.47], [720, 0.5]]],
    [85, 90, [[760, 0.56], [740, 0.71], [720, 0.86]]],
  ],
});

export const AIO_TRENDS = [
  ["stable", "Stays at today's rate"],
  ["historical", "Drifts to the long-run average"],
  ["up1", "Rises 1%"],
  ["up2", "Rises 2%"],
  ["up3", "Rises 3%"],
  ["max", "Rises to the cap"],
];
export const AIO_FREQS = ["Monthly", "Semi-Monthly", "Bi-Weekly", "Weekly"];
export const AIO_COMP_TERMS = [30, 25, 20, 15];

/** What a scenario stores under `aio`. Household figures start blank. */
export const AIO_DEFAULTS = Object.freeze({
  margin: 4,          // %, fixed for the life of the loan
  index: null,        // %, blank: the published index (AIO_RULES.index)
  trend: "stable",    // where the index goes from here (AIO_TRENDS)
  deposits: null,     // take-home pay and other income deposited, $ a month
  depositFreq: "Monthly",
  spending: null,     // everything spent out of the account, $ a month (not the loan's interest)
  savings: null,      // cash moved in at closing, $ (it stays available)
  lumpIn: null,       // a later one-time deposit, $
  lumpInMonth: null,  // the month it arrives (1 to 360)
  lumpOut: null,      // a later one-time expense, $
  lumpOutMonth: null,
  compRate: null,     // the traditional loan's rate, % (blank: today's 30-year fixed)
  compTerm: 30,       // its term, years
  compExtra: null,    // extra principal paid on it each month, $
});

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const posOrNull = (v) => { const n = Number(v); return v !== null && v !== "" && v !== undefined && Number.isFinite(n) && n > 0 ? n : null; };
const round2 = (n) => Math.round(n * 100) / 100;

export function normalizeAio(raw) {
  const a = { ...AIO_DEFAULTS, ...(raw && typeof raw === "object" ? raw : {}) };
  const margin = Number(a.margin);
  const index = a.index === null || a.index === "" || a.index === undefined || !Number.isFinite(Number(a.index)) ? null : Math.max(0, Math.min(15, Number(a.index)));
  const month = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 1 && n <= 360 && v !== null && v !== "" ? n : null; };
  return {
    margin: Number.isFinite(margin) && margin >= 0 && margin <= 8 ? margin : AIO_RULES.margin,
    index,
    trend: AIO_TRENDS.some(([k]) => k === a.trend) ? a.trend : "stable",
    deposits: posOrNull(a.deposits),
    depositFreq: AIO_FREQS.includes(a.depositFreq) ? a.depositFreq : "Monthly",
    spending: posOrNull(a.spending),
    savings: posOrNull(a.savings),
    lumpIn: posOrNull(a.lumpIn),
    lumpInMonth: month(a.lumpInMonth),
    lumpOut: posOrNull(a.lumpOut),
    lumpOutMonth: month(a.lumpOutMonth),
    compRate: posOrNull(a.compRate),
    compTerm: AIO_COMP_TERMS.includes(Number(a.compTerm)) ? Number(a.compTerm) : 30,
    compExtra: posOrNull(a.compExtra),
  };
}

/** The starting rate and its limits. `investment` picks the higher floor. */
export function aioRate({ aio, investment = false } = {}) {
  const a = normalizeAio(aio);
  const index = a.index === null ? AIO_RULES.index : a.index;
  const floor = investment ? AIO_RULES.floorInvestment : AIO_RULES.floor;
  const raw = index + a.margin;
  const rate = round3(Math.max(floor, raw));
  return { index, indexIsDefault: a.index === null, margin: a.margin, floor, rate, cap: round3(rate + AIO_RULES.capOver), floored: raw < floor };
}
const round3 = (n) => Math.round(n * 1000) / 1000;

/**
 * The most the line can be, as a percent of the home's value. An investment
 * property stops at 75%. A primary home goes to 80%, and to 90% with a 720
 * score (one-time mortgage insurance above 80%, `aioUpfrontMi`). With no
 * score on file it is the 80% everyone gets.
 */
export const aioMaxLtv = (investment, fico = 0) =>
  investment ? AIO_RULES.maxLtvInvestment
    : num(fico) >= AIO_RULES.highLtvFico ? AIO_RULES.maxLtvHigh : AIO_RULES.maxLtv;

/**
 * The one-time mortgage insurance on a line above 80% of the home's value:
 * { pct, amount }, charged on the whole line. Null at 80% or under, and null
 * where the sheet has no price (over 90%, or a score under 720).
 */
export function aioUpfrontMi({ ltv, fico, line } = {}) {
  const l = num(ltv), f = num(fico);
  if (!(l > 80.005)) return null;
  const row = AIO_RULES.upfrontMi.find(([over, to]) => l > over + 0.005 && l <= to + 0.005);
  const tier = row && row[2].find(([from]) => f >= from);
  if (!tier) return null;
  return { pct: tier[1], amount: round2(num(line) * tier[1] / 100) };
}

/**
 * The rate for each of the 360 months. The index walks toward the trend's
 * target at its average yearly pace (never past it), a twelfth of the year's
 * move each month; the rate is index + margin held between floor and cap.
 */
export function aioRatePath({ aio, investment = false } = {}) {
  const a = normalizeAio(aio);
  const r = aioRate({ aio: a, investment });
  const target = a.trend === "historical" ? AIO_RULES.indexHistorical
    : a.trend === "up1" ? r.index + 1 : a.trend === "up2" ? r.index + 2 : a.trend === "up3" ? r.index + 3
    : a.trend === "max" ? r.cap - r.margin : r.index;
  const yearly = [r.index];
  for (let y = 1; y <= 30; y++) {
    const prev = yearly[y - 1];
    yearly.push(prev < target ? Math.min(prev + AIO_RULES.indexUpPerYear, target) : prev > target ? Math.max(prev - AIO_RULES.indexDownPerYear, target) : prev);
  }
  const rates = [];
  for (let m = 0; m < 360; m++) {
    const y = Math.floor(m / 12);
    const idx = yearly[y] + (yearly[y + 1] - yearly[y]) * ((m % 12) / 12);
    rates.push(Math.min(r.cap, Math.max(r.floor, idx + r.margin)));
  }
  return { rates, yearly, target };
}

/** The credit limit in month m (0 = the first month). */
export function aioLimit(limit, m) {
  const { termMonths, flatMonths } = AIO_RULES;
  if (m <= flatMonths) return limit;
  return Math.max(0, limit * (termMonths - m) / (termMonths - flatMonths));
}

const DAY = 86400000;
const firstOfNextMonth = (now = new Date()) => new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 1));
const perDeposit = { "Monthly": 1, "Semi-Monthly": 1 / 2, "Bi-Weekly": 12 / 26, "Weekly": 12 / 52 };

/**
 * Day by day for up to 30 years. `balance` is the amount owed at closing,
 * `limit` the credit limit (the opening loan amount unless given). Returns
 * null when there is nothing to simulate.
 *   rows: one per month { m, balance, limit, interest, rate, forced }
 *   payoffMonth: the month the balance (and the interest owed on it) reaches
 *     zero, or null when it never does on its own
 *   totalInterest, firstYearInterest
 *   forcedTotal / forcedMonth: principal the stepped-down limit made the
 *     borrower bring in, and the first month it happened
 */
export function aioSimulate({ balance, limit, rates, start, deposits = 0, depositFreq = "Monthly", spending = 0, savings = 0, lumps = [] } = {}) {
  const open = num(balance);
  if (!(open > 0) || !Array.isArray(rates) || rates.length < 360) return null;
  const cap = num(limit) > 0 ? num(limit) : open;
  const s = start instanceof Date ? new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1)) : firstOfNextMonth();
  const dep = Math.max(0, num(deposits)) * (perDeposit[depositFreq] || 1);
  const spendDay = Math.max(0, num(spending)) * 12 / 365;
  const lumpByMonth = new Map();
  lumps.forEach((l) => {
    const amt = num(l && l.amount), mo = Math.round(num(l && l.month));
    if (amt && mo >= 1 && mo <= 360) lumpByMonth.set(mo - 1, (lumpByMonth.get(mo - 1) || 0) + amt);
  });

  let bal = open - Math.max(0, num(savings));
  let accrued = 0;        // this month's interest so far
  let billed = 0;         // last month's interest, waiting for the 21st
  let totalInterest = 0, firstYearInterest = 0, forcedTotal = 0, forcedMonth = null, payoffMonth = null;
  let m = 0, monthInterest = 0, monthForced = 0, low = bal;
  const rows = [];
  const closeMonth = () => { rows.push({ m: m + 1, balance: round2(Math.max(0, bal)), low: round2(Math.max(0, low)), limit: round2(aioLimit(cap, m)), interest: round2(monthInterest), rate: rates[m], forced: round2(monthForced) }); };

  for (let d = 0, date = s; m < 360; d++, date = new Date(s.getTime() + d * DAY)) {
    const dom = date.getUTCDate();
    if (d > 0 && dom === 1) {
      closeMonth();
      billed += accrued; accrued = 0; monthInterest = 0; monthForced = 0;
      m++;
      if (m >= 360) break;
      low = bal;
    }
    // Money in: paychecks on their schedule, a one-time deposit on the 1st.
    const payday = depositFreq === "Monthly" ? dom === 1
      : depositFreq === "Semi-Monthly" ? dom === 1 || dom === 15
      : depositFreq === "Bi-Weekly" ? d % 14 === 0 : d % 7 === 0;
    if (payday) bal -= dep;
    if (dom === 1 && lumpByMonth.has(m)) bal -= lumpByMonth.get(m);
    // Money out: spending spread across the month; the interest draft on the 21st.
    bal += spendDay;
    if (dom === 21 && billed > 0) { bal += billed; billed = 0; }
    // The limit: anything over it has to be paid down.
    const lim = aioLimit(cap, m);
    if (bal > lim) {
      const over = bal - lim;
      forcedTotal += over; monthForced += over; bal = lim;
      if (forcedMonth === null && over > 0.005) forcedMonth = m + 1;
    }
    if (bal < low) low = bal;
    if (bal + billed + accrued <= 0) { payoffMonth = m + 1; break; }
    const int = bal > 0 ? bal * rates[m] / 100 / 365 : 0;
    accrued += int; monthInterest += int; totalInterest += int;
    if (m < 12) firstYearInterest += int;
  }
  if (payoffMonth !== null) closeMonth();
  // The limit reaches zero at year 30: whatever is left was paid by then.
  const endsAt = payoffMonth !== null ? payoffMonth : 360;
  return {
    rows, payoffMonth, endsAt,
    totalInterest: round2(totalInterest), firstYearInterest: round2(firstYearInterest),
    forcedTotal: round2(forcedTotal), forcedMonth,
    avgRate: rows.length ? rows.reduce((t, r) => t + r.rate, 0) / rows.length : 0,
    start: s,
  };
}

/** A traditional fixed loan, month by month, with optional extra principal. */
export function aioCompLoan({ balance, rate, termYears = 30, extra = 0 } = {}) {
  const open = num(balance), r = num(rate) / 1200, n = Math.round(num(termYears) * 12);
  if (!(open > 0) || !(n > 0)) return null;
  const payment = r > 0 ? open * r / (1 - Math.pow(1 + r, -n)) : open / n;
  const x = Math.max(0, num(extra));
  let bal = open, totalInterest = 0, payoffMonth = n;
  const rows = [];
  for (let m = 1; m <= n; m++) {
    const int = bal * r;
    const prin = Math.min(bal, payment - int + x);
    bal -= prin; totalInterest += int;
    rows.push({ m, balance: round2(Math.max(0, bal)), interest: round2(int) });
    if (bal <= 0.005) { payoffMonth = m; break; }
  }
  return { payment: round2(payment), outlay: round2(payment + x), rows, totalInterest: round2(totalInterest), payoffMonth };
}

/**
 * The whole comparison for a scenario: the All In One line against a
 * traditional loan of the same size. `marketRate` fills the traditional
 * loan's rate until one is typed. No deposits typed in: no simulation.
 */
export function aioCompare({ loan, aio, investment = false, marketRate = 0, start } = {}) {
  const a = normalizeAio(aio);
  const open = num(loan);
  const r = aioRate({ aio: a, investment });
  const monthlyInterest = round2(open * r.rate / 1200);
  const compRate = a.compRate || num(marketRate);
  const comp = compRate > 0 ? aioCompLoan({ balance: open, rate: compRate, termYears: a.compTerm, extra: a.compExtra || 0 }) : null;
  const base = { rate: r, monthlyInterest, comp, compRate, ready: false, sim: null };
  if (!(open > 0) || !a.deposits) return base;
  const path = aioRatePath({ aio: a, investment });
  const lumps = [];
  if (a.lumpIn && a.lumpInMonth) lumps.push({ amount: a.lumpIn, month: a.lumpInMonth });
  if (a.lumpOut && a.lumpOutMonth) lumps.push({ amount: -a.lumpOut, month: a.lumpOutMonth });
  const sim = aioSimulate({ balance: open, limit: open, rates: path.rates, start, deposits: a.deposits, depositFreq: a.depositFreq, spending: a.spending || 0, savings: a.savings || 0, lumps });
  if (!sim) return base;
  const leftover = a.deposits - (a.spending || 0);
  // Year by year, for the chart: the balance at each year end, both loans.
  const years = [];
  for (let y = 0; y <= 30; y++) {
    const row = y === 0 ? null : sim.rows[y * 12 - 1];
    const aioBal = y === 0 ? Math.max(0, open - (a.savings || 0)) : row ? row.balance : 0;
    const crow = comp ? (y === 0 ? null : comp.rows[y * 12 - 1]) : null;
    years.push({ year: y, aio: aioBal, limit: round2(aioLimit(open, y * 12)), comp: comp ? (y === 0 ? open : crow ? crow.balance : 0) : null });
  }
  // The fair question: the same leftover paid toward the traditional loan
  // instead (its payment first, the rest as extra principal). Savings stay
  // out of it: prepaying them would lock them up.
  const same = comp && leftover > comp.payment
    ? aioCompLoan({ balance: open, rate: compRate, termYears: a.compTerm, extra: leftover - comp.payment })
    : null;
  return {
    ...base, ready: true, sim, path, leftover, years, same,
    payoffMonth: sim.payoffMonth,
    // Paid off on its own only when the borrower's money did it, not the limit.
    paysOff: sim.payoffMonth !== null && sim.forcedTotal < 1,
    interestSaved: comp ? round2(comp.totalInterest - sim.totalInterest) : null,
    monthsSooner: comp ? comp.payoffMonth - sim.endsAt : null,
    firstYearAvgInterest: round2(sim.firstYearInterest / Math.min(12, sim.rows.length || 12)),
  };
}

/** "8 yr 4 mo" */
export function aioSpan(months) {
  const n = Math.max(0, Math.round(num(months)));
  const y = Math.floor(n / 12), mo = n % 12;
  return y && mo ? `${y} yr ${mo} mo` : y ? `${y} yr` : `${mo} mo`;
}
