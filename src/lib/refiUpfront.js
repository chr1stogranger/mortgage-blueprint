// src/lib/refiUpfront.js
//
// The upfront government fee on a REFINANCE, in one place: how much it is, what
// base loan it sits on and what an FHA borrower gets back. The engine, Compare's
// estimate and the prebuilt refinances all read this. The purchase rates stay
// where they are (vaFundingFeeRate in finance.js, financedFeesOf in miRate.js).
//
// The new loan amount is always the TOTAL: base loan + financed fee.
//
// Not modeled: FHA's own cap on a streamline (the old loan's principal, with
// the payoff fee paid in cash), and annual MIP rates for loans endorsed before
// June 2009.

import { vaFundingFeeRate } from "./finance.js";
import { refiOccupancyOf } from "./occupancy.js";

export const FHA_UPFRONT_RATE = 0.0175;
export const USDA_UPFRONT_RATE = 0.01;
/** VA to VA, rate and term (IRRRL): the same for a first or a later use. */
export const VA_IRRRL_RATE = 0.005;

// Share of the OLD loan's upfront premium FHA credits when it is refinanced into
// a new FHA loan, by month since the old one closed. Nothing after month 36.
// HUD Mortgagee Letter 2005-03 (loans closed on or after December 8, 2004).
export const UFMIP_REFUND_PCT = [
  80, 78, 76, 74, 72, 70, 68, 66, 64, 62, 60, 58, // year 1
  56, 54, 52, 50, 48, 46, 44, 42, 40, 38, 36, 34, // year 2
  32, 30, 28, 26, 24, 22, 20, 18, 16, 14, 12, 10, // year 3
];

