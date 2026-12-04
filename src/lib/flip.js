// ─── Fix & Flip: the math behind the loan type (Chris 2026-12-03) ────────────
// A short-term, interest-only loan for an investor who buys a home, renovates
// it and sells (or refinances into a DSCR loan). Pure helpers; the Flip Deal
// tab, the Side Notes "Fix & Flip workup" card, the Overview, the payment and
// the Leverage pillar all read them, so the figures can't disagree.
//
// How the lenders in Chris's inbox size it (LendSure, Park Place, Nextres,
// Stonecrest), and what this file does:
//   • The most a lender will lend is the LOWEST of three limits: a percent of
//     total cost (purchase + rehab, "LTC"), a percent of the after-repair
//     value ("ARV"), and the as-is limit: the money at closing can't pass a
//     percent of the purchase price (or the as-is value when it is lower),
//     plus the rehab the lender funds.
//   • What the investor asks for (Kim Silverman's intake form, 2026-12-04):
//     a down payment percent and the share of the rehab the lender funds.
//     The request is checked against the limits; with no down payment picked
//     the loan is the max.
//   • Two pieces of money: the lender-funded rehab is held back and paid out
//     in draws; the rest of the loan funds at closing (the "initial advance").
//     Down payment = price − initial advance.
//   • Interest-only, on the whole loan from day one (Park Place and most
//     others: "Dutch" interest). An interest reserve holds months of interest
//     back from the loan: the investor brings it at closing and pays nothing
//     those months.
//   • Refinance (an all-cash purchase, then a flip loan): the as-is value is
//     the price, the loan pays off any lien and returns the cash-out, and the
//     as-is limit is lower (75%).
//   • Assets needed = cash to close + months of interest in reserve + a rehab
//     contingency + the rehab the lender doesn't fund.
//
// Checked against Park Place's term sheet for 45 Cerritos Ave (Sept 2024) to
// the cent: see flip.test.js.
//
// Nothing here invents a deal figure: with no rehab budget or ARV there is no
// sizing at all. The limit percents start at common market terms (80% of
// cost; 70% of ARV, 65% where foreclosure goes through the courts; 90% as-is,
// 75% on a refinance) and every one can be changed.

import { normalizeSow, sowTotals, flipDraws, drawnInterest, FLIP_CONDITIONS } from "./flipScope.js";

export const FLIP = "Fix & Flip";
export const isFlip = (loanType) => loanType === FLIP;

/** Credit minimum most of these lenders start at (LendSure, Nextres). */
export const FLIP_MIN_FICO = 660;

// States where a foreclosure goes through the courts. Lenders cap the ARV
// lower there (LendSure: 65% judicial, 70% everywhere else).
const JUDICIAL_STATES = new Set([
  "Connecticut", "Delaware", "Florida", "Hawaii", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky",
  "Louisiana", "Maine", "New Jersey", "New Mexico", "New York", "North Dakota", "Ohio", "Oklahoma",
  "Pennsylvania", "South Carolina", "Vermont", "Wisconsin",
]);
export const isJudicialState = (state) => JUDICIAL_STATES.has(String(state || "").trim());
export const defaultArvPct = (state) => (isJudicialState(state) ? 65 : 70);

/** Kim's intake form's picks. */
export const FLIP_DOWN_PICKS = [5, 10, 15, 20, 25, 30];
export const FLIP_FUND_PICKS = [100, 90, 80, 75, 50, 0];
export const FLIP_IR_PICKS = [0, 3, 6, 9, 12];
export const FLIP_VESTING = ["LLC", "Corporation", "Partnership", "Trust", "Individual"];
export const FLIP_TRACK_KINDS = ["Flip", "Refi-hold", "Listed", "Pending sale", "In progress", "Ground-up"];

const EXP_KEYS = ["flips", "refiHolds", "years", "groundUp", "rentals"];

