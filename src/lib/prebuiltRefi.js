// src/lib/prebuiltRefi.js
//
// A closed Arive file, restated as the loan being refinanced, with a new loan
// half a point under it and no mortgage statement (Chris 2026-12-24: "every
// closed loan, I want a refi scenario prebuilt"). One builder for both ways in:
// ?ariveRefi=<guid> (Refi Hunter) and the ?prebuild= batch.
//
// The result is a PARTIAL state. Lay it over the blank state and the refinance
// fee sheet; the app's engine works out the balance, payoff, loan and savings.

import { normalizeArivePrefill } from "./arivePrefill.js";
import { estimateCurrentMi } from "./refiHandoff.js";
import { defaultAnnualIns } from "./defaultAnnualIns.js";
import { getAutoTaxRate } from "../data/propertyTax.js";
import { fixedAssessmentEstimate } from "../data/caFixedAssessments.js";

export const REFI_RATE_DROP = 0.5; // points under the closed rate: a starting point, not a quote
export const CLOSED_NAME = "As closed";
export const REFI_NAME = "Refi at 0.5% lower";
/** What a client sees of the rows the batch makes: nothing, until Chris decides. */
export const PREBUILT_VISIBILITY = "hidden";

const n = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const cents = (v) => Math.round(n(v) * 100) / 100;
const pad = (v) => String(v).padStart(2, "0");
const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isoDay = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? String(v).slice(0, 10) : "");
const UPFRONT_FEE = ["FHA", "VA", "USDA"];
const KNOWN_TYPES = ["Conventional", "FHA", "VA", "USDA", "Jumbo", "Non-QM"];

/**
 * The note the client signed. FHA, VA and USDA finance an upfront fee into it,
 * so theirs is the file's TOTAL loan amount; a total far over the base is
 * something else (a second loan) and is not used. Never rebuilt from the down
 * payment percent when the file has the amount: two decimals is $100 on a
 * $1,000,000 home.
 */
export function originalLoan(payload, loanType) {
  const pf = payload?.prefill || {}, loan = payload?.loan || {};
  const base = n(loan.base_loan_amount) || n(pf.refiCurrentBalance);
  const total = n(loan.total_loan_amount);
  const feeOk = UPFRONT_FEE.includes(loanType) && total > 0 && (!base || (total >= base && total <= base * 1.04));
  if (feeOk) return { amount: total, base: base || total };
  if (base > 0) return { amount: base, base };
  if (total > 0) return { amount: total, base: total };
  const derived = Math.round(n(pf.salesPrice) * (1 - n(pf.downPct) / 100));
  return { amount: derived, base: derived, derived: true };
}

/** Why a file gets no prebuilt refinance, or "". */
export function prebuildSkip(payload) {
  const t = `${payload?.loan?.mortgage_type || ""} ${payload?.loan?.purpose || ""} ${payload?.prefill?.loanType || ""}`;
  if (/heloc|home[\s_-]*equity|line[\s_-]*of[\s_-]*credit/i.test(t)) return "HELOC";
  if (/(second|2nd)[\s_-]*(mortgage|lien|trust)|subordinate|closed[\s_-]*end/i.test(t)) return "Second mortgage";
  if (/hecm|reverse/i.test(t)) return "Reverse mortgage";
  return "";
}

/** The home's city, state and yearly tax settings, set outright so nothing is left over from the last file open. */
export function homeState(pf, lookupZip) {
  const zip = String(pf.propertyZip || "");
  const hit = zip.length === 5 && lookupZip ? lookupZip(zip) : null;
  const city = hit?.city || pf.city || "";
  const propertyState = hit?.state || pf.propertyState || "";
  if (!city && !propertyState) return {};
  return {
    ...(city ? { city } : {}),
    ...(propertyState ? { propertyState } : {}),
    ...(hit?.county ? { propertyCounty: hit.county } : {}),
    taxBaseRateOverride: Number((getAutoTaxRate(propertyState, city) * 100).toFixed(4)),
    fixedAssessments: fixedAssessmentEstimate(propertyState === "California" ? city : null),
    fixedAssessmentsAuto: true,
  };
}