const n = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const pad = (v) => String(v).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayFrom = (v) => {
  if (v instanceof Date) return Number.isNaN(+v) ? null : new Date(v.getFullYear(), v.getMonth(), v.getDate());
  const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

/**
 * "irrrl" (VA to VA, rate and term), "streamline" (FHA to FHA, rate and term),
 * or "" for every other refinance.
 */
export function refiProgramOf({ loanType, currentType, purpose }) {
  if (purpose === "Cash-Out" || loanType !== currentType) return "";
  return loanType === "VA" ? "irrrl" : loanType === "FHA" ? "streamline" : "";
}

/** Months since the old loan closed, a part of a month counted as one (the smaller refund). */
export function monthsSinceClosing(closed, newClosing) {
  const a = dayFrom(closed), b = dayFrom(newClosing);
  if (!a || !b || b < a) return 0;
  const whole = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  return Math.max(1, whole + (b.getDate() > a.getDate() ? 1 : 0));
}

/** What FHA credits from the old loan's upfront premium. `originalAmount` is the old note, premium included. */
export function ufmipRefund({ originalAmount, closed, newClosing }) {
  const m = monthsSinceClosing(closed, newClosing);
  if (!(m >= 1 && m <= UFMIP_REFUND_PCT.length) || !(n(originalAmount) > 0)) return 0;
  const paid = n(originalAmount) - n(originalAmount) / (1 + FHA_UPFRONT_RATE);
  return Math.round(paid * UFMIP_REFUND_PCT[m - 1]) / 100;
}

/** The refinance's upfront fee as a share of its base loan. */
export function refiUpfrontRate({ loanType, currentType, purpose, vaUsage }) {
  if (loanType === "FHA") return FHA_UPFRONT_RATE;
  if (loanType === "USDA") return USDA_UPFRONT_RATE;
  if (loanType !== "VA" || vaUsage === "Disabled") return 0;
  // A VA refinance has no down payment, so no lower tier.
  return refiProgramOf({ loanType, currentType, purpose }) === "irrrl" ? VA_IRRRL_RATE : vaFundingFeeRate(vaUsage, 0);
}

/** Where conventional mortgage insurance changes price, as shares of the home's value. */
export const MI_STEPS = [0.80, 0.85, 0.90, 0.95, 0.97];
/** The step an LTV sits in: 0.873 → 0.90. 0 when it is unknown or over the last one. */
export const miTier = (ltv) => (n(ltv) > 0 ? MI_STEPS.find((s) => ltv <= s + 1e-9) || 0 : 0);
/** Holding a loan at its step may ask for this much of the old balance in cash, never more. */
export const HOLD_MAX_SHARE = 0.015;

/**
 * The new loan, split into its base and its fee.
 *   need         what the loan has to pay off (and any cash out)
 *   total        a loan amount typed by hand: the fee is inside it
 *   typedVaFee   a VA fee typed by hand (0 = none)
 *   holdTierOf   home value (0 = off): a conventional rate and term loan that
 *                only passes a mortgage insurance step through the payoff's
 *                interest and fees stops at the step the old loan closed in
 *   principal    the old loan's principal at closing, for that test
 *   currentMI    the old loan's monthly insurance
 * → { program, rate, base, fee, refund, loan, capShort, capLtv, capOver }
 *   capShort is the part brought in cash and capLtv the step (90); capOver is
 *   what it would have taken when that is too much to ask (HOLD_MAX_SHARE).
 */
export function refiNewLoan({ need, total = 0, loanType, currentType, purpose, vaUsage, typedVaFee = 0, originalAmount, closed, newClosing, holdTierOf = 0, principal = 0, currentMI = 0 }) {
  const program = refiProgramOf({ loanType, currentType, purpose });
  const rate = refiUpfrontRate({ loanType, currentType, purpose, vaUsage });
  const typed = loanType === "VA" ? n(typedVaFee) : 0;
  const refund = loanType === "FHA" && currentType === "FHA" ? ufmipRefund({ originalAmount, closed, newClosing }) : 0;
  if (n(total) > 0) {
    const base = typed > 0 ? Math.max(0, total - typed) : total / (1 + rate);
    return { program, rate, base, fee: total - base, refund, loan: total, capShort: 0, capLtv: 0, capOver: 0 };
  }
  let base = Math.max(0, n(need) - refund), capShort = 0, capLtv = 0, capOver = 0;
  if (holdTierOf > 0 && loanType === "Conventional" && purpose !== "Cash-Out") {
    const owed = n(principal), at = (s) => Math.floor(holdTierOf * s + 1e-6);
    // No insurance today: 80% is the step, whatever it closed at. A loan that
    // closed under 80% and pays insurance anyway is not ours to explain.
    const insured = n(currentMI) > 0, closedIn = miTier(n(originalAmount) / holdTierOf);
    const step = !insured && owed <= at(0.8) ? 0.8 : closedIn > 0.8 ? closedIn : 0;
    const short = step > 0 && owed <= at(step) ? base - at(step) : 0;
    if (short > 0 && short <= owed * HOLD_MAX_SHARE) { capShort = short; capLtv = Math.round(step * 100); base = at(step); }
    else if (short > 0) capOver = short;
  }
  const fee = base > 0 ? (typed > 0 ? typed : base * rate) : 0;
  return { program, rate, base, fee, refund, loan: base + fee, capShort, capLtv, capOver };
}

/**
 * The rows that carry the financed fee through a refinance's cash to close,
 * for every card, popup, export and PDF that lists it: [label, signed amount].
 * Off the engine's own figures; none on a settlement statement, whose lines
 * already hold them.
 */
export function refiFeeRows(calc = {}) {
  const fee = n(calc.refiNetUpfrontFee), back = n(calc.refiNetUpfrontRefund);
  const name = n(calc.vaFundingFee) > 0 ? "VA Funding Fee" : n(calc.fhaUp) > 0 ? "FHA Upfront MIP" : "USDA Guarantee Fee";
  return [
    ...(fee >= 0.5 ? [[`${name} (financed)`, -fee]] : []),
    ...(back >= 0.5 ? [["Old FHA Upfront MIP Refund", back]] : []),
    // Paid off at the table and not rolled into the new loan (a car loan on a rate and term).
    ...(n(calc.refiNetDebts) >= 0.5 ? [[REFI_DEBTS_ROW, -n(calc.refiNetDebts)]] : []),
  ];
}
/**
 * What the borrower brings so the new loan stays at its insurance step, for every
 * place that lists a refinance's cash to close: { label, amount }, or null. It
 * explains the gap between the payoff and the new loan, which those two rows
 * already hold: print it as a note under the payoff, never add it in.
 */
export function refiHeld(calc = {}) {
  const amount = n(calc.refiCapShort), ltv = n(calc.refiCapLtv);
  if (amount < 0.5 || calc.settledOn) return null;
  return { amount, label: ltv === 80 ? "Brought in to stay at 80% and avoid mortgage insurance" : `Brought in to keep the loan at ${ltv}% LTV` };
}
export const REFI_DEBTS_ROW = "Debts Paid at Closing";

/**
 * A refinance's closing table: [label, signed amount] rows that add up to
 * `total` (above zero = cash to the borrower), the engine's refiEstCashOut. On
 * a settlement statement the money escrow holds is left out of both and handed
 * back as `received` (null on an estimate). `held` is a note, not a row (refiHeld).
 */
export function refiCashTable(calc = {}) {
  const received = calc.settledOn ? n(calc.fundsIn) : null;
  return {
    received, held: refiHeld(calc), total: n(calc.refiEstCashOut) - (received || 0),
    rows: [
      ["New Loan", n(calc.refiNetNewLoan)],
      ...refiFeeRows(calc),
      ["Old Loan Payoff", -n(calc.refiNetPayoff)],
      ["Closing Costs", -n(calc.refiNetClosingCosts)],
      ["Prepaid Expenses", -n(calc.refiNetPrepaids)],
      ["Credits to Borrower", n(calc.refiNetCredits) - (received || 0)],
    ],
  };
}

/** The highest LTV a rate and term or cash-out refinance allows here; null = the program has no limit. A second home and a rental stop at Fannie Mae's own limits. */
export function refiMaxLtv({ loanType, currentType, purpose, loanPurpose, units = 1 }) {
  if (refiProgramOf({ loanType, currentType, purpose })) return null;
  const home = refiOccupancyOf(loanPurpose);
  if (home !== "primary") return purpose !== "Cash-Out" ? (home === "second" ? 0.90 : 0.75) : home === "investment" && units > 1 ? 0.70 : 0.75;
  return purpose === "Cash-Out" ? 0.80 : 0.95;
}

/**
 * The first payment (YYYYMMDD) when the closing statement shows it came a month
 * early, else 0. A loan closed in the first days of a month can be given its
 * interest back to the 1st (a credit, `interest` below zero) or be charged none:
 * the first payment is then the 1st of the NEXT month. null = the statement is
 * silent. A credit on a closing late in the month is money that went out the
 * month after, so the usual date is already right.
 */
export function earlyFirstPayment(closed, interest) {
  const d = dayFrom(closed);
  if (!d || typeof interest !== "number" || !(interest < 0 ? d.getDate() <= 15 : interest === 0 && d.getDate() <= 5)) return 0;
  const f = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return f.getFullYear() * 10000 + (f.getMonth() + 1) * 100 + 1;
}

/**
 * Months skipped between closing and the first payment: 1, or 0 when `early`
 * (earlyFirstPayment) is the 1st of the month after THIS closing day. Move the
 * closing date and it no longer is, so the usual month is back.
 */
export function firstPaymentLag(closed, early = 0) {
  const d = dayFrom(closed), f = d && new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return f && n(early) === f.getFullYear() * 10000 + (f.getMonth() + 1) * 100 + 1 ? 0 : 1;
}

/** A closed loan's first payment: the 1st of the second month after closing, or of the next when its statement says so. */
export function firstPaymentDate(closed, early = 0) {
  const d = dayFrom(closed);
  return d ? new Date(d.getFullYear(), d.getMonth() + 1 + firstPaymentLag(closed, early), 1) : null;
}

/** Payments due on a closed loan up to and including `today`. */
export function paymentsMade(closed, early = 0, today = new Date()) {
  const f = firstPaymentDate(closed, early);
  return f ? Math.max(0, (today.getFullYear() - f.getFullYear()) * 12 + today.getMonth() - f.getMonth() + 1) : 0;
}

/**
 * The first day an IRRRL or an FHA streamline can close: 210 days after the
 * first payment was due, with six payments made. "" when no such rule applies
 * or the closing day is not known.
 */
export function refiEligibleFrom({ loanType, currentType, purpose = "Rate/Term", closed, early = 0 }) {
  if (!refiProgramOf({ loanType, currentType, purpose })) return "";
  const first = firstPaymentDate(closed, early);
  if (!first) return "";
  const days = new Date(first.getFullYear(), first.getMonth(), first.getDate() + 210);
  const sixth = new Date(first.getFullYear(), first.getMonth() + 5, 1);
  return ymd(days > sixth ? days : sixth);
}

/** That day in words, while it is still ahead. */
export function eligibleLine(calc = {}, today = new Date()) {
  const d = dayFrom(calc.refiEligibleFrom);
  if (!d || d <= today) return "";
  return `Earliest closing ${d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}: FHA and VA need 210 days and six payments.`;
}