/** What a scenario stores under `flip`. Deal figures start blank. */
export const FLIP_DEFAULTS = Object.freeze({
  txn: "purchase",     // "purchase" | "refi" (bought with cash or a lien, refinancing into a flip loan)
  rehab: null,         // rehab budget, $ (on a refinance: the renovation still to do)
  arv: null,           // after-repair value, $
  asIs: null,          // as-is value, $ (blank: the purchase price; on a refinance the price IS the as-is value)
  months: 12,          // loan term, months
  ltcPct: 80,          // max loan, % of purchase + rehab
  arvPct: null,        // max loan, % of ARV (blank: 70, or 65 in a judicial state)
  asIsPct: 90,         // max money at closing, % of the lower of price and as-is
  refiAsIsPct: 75,     // the same limit on a refinance
  loanReq: null,       // a smaller loan the investor asked for, $ (blank: the max)
  downReq: null,       // down payment the investor picked, % of price (blank: the max loan)
  rehabFundPct: 100,   // share of the rehab the lender funds in draws
  irMonths: 0,         // months of interest held back from the loan
  origPrice: null,     // refinance: what the investor paid
  acquired: "",        // refinance: date bought (YYYY-MM-DD)
  payoff: null,        // refinance: lien being paid off ($0 if bought with cash)
  cashOut: null,       // refinance: cash out asked for (blank: the most the limits allow)
  rehabDone: null,     // refinance: renovation already paid for
  reserveMonths: 6,    // months of interest the lender wants in the bank
  contingencyPct: 10,  // % of the rehab budget the lender wants in the bank
  agentPct: 5,         // at the sale: agent commissions, % of ARV
  closePct: 1.5,       // at the sale: escrow, title, transfer tax, % of ARV
  holdMonths: null,    // purchase to sale, months (blank: the loan term)
  holdingMo: null,     // other holding costs (taxes, insurance, utilities), $ a month
  brokerPts: null,     // broker compensation, points on the loan
  exp: Object.freeze({ flips: null, refiHolds: null, years: null, groundUp: null, rentals: null, team: "" }),
  track: Object.freeze([]), // [{ address, kind, purchase, rehab, sold, months }]
  vesting: "",         // LLC, Corporation, ...
  entity: "",          // entity name
  desc: "",            // scope of work, exit strategy
  // Phase 2 (2026-12-04)
  lender: "",          // lender preset id (lib/flipLenders.js), "" = terms typed by hand
  interestOn: "full",  // "full": the whole loan from closing; "drawn": only money drawn
  drawFee: null,       // inspection fee per draw, $
  drawCount: 4,        // draws when there is a budget but no line items
  rehabMonths: null,   // rehab done by this month (blank: 3 months before the sale)
  condition: "",       // lib/flipScope.js FLIP_CONDITIONS
  stalled: false,      // construction started by someone else and stopped
  sow: null,           // scope of work (lib/flipScope.js); its line items set the rehab budget
});

const money = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const pctIn = (v, lo, hi, fallback) => {
  if (v === null || v === undefined || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : fallback;
};
const text = (v, max = 4000) => (typeof v === "string" ? v.slice(0, max) : "");
const count = (v) => {
  const n = money(v);
  return n == null ? null : Math.round(n);
};

function normalizeTrack(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 40).map((r) => {
    const o = r && typeof r === "object" ? r : {};
    return {
      address: text(o.address, 200),
      kind: FLIP_TRACK_KINDS.includes(o.kind) ? o.kind : "Flip",
      purchase: money(o.purchase), rehab: money(o.rehab), sold: money(o.sold),
      months: count(o.months),
    };
  });
}

