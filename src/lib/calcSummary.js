// src/lib/calcSummary.js
//
// The lightweight calc_summary stored beside state_data on every scenario
// row — what Ops's pipeline and the borrower picker read without running the
// engine. ONE builder for every save path (LO save, live-sync flush, self-serve
// cloud save): before 2026-09-28 there were three, the sync one wrote no
// income at all, and the LO one read income fields that don't exist, so what
// Ops showed depended on which save ran last.

import { calcPI, calcBalance } from "./finance.js";
import { quickIncomeMonthly } from "./compareMetrics.js";

export const VARIABLE_PAY_TYPES = ["Hourly", "Overtime", "Bonus", "Commission", "Self-Employment", "RSU"];

const EXCLUDED_PAYOFFS = new Set(["Yes - at Escrow", "Yes - POC", "Omit"]);

/**
 * A refinance's new loan read off the saved state alone, for the savers that
 * have no engine running: the statement's or the typed amount, else what the
 * new loan pays off plus the cash taken out. The app passes the engine's own
 * figure instead (it adds the interest due on the payoff).
 */
export function refiLoanFromState(state = {}, now = new Date()) {
  const n = (v) => Number(v) || 0;
  if (n(state.refiNewLoanAmtOverride) > 0) return n(state.refiNewLoanAmtOverride);
  let bal = n(state.refiCurrentBalance);
  if (!(bal > 0) && n(state.refiOriginalAmount) > 0 && state.refiClosedDate) {
    const d = new Date(state.refiClosedDate + "T00:00:00");
    // The first payment comes the month after next, so a month less has been paid.
    if (!isNaN(d)) bal = calcBalance(n(state.refiOriginalAmount), n(state.refiCurrentRate), n(state.refiOriginalTerm) || 30,
      Math.max(0, (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth() - 1));
  }
  const paidOff = (on, b, plan) => (on && plan === "payoff" ? n(b) : 0);
  return bal + (state.refiPurpose === "Cash-Out" ? n(state.refiCashOut) : 0)
    + paidOff(state.refiSecondLien, state.refiSecondBalance, state.refiSecondPlan)
    + paidOff(state.refiThirdLien, state.refiThirdBalance, state.refiThirdPlan);
}

/**
 * `refi` is what the running engine worked out for a refinance:
 * { loanAmount, monthlyPI, ltv (a fraction) }. Purchases never read it.
 */
export function buildCalcSummary(state = {}, refi = null) {
  if (state.isRefi === true) return refiSummary(state, refi);
  const salesPrice = Number(state.salesPrice) || 0;
  const downPct = Number(state.downPct) || 0;
  const rate = Number(state.rate) || 0;
  const term = Number(state.term) || 30;
  const loanType = state.loanType || "Conventional";
  const dp = salesPrice * downPct / 100;
  const baseLoan = salesPrice - dp;
  const ltv = salesPrice > 0 ? baseLoan / salesPrice : 0;
  const fhaUp = loanType === "FHA" ? baseLoan * 0.0175 : 0;
  const loan = baseLoan + fhaUp;
  return {
    salesPrice,
    downPayment: dp,
    downPct,
    loanAmount: loan,
    rate,
    term,
    loanType,
    ltv: Math.round(ltv * 10000) / 100,
    monthlyPI: Math.round(loan > 0 && term > 0 ? calcPI(loan, rate, term) : 0),
    ...aboutThem(state),
  };
}

/**
 * A refinance has no down payment: the loan is the new one, against the home's
 * value. Until 2026-12-23 it was written like a purchase, so the saved loan
 * was the home's whole value at 100% LTV.
 */
function refiSummary(state, refi) {
  const value = Number(state.refiHomeValue) || Number(state.salesPrice) || 0;
  const rate = Number(state.rate) || 0;
  const term = Number(state.term) || 30;
  const loan = refi && Number(refi.loanAmount) > 0 ? Number(refi.loanAmount) : refiLoanFromState(state);
  const pi = refi && Number(refi.monthlyPI) > 0 ? Number(refi.monthlyPI) : loan > 0 ? calcPI(loan, rate, term) : 0;
  const ltv = refi && Number(refi.ltv) > 0 ? Number(refi.ltv) : value > 0 ? loan / value : 0;
  return {
    isRefi: true,
    salesPrice: value,
    downPayment: 0,
    downPct: 0,
    loanAmount: Math.round(loan * 100) / 100,
    rate,
    term,
    loanType: state.loanType || "Conventional",
    ltv: Math.round(ltv * 10000) / 100,
    monthlyPI: Math.round(pi),
    ...aboutThem(state),
  };
}

function aboutThem(state) {
  const monthlyInc = quickIncomeMonthly(state.incomes, VARIABLE_PAY_TYPES)
    + (Number(state.otherIncome) || 0) + (Number(state.otherIncome2) || 0);
  const debts = Array.isArray(state.debts) ? state.debts : [];
  const monthlyDebts = debts
    .filter(d => !EXCLUDED_PAYOFFS.has(d.payoff))
    .reduce((s, d) => s + (Number(d.monthly) || 0), 0);
  return {
    monthlyIncome: Math.round(monthlyInc),
    monthlyDebts: Math.round(monthlyDebts),
    creditScore: Number(state.creditScore) || 0,
    loanPurpose: state.loanPurpose,
    city: state.city,
    propertyState: state.propertyState,
    borrowerName: state.borrowerName,
  };
}
