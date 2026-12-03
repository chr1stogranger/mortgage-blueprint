// ─── Fix & Flip: the math behind the loan type (Chris 2026-12-03) ────────────
// A short-term, interest-only loan for an investor who buys a home, renovates
// it and sells (or refinances into a DSCR loan). Pure helpers; the Side Notes
// "Fix & Flip workup" card, the Overview, the payment and the Leverage pillar
// all read them, so the figures can't disagree.
//
// How the lenders in Chris's inbox size it (LendSure, Park Place, Nextres,
// Stonecrest), and what this file does:
//   • The loan is the LOWEST of three limits: a percent of total cost
//     (purchase + rehab, "LTC"), a percent of the after-repair value ("ARV"),
//     and the as-is limit: the money at closing can't pass a percent of the
//     purchase price (or the as-is value when it is lower), plus the rehab.
//   • Two pieces of money: the rehab budget is held back and paid out in
//     draws; the rest of the loan funds at closing (the "initial advance").
//     Down payment = price − initial advance.
//   • Interest-only, on the whole loan from day one (Park Place and most
//     others: "Dutch" interest). Lenders that charge only on money drawn come
//     with the draw schedule (Phase 2).
//   • Assets needed = cash to close + months of interest in reserve + a rehab
//     contingency.
//
// Checked against Park Place's term sheet for 45 Cerritos Ave (Sept 2024) to
// the cent: see flip.test.js.
//
// Nothing here invents a deal figure: with no rehab budget or ARV there is no
// sizing at all. The limit percents start at common market terms (80% of
// cost; 70% of ARV, 65% where foreclosure goes through the courts; 90% as-is)
// and every one can be changed on the card.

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

/** What a scenario stores under `flip`. Deal figures start blank. */
export const FLIP_DEFAULTS = Object.freeze({
  rehab: null,         // rehab budget, $
  arv: null,           // after-repair value, $
  asIs: null,          // as-is value, $ (blank: the purchase price)
  months: 12,          // loan term, months
  ltcPct: 80,          // max loan, % of purchase + rehab
  arvPct: null,        // max loan, % of ARV (blank: 70, or 65 in a judicial state)
  asIsPct: 90,         // max money at closing, % of the lower of price and as-is
  loanReq: null,       // a smaller loan the investor asked for, $ (blank: the max)
  reserveMonths: 6,    // months of interest the lender wants in the bank
  contingencyPct: 10,  // % of the rehab budget the lender wants in the bank
  sellPct: 6,          // selling costs at the exit, % of ARV (commission + closing)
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

/** Whatever was saved (or nothing) → a complete, safe flip object. */
export function normalizeFlip(v) {
  const s = v && typeof v === "object" ? v : {};
  const months = Math.round(Number(s.months));
  return {
    rehab: money(s.rehab),
    arv: money(s.arv),
    asIs: money(s.asIs),
    months: Number.isFinite(months) && months >= 1 && months <= 36 ? months : FLIP_DEFAULTS.months,
    ltcPct: pctIn(s.ltcPct, 1, 100, FLIP_DEFAULTS.ltcPct),
    arvPct: pctIn(s.arvPct, 1, 100, null),
    asIsPct: pctIn(s.asIsPct, 1, 100, FLIP_DEFAULTS.asIsPct),
    loanReq: money(s.loanReq) || null,
    reserveMonths: Math.round(pctIn(s.reserveMonths, 0, 24, FLIP_DEFAULTS.reserveMonths)),
    contingencyPct: pctIn(s.contingencyPct, 0, 50, FLIP_DEFAULTS.contingencyPct),
    sellPct: pctIn(s.sellPct, 0, 20, FLIP_DEFAULTS.sellPct),
  };
}

/**
 * How big the loan can be, and how it splits.
 * Returns null until there is a price, a rehab budget and an ARV.
 */
export function flipSizing({ price, flip, state }) {
  const f = normalizeFlip(flip);
  const P = Number(price) || 0;
  const R = f.rehab;
  const A = f.arv;
  if (!(P > 0) || !(R > 0) || !(A > 0)) return null;
  const arvPct = f.arvPct ?? defaultArvPct(state);
  const asIsBase = f.asIs > 0 ? Math.min(f.asIs, P) : P;
  const cost = P + R;
  const tests = [
    { key: "ltc", label: `${f.ltcPct}% of cost`, basis: cost, pct: f.ltcPct, max: (cost * f.ltcPct) / 100 },
    { key: "arv", label: `${arvPct}% of ARV`, basis: A, pct: arvPct, max: (A * arvPct) / 100 },
    { key: "asis", label: `${f.asIsPct}% as-is + rehab`, basis: asIsBase, pct: f.asIsPct, max: (asIsBase * f.asIsPct) / 100 + R },
  ];
  const max = Math.min(...tests.map((t) => t.max));
  const binding = tests.find((t) => t.max === max).key;
  const asked = f.loanReq > 0;
  const loan = asked ? Math.min(f.loanReq, max) : max;
  const holdback = Math.min(R, loan);
  const advance = loan - holdback;
  const down = Math.max(0, P - advance);
  return {
    price: P, rehab: R, arv: A, asIsBase, cost, arvPct, tests, max, binding,
    loan, holdback, advance, down,
    downPct: (down / P) * 100,
    // A request over the max is cut back to it; the pillar says so.
    overMax: asked && f.loanReq > max + 0.5,
    asked,
    ltc: loan / cost,
    arvLtv: loan / A,
    asIsLtv: advance / asIsBase,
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
 * costs, prepaids, less credits: the Blueprint's own figure), plus the
 * lender's interest reserve and rehab contingency.
 */
export function flipCash({ sizing, flip, monthlyInterest, cashToClose }) {
  if (!sizing) return null;
  const f = normalizeFlip(flip);
  const reserve = (Number(monthlyInterest) || 0) * f.reserveMonths;
  const contingency = (sizing.rehab * f.contingencyPct) / 100;
  const close = Number(cashToClose) || 0;
  return { cashToClose: close, reserve, contingency, total: close + reserve + contingency };
}

/** Sell at the ARV when the loan comes due. */
export function flipExit({ sizing, flip, interestCarried, cashToClose }) {
  if (!sizing) return null;
  const f = normalizeFlip(flip);
  const sellCosts = (sizing.arv * f.sellPct) / 100;
  const interest = Number(interestCarried) || 0;
  const cashIn = Number(cashToClose) || 0;
  const profit = sizing.arv - sellCosts - sizing.loan - interest - cashIn;
  const invested = cashIn + interest;
  return { sale: sizing.arv, sellCosts, payoff: sizing.loan, interest, cashIn, profit, returnOnCash: invested > 0 ? profit / invested : null };
}

/** The Leverage pillar: the loan sits inside every limit. */
export function flipPillar(sizing, { fmt }) {
  if (!sizing) {
    return {
      ok: null, label: "Leverage", fullLabel: "Fix & Flip Leverage",
      sub: "Add rehab + ARV", value: "Leverage",
      detail: "A fix-and-flip loan is sized on the deal, not on income. Enter the rehab budget and after-repair value in the Fix & Flip workup.",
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
      ? `The loan asked for is over the max. ${bind.label} caps it at ${fmt(sizing.max)}.`
      : `Loan ${fmt(sizing.loan)}: ${pct0(sizing.ltc)} of cost, ${pct0(sizing.arvLtv)} of ARV. ${bind.label} sets the max. No income or DTI used.`,
    action: "Open the workup",
  };
}