/** Whatever was saved (or nothing) → a complete, safe flip object. */
export function normalizeFlip(v) {
  const s = v && typeof v === "object" ? v : {};
  const sow = normalizeSow(s.sow);
  const sowT = sowTotals(sow);
  const months = Math.round(Number(s.months));
  const e = s.exp && typeof s.exp === "object" ? s.exp : {};
  const exp = { team: text(e.team, 300) };
  for (const k of EXP_KEYS) exp[k] = count(e[k]);
  // Saved before the sale split into agent + closing (2026-12-04): one
  // selling-cost percent carries over whole, so an old scenario's profit
  // doesn't move.
  const legacySell = s.agentPct == null && s.closePct == null && s.sellPct != null ? pctIn(s.sellPct, 0, 20, null) : null;
  const hold = Math.round(Number(s.holdMonths));
  return {
    txn: s.txn === "refi" ? "refi" : "purchase",
    // Line items priced in the scope of work are the budget.
    rehab: sowT.count ? sowT.total : money(s.rehab),
    rehabFromSow: sowT.count > 0,
    arv: money(s.arv),
    asIs: money(s.asIs),
    months: Number.isFinite(months) && months >= 1 && months <= 36 ? months : FLIP_DEFAULTS.months,
    ltcPct: pctIn(s.ltcPct, 1, 100, FLIP_DEFAULTS.ltcPct),
    arvPct: pctIn(s.arvPct, 1, 100, null),
    asIsPct: pctIn(s.asIsPct, 1, 100, FLIP_DEFAULTS.asIsPct),
    refiAsIsPct: pctIn(s.refiAsIsPct, 1, 100, FLIP_DEFAULTS.refiAsIsPct),
    loanReq: money(s.loanReq) || null,
    downReq: pctIn(s.downReq, 0, 100, null),
    rehabFundPct: pctIn(s.rehabFundPct, 0, 100, FLIP_DEFAULTS.rehabFundPct),
    irMonths: Math.round(pctIn(s.irMonths, 0, 24, 0)),
    origPrice: money(s.origPrice),
    acquired: /^\d{4}-\d{2}-\d{2}$/.test(String(s.acquired || "")) ? s.acquired : "",
    payoff: money(s.payoff),
    cashOut: money(s.cashOut),
    rehabDone: money(s.rehabDone),
    reserveMonths: Math.round(pctIn(s.reserveMonths, 0, 24, FLIP_DEFAULTS.reserveMonths)),
    contingencyPct: pctIn(s.contingencyPct, 0, 50, FLIP_DEFAULTS.contingencyPct),
    agentPct: legacySell != null ? legacySell : pctIn(s.agentPct, 0, 20, FLIP_DEFAULTS.agentPct),
    closePct: legacySell != null ? 0 : pctIn(s.closePct, 0, 20, FLIP_DEFAULTS.closePct),
    holdMonths: Number.isFinite(hold) && hold >= 1 && hold <= 60 ? hold : null,
    holdingMo: money(s.holdingMo),
    brokerPts: pctIn(s.brokerPts, 0, 10, null),
    exp,
    track: normalizeTrack(s.track),
    vesting: FLIP_VESTING.includes(s.vesting) ? s.vesting : "",
    entity: text(s.entity, 200),
    desc: text(s.desc),
    lender: typeof s.lender === "string" ? s.lender.slice(0, 40) : "",
    interestOn: s.interestOn === "drawn" ? "drawn" : "full",
    drawFee: money(s.drawFee),
    drawCount: Math.round(pctIn(s.drawCount, 1, 10, FLIP_DEFAULTS.drawCount)),
    rehabMonths: Number.isFinite(Math.round(Number(s.rehabMonths))) && Math.round(Number(s.rehabMonths)) >= 1 && Math.round(Number(s.rehabMonths)) <= 36 ? Math.round(Number(s.rehabMonths)) : null,
    condition: FLIP_CONDITIONS.some((c) => c.value === s.condition) ? s.condition : "",
    stalled: s.stalled === true,
    sow,
  };
}

/** Purchase to sale, months. */
export const flipHold = (f) => f.holdMonths || f.months;
/** The month the rehab is done by (blank: three months before the sale). */
export const flipRehabMonths = (f) => f.rehabMonths || Math.max(1, flipHold(f) - 3);

/** The draws for this deal: the lender's share of each, and when it funds. */
export function flipSchedule({ sizing, flip }) {
  if (!sizing) return [];
  const f = normalizeFlip(flip);
  return flipDraws({ sow: f.sow, rehab: sizing.rehab, fundPct: f.rehabFundPct, rehabMonths: flipRehabMonths(f), count: f.drawCount });
}

/**
 * How big the loan can be, what was asked for, and how it splits.
 * `price` is the purchase price, or on a refinance the as-is value.
 * `rate` (optional) sizes the interest reserve.
 * Returns null until there is a price, a rehab budget and an ARV.
 */