/**
 * blueprint-import payload → the prebuilt refinance (partial state).
 *   drop       points off the closed rate
 *   today      the day it is built; the new loan closes 30 days later
 *   lookupZip  the app's ZIP table, so the city matches what the ZIP will set
 */
export function prebuiltRefiState(payload, { drop = REFI_RATE_DROP, today = new Date(), lookupZip = null } = {}) {
  const p = normalizeArivePrefill(payload?.prefill);
  const loan = payload?.loan || {};
  const nonQm = /non[\s_-]*qm/i.test(`${loan.mortgage_type || ""} ${p.loanType || ""}`);
  const loanType = nonQm ? "Non-QM" : p.loanType || "Conventional";
  const currentRate = n(p.rate), term = n(p.term) || 30;
  const { amount, base } = originalLoan(payload, loanType);
  // No appraisal service here: what the home was bought or appraised for.
  const homeValue = n(p.isRefi ? p.refiHomeValue : p.salesPrice) || n(loan.property_value) || n(p.salesPrice) || n(p.refiHomeValue);
  const mi = estimateCurrentMi({ loanType, originalAmount: base, homeValue, creditScore: p.creditScore });

  // Questions the purchase answered that say nothing about today, the closed
  // loan's own figures, and answers restated below.
  const { firstTimeBuyer: _f, ownsProperties: _o, showInvestor: _i, hasSellProperty: _h, includeEscrow, escrowInsWaived, loanLock: _l, downPct: _d,
    refiNewEscrowTax: closedTax, refiNewEscrowIns: closedIns, refiCurrentBalance: _b, debts, ...rest } = p;
  const answered = typeof includeEscrow === "boolean";
  const taxIn = typeof closedTax === "boolean" ? closedTax : answered ? includeEscrow : true;
  const insIn = typeof closedIns === "boolean" ? closedIns : answered ? includeEscrow && !escrowInsWaived : true;
  const mustEscrow = loanType === "FHA" || loanType === "VA"; // the app's own rule for the new loan

  const home = homeState(p, lookupZip);
  const taxRate = home.taxBaseRateOverride ?? 0;
  const exemption = /invest|2nd|second/i.test(`${p.loanPurpose || ""} ${loan.occupancy || ""}`) ? 0 : 7000;
  const yearlyTax = homeValue > 0 && taxRate > 0 ? Math.round(Math.max(0, homeValue - exemption) * taxRate / 100 + home.fixedAssessments) : 0;
  const yearlyIns = homeValue > 0 ? defaultAnnualIns(homeValue, p.propType) : 0;

  const closing = isoDay(loan.closing_date);
  const closedDate = isoDay(loan.funded_date) || (closing && closing <= dayOf(today) ? closing : "");
  const close = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 30);
  // The policy renews on the anniversary of the closing month.
  const m = closedDate ? Number(closedDate.slice(5, 7)) : 0;
  const renews = m ? `${m > today.getMonth() + 1 ? today.getFullYear() : today.getFullYear() + 1}-${pad(m)}-01` : "";

  return {
    ...rest,
    ...home,
    // What was paid off when this loan closed is gone.
    ...(Array.isArray(debts) ? { debts: debts.filter((d) => !/^yes/i.test(String(d?.payoff || ""))) } : {}),
    isRefi: true,
    loanPurpose: "Refi Rate/Term",
    refiPurpose: "Rate/Term", // whatever the closed loan was
    refiCashOut: 0,
    // ── the closed loan, now the one being paid off ──
    refiCurrentLoanType: loanType === "Non-QM" ? "Conventional" : loanType,
    refiCurrentRateType: "Fixed",
    refiOriginalAmount: amount,
    refiOriginalTerm: term,
    refiCurrentRate: currentRate,
    refiCurrentMI: mi,
    refiCurrentMIEstimated: mi > 0,
    // With the closing day, the balance is worked out from the note and
    // labeled Estimate. Without it the app asks for the balance.
    ...(closedDate ? { refiClosedDate: closedDate, refiHasStatement: false } : {}),
    ...(renews ? { insEffectiveDate: renews } : {}),
    // Tax and insurance are our estimates, the same on both loans; which of
    // them were in the payment is the file's own answer.
    refiEscrowMode: "split",
    refiCurEscrowTax: taxIn,
    refiCurEscrowIns: insIn,
    refiNewEscrowTax: mustEscrow || taxIn,
    refiNewEscrowIns: mustEscrow || insIn,
    refiAnnualTax: yearlyTax,
    refiAnnualIns: yearlyIns,
    ...(yearlyIns > 0 ? { annualIns: yearlyIns } : {}),
    // ── the new loan ──
    salesPrice: homeValue, // the refinance flow labels this field "Home Value"
    refiHomeValue: homeValue,
    loanType,
    rate: Math.max(0, Number((currentRate - drop).toFixed(3))),
    rateCustom: true, // or the market's rate replaces it as the file opens
    term,
    closingYear: close.getFullYear(),
    closingMonth: close.getMonth() + 1,
    closingDay: close.getDate(),
    refiSkipMonths: close.getDate() <= 15 ? 2 : 1, // the app's own rule
    propertyTBD: false,
  };
}

