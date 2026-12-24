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

/**
 * The new loan, split into its base and its fee.
 *   need         what the loan has to pay off (and any cash out)
 *   total        a loan amount typed by hand: the fee is inside it
 *   typedVaFee   a VA fee typed by hand (0 = none)
 *   capAt80Of    home value: a conventional loan that only passes 80% of it
 *                through the payoff's interest and fees stops there
 *   principal    the old loan's principal at closing, for that test
 * → { program, rate, base, fee, refund, loan, capShort }
 */
export function refiNewLoan({ need, total = 0, loanType, currentType, purpose, vaUsage, typedVaFee = 0, originalAmount, closed, newClosing, capAt80Of = 0, principal = 0 }) {
  const program = refiProgramOf({ loanType, currentType, purpose });
  const rate = refiUpfrontRate({ loanType, currentType, purpose, vaUsage });
  const typed = loanType === "VA" ? n(typedVaFee) : 0;
  const refund = loanType === "FHA" && currentType === "FHA" ? ufmipRefund({ originalAmount, closed, newClosing }) : 0;
  if (n(total) > 0) {
    const base = typed > 0 ? Math.max(0, total - typed) : total / (1 + rate);
    return { program, rate, base, fee: total - base, refund, loan: total, capShort: 0 };
  }
  let base = Math.max(0, n(need) - refund), capShort = 0;
  if (capAt80Of > 0 && loanType === "Conventional") {
    const cap = Math.floor(capAt80Of * 0.8 + 1e-6);
    if (base > cap && n(principal) <= cap) { capShort = base - cap; base = cap; }
  }
  const fee = base > 0 ? (typed > 0 ? typed : base * rate) : 0;
  return { program, rate, base, fee, refund, loan: base + fee, capShort };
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
  ];
}

/** The highest LTV a rate and term or cash-out refinance allows here; null = the program has no limit. */
export function refiMaxLtv({ loanType, currentType, purpose }) {
  if (refiProgramOf({ loanType, currentType, purpose })) return null;
  return purpose === "Cash-Out" ? 0.80 : 0.95;
}

/** A closed loan's first payment: the 1st of the second month after closing. */
export function firstPaymentDate(closed) {
  const d = dayFrom(closed);
  return d ? new Date(d.getFullYear(), d.getMonth() + 2, 1) : null;
}

/**
 * The first day an IRRRL or an FHA streamline can close: 210 days after the
 * first payment was due, with six payments made. "" when no such rule applies
 * or the closing day is not known.
 */
export function refiEligibleFrom({ loanType, currentType, purpose = "Rate/Term", closed }) {
  if (!refiProgramOf({ loanType, currentType, purpose })) return "";
  const first = firstPaymentDate(closed);
  if (!first) return "";
  const days = new Date(first.getFullYear(), first.getMonth(), first.getDate() + 210);
  const sixth = new Date(first.getFullYear(), first.getMonth() + 5, 1);
  return ymd(days > sixth ? days : sixth);
}