export function flipSizing({ price, flip, state, rate = 0 }) {
  const f = normalizeFlip(flip);
  const refi = f.txn === "refi";
  const P = Number(price) || 0;
  const R = f.rehab;
  const A = f.arv;
  if (!(P > 0) || !(R > 0) || !(A > 0)) return null;
  const arvPct = f.arvPct ?? defaultArvPct(state);
  const lenderRehab = (R * f.rehabFundPct) / 100;
  // A refinance's cost is what went in (price paid + rehab done) plus what's left.
  const cost = refi ? (f.origPrice > 0 ? f.origPrice : P) + (f.rehabDone || 0) + R : P + R;
  const asIsBase = refi ? P : f.asIs > 0 ? Math.min(f.asIs, P) : P;
  const asIsPct = refi ? f.refiAsIsPct : f.asIsPct;
  const tests = [
    { key: "ltc", label: `${f.ltcPct}% of cost`, basis: cost, pct: f.ltcPct, max: (cost * f.ltcPct) / 100 },
    { key: "arv", label: `${arvPct}% of ARV`, basis: A, pct: arvPct, max: (A * arvPct) / 100 },
    { key: "asis", label: `${asIsPct}% as-is + rehab`, basis: asIsBase, pct: asIsPct, max: (asIsBase * asIsPct) / 100 + lenderRehab },
  ];
  const max = Math.min(...tests.map((t) => t.max));
  const binding = tests.find((t) => t.max === max).key;
  const payoff = refi ? f.payoff || 0 : 0;
  // What the investor asked for.
  const request = refi
    ? (f.cashOut != null ? payoff + f.cashOut + lenderRehab : null)
    : f.downReq != null ? P * (1 - f.downReq / 100) + lenderRehab
    : f.loanReq > 0 ? f.loanReq : null;
  const asked = request != null;
  const loan = Math.max(0, asked ? Math.min(request, max) : max);
  const holdback = Math.min(lenderRehab, loan);
  const base = loan - holdback; // funds at closing: the purchase, or the payoff + cash out
  const down = refi ? 0 : Math.max(0, P - base);
  const cashOut = refi ? base - payoff : 0;
  const monthly = (loan * (Number(rate) || 0)) / 100 / 12;
  const irHeld = monthly * f.irMonths;
  return {
    txn: f.txn, refi,
    price: P, rehab: R, arv: A, asIsBase, cost, arvPct, tests, max, binding,
    loan, holdback, advance: base, base, down, payoff, cashOut,
    lenderRehab: holdback, borrowerRehab: R - holdback,
    irMonths: f.irMonths, irHeld,
    // What the engine adds to its cash to close beyond the down payment: the
    // reserve the lender holds, and on a refinance the cash coming back.
    cashAdj: irHeld - (refi ? cashOut : 0),
    downPct: refi ? 0 : (down / P) * 100,
    request,
    // A request over the max is cut back to it; the pillar says so.
    overMax: asked && request > max + 0.5,
    short: asked && request > max + 0.5 ? request - max : 0,
    room: max - loan,
    asked,
    ltv: base / P,
    ltc: loan / cost,
    arvLtv: loan / A,
    ltcArv: cost / A,
    minArv: loan / (arvPct / 100),
    asIsLtv: base / asIsBase,
    judicial: isJudicialState(state),
  };
}

/** Interest-only on the whole loan, from closing. */
export function flipInterest({ loan, rate, months }) {
  const monthly = ((Number(loan) || 0) * (Number(rate) || 0)) / 100 / 12;
  return { monthly, carried: monthly * (Number(months) || 0) };
}

/**
 * What the investor needs in the bank: cash to close (down payment, closing
 * costs, prepaids, the interest reserve, less credits and any cash out: the
 * Blueprint's own figure), plus the lender's months of interest (less the
 * months the reserve already covers), the rehab contingency and the rehab the
 * lender doesn't fund.
 */