/** The numbers an outside checker reads, off the running engine. No names. */
export function prebuiltSummary(state = {}, calc = {}) {
  const gap = calc.refiGap === "payment";
  return {
    originalAmount: cents(state.refiOriginalAmount), closedDate: state.refiClosedDate || "",
    currentRate: n(state.refiCurrentRate), estBalance: cents(calc.refiEffBalance),
    currentPI: cents(calc.refiEffPI), currentMI: cents(state.refiCurrentMI),
    newRate: n(state.rate), newLoan: cents(calc.refiNewLoanAmt), newPI: cents(calc.refiNewPi), newMI: cents(calc.refiNewMI),
    // P&I and MI, the figure breakeven is worked out on.
    monthlySavings: gap ? null : cents(calc.refiPiMiSavings),
    closingCosts: cents(calc.totalClosingCosts), breakevenMonths: gap ? null : n(calc.refiBreakevenMonths) || null,
    homeValue: cents(state.salesPrice), ltv: Math.round(n(calc.refiNewLTV) * 10000) / 100,
    loanType: state.loanType || "", purpose: state.refiPurpose || "", term: n(state.term),
  };
}

/** What a person should look at. Never a reason not to build it. */
export function prebuiltWarnings(payload, s, { today = new Date() } = {}) {
  const out = [], pf = payload?.prefill || {}, loan = payload?.loan || {};
  if (!s) return out;
  if (!(s.currentRate > 0)) out.push("current rate missing");
  if (!(s.newRate < s.currentRate)) out.push("new rate is not below the current rate");
  if (!(s.estBalance > 0)) out.push("estimated balance is zero");
  if (s.originalAmount > 0 && s.estBalance > s.originalAmount) out.push("estimated balance is over the original amount");
  if (!s.closedDate) out.push("closed date missing");
  else if (s.closedDate > dayOf(today)) out.push("closed date is in the future");
  if (!isoDay(loan.funded_date) && s.closedDate) out.push("no funding date in the file: used its closing date");
  if (!(s.homeValue > 0)) out.push("home value missing");
  if (s.ltv > 100) out.push("LTV is over 100%");
  if (!(s.monthlySavings > 0)) out.push("no monthly savings");
  if (!(s.breakevenMonths > 0)) out.push("no breakeven");
  if (!pf.loanType || !KNOWN_TYPES.includes(s.loanType)) out.push("loan type unknown");
  if (originalLoan(payload, pf.loanType).derived) out.push("loan amount missing: worked out from the price and down payment");
  if (UPFRONT_FEE.includes(pf.loanType) && !(n(loan.total_loan_amount) > n(loan.base_loan_amount))) out.push(`${pf.loanType} file shows no financed upfront fee`);
  if (typeof pf.includeEscrow !== "boolean" && typeof pf.refiNewEscrowTax !== "boolean") out.push("escrow answer missing: assumed tax and insurance are in the payment");
  return out;
}