export function flipCash({ sizing, flip, monthlyInterest, cashToClose }) {
  if (!sizing) return null;
  const f = normalizeFlip(flip);
  const reserve = (Number(monthlyInterest) || 0) * Math.max(0, f.reserveMonths - f.irMonths);
  const contingency = (sizing.rehab * f.contingencyPct) / 100;
  const ownRehab = sizing.borrowerRehab || 0;
  const close = Number(cashToClose) || 0;
  return { cashToClose: close, reserve, contingency, ownRehab, total: Math.max(0, close) + reserve + contingency + ownRehab };
}

/**
 * Sell at the ARV after the hold period. The investor's cash is what went in
 * at closing (less the interest reserve, which is counted as interest) and the
 * rehab they paid themselves; on a refinance it is what they paid before,
 * less the cash coming back now.
 */
export function flipExit({ sizing, flip, monthlyInterest, cashToClose }) {
  if (!sizing) return null;
  const f = normalizeFlip(flip);
  const hold = flipHold(f);
  const draws = flipSchedule({ sizing, flip: f });
  const drawFees = (f.drawFee || 0) * draws.length;
  const agent = (sizing.arv * f.agentPct) / 100;
  const closing = (sizing.arv * f.closePct) / 100;
  const sellCosts = agent + closing;
  // Interest on money drawn only: the advance from closing, each draw from
  // its month. Otherwise the whole loan for the whole hold.
  const rateYr = sizing.loan > 0 ? ((Number(monthlyInterest) || 0) * 12 * 100) / sizing.loan : 0;
  const drawn = f.interestOn === "drawn" && draws.length
    ? drawnInterest({ base: sizing.base, draws, rate: rateYr, months: hold })
    : null;
  const interest = drawn ? drawn.carried : (Number(monthlyInterest) || 0) * hold;
  const holding = (f.holdingMo || 0) * hold;
  const close = (Number(cashToClose) || 0) - (sizing.irHeld || 0);
  const before = sizing.refi ? (f.origPrice > 0 ? f.origPrice : sizing.price) + (f.rehabDone || 0) - sizing.payoff : 0;
  const cashIn = before + close + (sizing.borrowerRehab || 0);
  const profit = sizing.arv - sellCosts - sizing.loan - interest - holding - drawFees - cashIn;
  const invested = cashIn + interest + holding + drawFees;
  return {
    sale: sizing.arv, agent, closing, sellCosts, payoff: sizing.loan, hold, interest, holding, cashIn, profit,
    drawn: !!drawn, firstMonth: drawn ? drawn.first : Number(monthlyInterest) || 0,
    draws, drawFees, fullInterest: (Number(monthlyInterest) || 0) * hold,
    returnOnCash: invested > 0 ? profit / invested : null,
  };
}

/** The Leverage pillar: the loan sits inside every limit. */
export function flipPillar(sizing, { fmt }) {
  if (!sizing) {
    return {
      ok: null, label: "Leverage", fullLabel: "Fix & Flip Leverage",
      sub: "Add rehab + ARV", value: "Leverage",
      detail: "A fix-and-flip loan is sized on the deal, not on income. Enter the rehab budget and after-repair value in the Flip Deal tab or the workup.",
      action: "Open the workup",
    };
  }
  const pct0 = (r) => `${Math.round(r * 100)}%`;
  const bind = sizing.tests.find((t) => t.key === sizing.binding);
  return {
    ok: !sizing.overMax,
    label: "Leverage", fullLabel: "Fix & Flip Leverage",
    sub: `${pct0(sizing.ltc)} LTC · ${pct0(sizing.arvLtv)} ARV`,
    value: `${pct0(sizing.ltc)} LTC`,
    detail: sizing.overMax
      ? `The loan asked for is over the max by ${fmt(sizing.short)}. ${bind.label} caps it at ${fmt(sizing.max)}.`
      : `Loan ${fmt(sizing.loan)}: ${pct0(sizing.ltc)} of cost, ${pct0(sizing.arvLtv)} of ARV. ${bind.label} sets the max. No income or DTI used.`,
    action: "Open the workup",
  };
}

/** One track-record row's profit (sold − bought − rehab), or null. */
export function trackProfit(r) {
  if (!(r && r.sold > 0 && r.purchase > 0)) return null;
  return r.sold - r.purchase - (r.rehab || 0);
}
