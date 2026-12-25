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
import { calcBalance, calcPI } from "./finance.js";
import { refiEligibleFrom, firstPaymentDate, firstPaymentLag, earlyFirstPayment, paymentsMade, miTier, UFMIP_REFUND_PCT } from "./refiUpfront.js";
import { occupancyIn, isPrimaryPurpose, refiOccupancyOf, refiPurposeFor } from "./occupancy.js";
import { subjectReoRow } from "./subjectLiens.js";
import { normalizeSettled, settledOff, PATCH_KEYS } from "./settlement.js";
import { getAutoTaxRate } from "../data/propertyTax.js";
import { scenarioLimits } from "../data/loanLimits.js";
import { getTTCitiesForState } from "../data/transferTax.js";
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

const isNonQm = (payload) => /non[\s_-]*qm/i.test(`${payload?.loan?.mortgage_type || ""} ${payload?.prefill?.loanType || ""}`);
/** The day the file closed: its funding date, else a closing date that has passed. */
export function closedDayOf(payload, today = new Date()) {
  const loan = payload?.loan || {}, closing = isoDay(loan.closing_date);
  return isoDay(loan.funded_date) || (closing && closing <= dayOf(today) ? closing : "");
}

const FILE_ID = /^[\w-]{6,64}$/;
/** The Arive file a scenario was built from (state key `prebuiltFrom`), or "". */
export const prebuiltFromOf = (v) => (typeof v === "string" && FILE_ID.test(v) ? v : "");

/** Street number and name, near enough to say two addresses are the same home. */
export const streetKey = (v) => String(v || "").trim().toLowerCase().split(",")[0].replace(/[^a-z0-9 ]/g, " ").replace(/\b(north|south|east|west|n|s|e|w)\b/g, " ").trim().split(/\s+/).slice(0, 2).join(" ");
const zipOf = (zip, address) => String(zip || "").slice(0, 5) || (String(address || "").match(/\b(\d{5})(?:-\d{4})?\s*$/) || [])[1] || "";

/** What tells one closed loan from another: its note, base loan, rate, closing day and home. */
export function loanFacts(payload, today = new Date()) {
  const { amount, base } = originalLoan(payload, isNonQm(payload) ? "Non-QM" : payload?.prefill?.loanType || "Conventional");
  const pf = payload?.prefill || {};
  return { amount, base, rate: n(pf.rate), closed: closedDayOf(payload, today), isRefi: pf.isRefi === true, street: streetKey(pf.propertyAddress), zip: zipOf(pf.propertyZip, pf.propertyAddress) };
}
const same = (a, b, by) => Math.abs(n(a) - n(b)) <= by;
const sameLoan = (amount, rate, facts) => n(amount) > 0 && n(rate) > 0 && same(rate, facts.rate, 0.0006) && (same(amount, facts.amount, 1) || same(amount, facts.base, 1));
/** Is this saved refinance of the file's loan? For rows from before `prebuiltFrom`. */
export function refiIsOf(state, facts) {
  const s = state || {}, day = isoDay(s.refiClosedDate);
  const apart = day && facts.closed ? Math.abs(Date.parse(day) - Date.parse(facts.closed)) / 86400000 : day === facts.closed ? 0 : Infinity;
  return sameLoan(s.refiOriginalAmount, s.refiCurrentRate, facts) && apart <= 10;
}
/** The loan an "As closed" scenario states: its statement's, else its own fields'. 0 when it states none. */
export function closedAmount(state) {
  const s = state || {}, original = statementOriginal(s);
  if (original) return original.amount;
  return cents(s.isRefi === true ? n(s.refiNewLoanAmtOverride) || n(s.refiCurrentBalance) : n(s.loanLock) || n(s.salesPrice) * (1 - n(s.downPct) / 100));
}
/** Is this saved "As closed" scenario the file's loan? By amount and rate; by rate alone when the file had no home value, since the row then states no loan. */
export function closedIsOf(state, facts) {
  const s = state || {}, amount = closedAmount(s);
  return amount > 0 ? sameLoan(amount, s.rate, facts) : n(s.rate) > 0 && same(s.rate, facts.rate, 0.0006);
}
const NEAR_SHARE = 0.02, NEAR_DAYS = 45;
/**
 * The same loan with its amount corrected from the closing statement: "near"
 * within 2%, "rate" when only the rate agrees (good enough when the client has
 * one loan), "" when it is not this loan. Same rate and same kind of loan always,
 * and never another home: the street decides, then the ZIP, then the closing day.
 */
export function closedNear(state, facts) {
  const s = state || {}, amount = closedAmount(s);
  if (!(n(s.rate) > 0) || !same(s.rate, facts.rate, 0.0006) || !(amount > 0) || (s.isRefi === true) !== (facts.isRefi === true)) return "";
  const street = streetKey(s.propertyAddress), zip = zipOf(s.propertyZip, s.propertyAddress), day = closingDayOf(s);
  if (street && facts.street) { if (street !== facts.street) return ""; }
  else if (zip && facts.zip) { if (zip !== facts.zip) return ""; }
  else if (day && facts.closed && Math.abs(Date.parse(day) - Date.parse(facts.closed)) / 86400000 > NEAR_DAYS) return "";
  return [facts.amount, facts.base].some((a) => n(a) > 0 && same(amount, a, a * NEAR_SHARE)) ? "near" : "rate";
}
const closingDayOf = (s) => (n(s.closingYear) > 0 ? `${s.closingYear}-${pad(s.closingMonth)}-${pad(s.closingDay)}` : "");

/**
 * The note and closing day off the statement applied to an "As closed" scenario
 * (its `settled` lock): a better source than the Arive file. null with none, or
 * once the scenario has been moved to another loan, price, program or rate.
 */
export function statementOriginal(state) {
  const s = state || {}, stl = normalizeSettled(s.settled);
  if (!stl || !(stl.loan > 0) || ["type", "price", "loan", "loanType", "rate"].includes(settledOff(stl, s))) return null;
  const closed = closingDayOf(s) || stl.date;
  return { amount: stl.loan, financed: stl.financed, closed, firstPay: earlyFirstPayment(closed, stl.interest) };
}

// Filled in by the page, not by a person, or different every time it is built.
const NOT_EDITS = ["borrowerName", "borrowerEmail", "transferTaxCity", "loanOfficer", "loEmail", "loPhone", "loNmls", "companyName", "companyNmls", "darkMode", "themeMode", "prebuiltFrom"];
const BUILT_IDS = ["id", "linkedReoId", "py1Year", "py2Year"];
const bare = (v) => (Array.isArray(v) ? v.map(bare) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).filter((k) => !BUILT_IDS.includes(k)).sort().map((k) => [k, bare(v[k])])) : v ?? null);
/**
 * What differs between a saved "As closed" scenario and the same file built
 * again now: [] = exactly as the batch made it. "As closed" carries no signature,
 * so this reads every key. A key only the new build has is a newer app's.
 */
export function closedEdits(state, fresh) {
  const s = state || {}, f = fresh || {};
  return Object.keys(s).filter((k) => !NOT_EDITS.includes(k) && JSON.stringify(bare(s[k])) !== JSON.stringify(bare(f[k]))
    && !((k === "annualIns" || k === "refiAnnualIns") && flatIns(s)));
}
// What applying a closing statement changes: its own fields, the old loan's row
// under Debts, and the skipped payments that follow the closing day.
const STATEMENT_WRITES = [...PATCH_KEYS, "debts", "refiSkipMonths"];
/** The file says second home or rental (`filePurpose`) and the "As closed" scenario still says primary. */
export const closedPurposeOff = (state, filePurpose) => !!state && !isPrimaryPurpose(filePurpose) && isPrimaryPurpose(state.loanPurpose);
/** closedEdits, less what an applied closing statement wrote: [] = no person has changed it. */
export const closedHandEdits = (state, fresh) => closedEdits(state, fresh).filter((k) => !((state.settled || state.feesFrom) && STATEMENT_WRITES.includes(k)));
/** A refinance still on the blank page's flat $1,500 insurance: nobody typed it and no statement gave it. */
const flatIns = (s) => s.isRefi === true && s.annualInsAuto === true && n(s.annualIns) === 1500 && n(s.refiAnnualIns) === 1500 && !s.settled && !s.feesFrom;

/** Why a file gets no prebuilt refinance, or "". */
export function prebuildSkip(payload) {
  const t = `${payload?.loan?.mortgage_type || ""} ${payload?.loan?.purpose || ""} ${payload?.prefill?.loanType || ""}`;
  if (/heloc|home[\s_-]*equity|line[\s_-]*of[\s_-]*credit/i.test(t)) return "HELOC";
  if (/(second|2nd)[\s_-]*(mortgage|lien|trust)|subordinate|closed[\s_-]*end/i.test(t)) return "Second mortgage";
  if (/hecm|reverse/i.test(t)) return "Reverse mortgage";
  return "";
}

/** "7/6 SOFR ARM" → { years: 7, every: 6 }; null for a fixed rate or a product that does not say. */
export function armOf(product) {
  const t = String(product || "");
  if (!/\bARM\b|adjustable/i.test(t)) return null;
  const m = t.match(/\b(\d{1,2})\s*\/\s*(\d{1,2})\b/);
  return m && Number(m[1]) > 0 && Number(m[1]) <= 15 ? { years: Number(m[1]), every: Number(m[2]) } : { years: 0, every: 0 };
}

const FLAG_NUMBERS = ["from", "rate", "drop", "capLtv", "arm", "armYears", "armEvery", "was", "sig", "firstPay", "closedOn", "closedBy"];
/** What the closed loan was, as the flag's `was` number (index) and as the comparison prints it. */
export const WAS_PURPOSE = ["", "Purchase", "Rate/Term", "Cash-Out"];
/** The saved mark of a refinance the software built: numbers and true/false only, or null. */
export function normalizePrebuilt(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out = { on: v.on === true };
  for (const k of FLAG_NUMBERS) if (Number.isFinite(Number(v[k])) && Number(v[k]) > 0) out[k] = Number(v[k]);
  return out;
}

const dayNumber = (iso) => Number(String(iso || "").replace(/-/g, "")) || 0;
/** Where the current loan's closing date came from, for its label. A date changed since it was built is nobody's but the person's. */
export function closedSource(pre, closed) {
  if (!pre) return "from the property profile";
  if (!pre.closedOn) return "from the Arive file"; // built before the mark kept its date
  return pre.closedOn !== dayNumber(closed) ? "changed by hand" : pre.closedBy === 2 ? "from the closing statement" : "from the Arive file";
}
/** The closed loan's first payment as this refinance counts it: { firstPayment, firstPaymentFrom }, null with no closing date. */
export function firstPaymentOf(state) {
  const s = state || {}, early = s.refiPrebuilt?.firstPay, d = firstPaymentDate(s.refiClosedDate, early);
  return { firstPayment: d ? dayOf(d) : null, firstPaymentFrom: d ? (firstPaymentLag(s.refiClosedDate, early) ? "standard" : "interest credit") : null };
}

const rateText = (v) => `${Number(n(v).toFixed(3))}%`;
/** The one line every prebuilt refinance carries until somebody prices it. "" once the rate is a person's own. */
export function illustrationLine(pre, currentRate) {
  if (!pre?.on) return "";
  return `Prebuilt illustration: ${rateText(pre.drop || REFI_RATE_DROP)} below this client's current rate of ${rateText(n(currentRate) || pre.from)}. Not today's rate. Re-price before sending.`;
}

/** The day the fixed period ends: closing plus its years. */
export function armFixedEnd(pre, closed) {
  const m = isoDay(closed).match(/^(\d+)-(\d+)-(\d+)$/);
  return m && pre?.armYears > 0 ? new Date(Number(m[1]) + pre.armYears, Number(m[2]) - 1, Number(m[3])) : null;
}
/** "7/6 ARM, fixed until October 2033", for the current loan's own fields. "" once that has passed. */
export function armLabel(pre, closed, today = new Date()) {
  if (!pre?.arm) return "";
  const end = armFixedEnd(pre, closed);
  if (end && end <= today) return ""; // it adjusts now: the page has to ask
  return `${pre.armYears > 0 ? `${pre.armYears}/${pre.armEvery} ` : ""}ARM${end ? `, fixed until ${end.toLocaleDateString("en-US", { month: "long", year: "numeric" })}` : ""}`;
}
/**
 * The 3-Point Test's answer while the rate is only an illustration: what it
 * WOULD do at that rate, never that it makes sense now. null once it is priced.
 */
export function prebuiltVerdict(pre, calc = {}, money = (v) => `$${Math.round(v).toLocaleString("en-US")}`) {
  if (!pre?.on) return null;
  const saves = Math.round(n(calc.refiPiMiSavings)), be = n(calc.refiBreakevenMonths);
  return {
    head: `At ${n(pre.rate).toFixed(3)}% this refinance would pass ${n(calc.refiTestScore)} of 3`,
    line: calc.refiGap === "payment" ? "" : saves > 0 ? `It would save ${money(saves)} a month${be > 0 ? ` and break even in ${be} month${be === 1 ? "" : "s"}` : ""}.` : "It would not lower the payment.",
  };
}
/** What to know when the loan being paid off is an ARM. No cap or margin is on the file, so none is stated. */
export function armLine(pre, closed) {
  if (!pre?.arm) return "";
  const end = armFixedEnd(pre, closed);
  const kind = pre.armYears > 0 ? `a ${pre.armYears}/${pre.armEvery} ARM` : "an ARM";
  return `The current loan is ${kind}${end ? ` with a fixed period ending ${end.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : ""}. This compares against today's fixed-period rate only.`;
}

/** The home's city, state and yearly tax settings, set outright so nothing is left over from the last file open. */
export function homeState(pf, lookupZip) {
  const zip = String(pf.propertyZip || "");
  const hit = zip.length === 5 && lookupZip ? lookupZip(zip) : null;
  const city = hit?.city || pf.city || "";
  const propertyState = hit?.state || pf.propertyState || "";
  if (!city && !propertyState) return {};
  const inCalifornia = !propertyState || propertyState === "California";
  return {
    ...(city ? { city } : {}),
    ...(propertyState ? { propertyState } : {}),
    // The app sets this only when the city CHANGES. Set here by the same rule, so
    // opening the scenario after another city's never moves it, and saves nothing.
    ...(city ? { transferTaxCity: getTTCitiesForState(propertyState || "California").includes(city) ? city : "Not listed" } : {}),
    ...(hit?.county ? { propertyCounty: hit.county } : {}),
    taxBaseRateOverride: Number((getAutoTaxRate(propertyState, city) * 100).toFixed(4)),
    // Fixed assessments and the $7,000 homeowner's exemption are California's.
    // No other state's are on file, so outside it the tax is value times rate.
    ...(inCalifornia
      ? { fixedAssessments: fixedAssessmentEstimate(propertyState ? city : null), fixedAssessmentsAuto: true }
      : { fixedAssessments: 0, fixedAssessmentsAuto: false, taxExemptionOverride: 0, taxExemptionLocked: false }),
  };
}

const TAX_SETTINGS = ["propTaxMode", "taxBaseRateOverride", "taxRateLocked", "fixedAssessments", "fixedAssessmentsAuto", "taxExemptionOverride", "taxExemptionLocked"];
/**
 * Tax, insurance, HOA and escrow off the client's "As closed" scenario: its
 * saved state and the engine's figures for it. A field it has no figure for is
 * left out, and the estimate stands in.
 */
export function closedHomeFigures(state, calc = {}) {
  const s = state || {}, refi = s.isRefi === true;
  let annualTax = Math.round(n(refi ? s.refiAnnualTax : calc.yearlyTax));
  const insDefault = flatIns(s); // no figure at all: the home's own estimate stands in
  const annualIns = insDefault ? 0 : n(refi ? s.refiAnnualIns : s.annualIns);
  const original = statementOriginal(s);
  const settings = Object.fromEntries(TAX_SETTINGS.filter((k) => s[k] !== undefined).map((k) => [k, s[k]]));
  // A home outside California still on California's two defaults: they come out.
  let caDefaults = false;
  if (s.propertyState && s.propertyState !== "California" && s.fixedAssessmentsAuto === true && s.taxExemptionLocked !== false && annualTax > 0) {
    const price = n(s.salesPrice), rate = n(s.taxBaseRateOverride) / 100;
    const withThem = [7000, 0].map((ex) => Math.max(0, price - ex) * rate + n(s.fixedAssessments));
    if (rate > 0 && withThem.some((t) => Math.abs(t - annualTax) <= 2)) {
      caDefaults = true; annualTax = Math.round(price * rate);
      Object.assign(settings, { fixedAssessments: 0, fixedAssessmentsAuto: false, taxExemptionOverride: 0, taxExemptionLocked: false });
    }
  }
  const occupancy = occupancyIn(s.loanPurpose);
  const [taxIn, insIn] = refi ? [s.refiNewEscrowTax, s.refiNewEscrowIns] : [s.includeEscrow, typeof s.includeEscrow === "boolean" ? s.includeEscrow && s.escrowInsWaived !== true : undefined];
  return {
    ...(annualTax > 0 ? { annualTax, settings } : {}),
    ...(annualIns > 0 ? { annualIns } : {}),
    ...(s.hoa !== undefined ? { hoa: n(s.hoa) } : {}),
    ...(typeof taxIn === "boolean" ? { taxIn } : {}), ...(typeof insIn === "boolean" ? { insIn } : {}),
    ...(caDefaults ? { caDefaults } : {}), ...(insDefault ? { insDefault } : {}), ...(original ? { original } : {}),
    ...(occupancy ? { occupancy } : {}), ...(s.propertyCounty ? { county: s.propertyCounty, countyState: s.propertyState || "" } : {}),
  };
}

/** A VA file whose total is its base loan: nothing was financed, read as exempt from the funding fee. */
export const vaReadsExempt = (loan, loanType) => loanType === "VA" && n(loan?.base_loan_amount) > 0 && n(loan?.total_loan_amount) === n(loan?.base_loan_amount);

/**
 * blueprint-import payload → the prebuilt refinance (partial state).
 *   drop       points off the closed rate
 *   today      the day it is built; the new loan closes 30 days later, or the
 *              first day an FHA streamline or a VA IRRRL can, when that is later
 *   lookupZip  the app's ZIP table, so the city matches what the ZIP will set
 *   closed     closedHomeFigures() of the client's "As closed" scenario
 *   illustration  true from the batch only: marks it as nobody's quote, and its
 *              capLtv keeps a few days' interest from adding mortgage insurance
 *              or moving it up a step (refiNewLoan's holdTierOf)
 */
export function prebuiltRefiState(payload, { drop = REFI_RATE_DROP, today = new Date(), lookupZip = null, closed = null, illustration = false } = {}) {
  const p = normalizeArivePrefill(payload?.prefill);
  const loan = payload?.loan || {};
  const fileType = isNonQm(payload) ? "Non-QM" : p.loanType || "Conventional";
  const currentRate = n(p.rate), term = n(p.term) || 30;
  // The closing statement, when "As closed" has one, over the Arive file.
  const file = originalLoan(payload, fileType), stated = closed?.original;
  const amount = stated?.amount || file.amount;
  const base = !stated ? file.base : stated.financed > 0 ? stated.amount - stated.financed : file.amount > 0 ? cents(stated.amount * file.base / file.amount) : stated.amount;
  // No appraisal service here: what the home was bought or appraised for.
  const homeValue = n(p.isRefi ? p.refiHomeValue : p.salesPrice) || n(loan.property_value) || n(p.salesPrice) || n(p.refiHomeValue);
  const home = homeState(p, lookupZip);
  // A ZIP the table does not know: the county "As closed" already has, off its
  // address, rather than the state's default limit.
  if (!home.propertyCounty && !p.propertyCounty && closed?.county && closed.countyState === (home.propertyState || p.propertyState || "")) home.propertyCounty = closed.county;
  const statedDay = stated?.closed && stated.closed <= dayOf(today) ? stated.closed : "";
  const closedDate = statedDay || closedDayOf(payload, today), firstPay = statedDay ? stated.firstPay : 0;
  const paid = paymentsMade(closedDate, firstPay, today);
  const owed = closedDate && currentRate > 0 ? calcBalance(amount, currentRate, term, paid) : amount;
  // The app's own rule for "As closed": a conventional loan over the county's
  // limit is Jumbo. Set here, or the page switches it on open and says so.
  const limit = scenarioLimits(home.propertyState || p.propertyState || "California", home.propertyCounty || p.propertyCounty, p.propType).highBalance;
  const typeAt = (v) => (fileType === "Conventional" && v > limit ? "Jumbo" : fileType);
  const loanType = typeAt(owed), closedType = typeAt(amount);
  const mi = estimateCurrentMi({ loanType: closedType, originalAmount: base, homeValue, creditScore: p.creditScore, term });

  // Questions the purchase answered that say nothing about today, the closed
  // loan's own figures, and answers restated below.
  const { firstTimeBuyer: _f, ownsProperties: _o, showInvestor: _i, hasSellProperty: _h, includeEscrow, escrowInsWaived, loanLock: _l, downPct: _d,
    refiNewEscrowTax: closedTax, refiNewEscrowIns: closedIns, refiCurrentBalance: _b, debts, ...rest } = p;
  const answered = typeof includeEscrow === "boolean";
  const taxIn = closed?.taxIn ?? (typeof closedTax === "boolean" ? closedTax : answered ? includeEscrow : true);
  const insIn = closed?.insIn ?? (typeof closedIns === "boolean" ? closedIns : answered ? includeEscrow && !escrowInsWaived : true);
  const mustEscrow = loanType === "FHA" || loanType === "VA"; // the app's own rule for the new loan

  const taxRate = home.taxBaseRateOverride ?? 0;
  // A refinance file's purpose does not say who lives there; its occupancy does.
  const occupancy = closed?.occupancy || occupancyIn(`${p.loanPurpose || ""} ${loan.occupancy || ""}`) || "primary";
  const primary = occupancy === "primary";
  const exemption = primary && home.taxExemptionLocked !== false ? 7000 : 0;
  const estTax = homeValue > 0 && taxRate > 0 ? Math.round(Math.max(0, homeValue - exemption) * taxRate / 100 + home.fixedAssessments) : 0;
  const yearlyTax = closed?.annualTax || estTax;
  const yearlyIns = closed?.annualIns || (homeValue > 0 ? defaultAnnualIns(homeValue, p.propType) : 0);

  const refiCurrentLoanType = closedType === "Non-QM" ? "Conventional" : closedType;
  const eligible = refiEligibleFrom({ loanType, currentType: refiCurrentLoanType, closed: closedDate, early: firstPay });
  const soon = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 30);
  const [ey, em, ed] = eligible.split("-").map(Number);
  const close = eligible && eligible > dayOf(soon) ? new Date(ey, em - 1, ed) : soon;
  const newRate = Math.max(0, Number((currentRate - drop).toFixed(3)));
  const arm = armOf(loan.product);
  // The home itself is a property they own: the subject row answers the question
  // on Debts, and every debt and reserve sum already skips it.
  const reos = homeValue > 0 ? [subjectReoRow({ id: 1, address: p.propertyAddress, value: homeValue, propType: p.propType, loanPurpose: refiPurposeFor(occupancy),
    balance: owed, payment: currentRate > 0 ? calcPI(amount, currentRate, term) : 0 })] : [];
  // The policy renews on the anniversary of the closing month.
  const m = closedDate ? Number(closedDate.slice(5, 7)) : 0;
  const renews = m ? `${m > today.getMonth() + 1 ? today.getFullYear() : today.getFullYear() + 1}-${pad(m)}-01` : "";

  return {
    ...rest,
    ...home,
    ...(closed?.settings || {}),
    ...(closed?.hoa !== undefined ? { hoa: closed.hoa } : {}),
    ...(reos.length ? { ownsProperties: true, reos } : {}),
    // What was paid off when this loan closed is gone.
    ...(Array.isArray(debts) ? { debts: debts.filter((d) => !/^yes/i.test(String(d?.payoff || ""))) } : {}),
    isRefi: true,
    loanPurpose: refiPurposeFor(occupancy),
    refiPurpose: "Rate/Term", // whatever the closed loan was
    refiCashOut: 0,
    // ── the closed loan, now the one being paid off ──
    refiCurrentLoanType,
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
    ...(closed?.annualIns ? { annualInsAuto: false } : {}),
    // ── the new loan ──
    salesPrice: homeValue, // the refinance flow labels this field "Home Value"
    refiHomeValue: homeValue,
    loanType, autoJumboSwitch: false,
    ...(vaReadsExempt(loan, loanType) ? { vaUsage: "Disabled" } : {}),
    rate: newRate,
    rateCustom: true, // or the market's rate replaces it as the file opens
    term,
    closingYear: close.getFullYear(),
    closingMonth: close.getMonth() + 1,
    closingDay: close.getDate(),
    refiSkipMonths: close.getDate() <= 15 ? 2 : 1, // the app's own rule
    propertyTBD: false,
    ...(illustration ? { refiPrebuilt: normalizePrebuilt({ on: true, from: currentRate, rate: newRate, drop, capLtv: 80, was: !p.isRefi ? 1 : /cash/i.test(p.refiPurpose || "") ? 3 : 2, ...(arm ? { arm: 1, armYears: arm.years, armEvery: arm.every } : {}),
      ...(closedDate ? { closedOn: dayNumber(closedDate), closedBy: statedDay ? 2 : 1, firstPay } : {}) }) } : {}),
  };
}

// Everything a person would change on a prebuilt refinance. Not the whole state:
// opening a scenario re-saves it, and a new app version adds keys of its own.
// The list is part of every saved signature: adding a key makes every refinance
// built before it read as changed by a person, and rebuild then leaves it alone.
const EDITED = ["salesPrice", "rate", "term", "loanType", "vaUsage", "vaFundingFeeLocked", "vaFundingFeeOverride", "propType", "loanPurpose", "hoa", "annualIns", "creditScore", "city", "propertyState", "propertyZip", "propertyAddress",
  "taxBaseRateOverride", "fixedAssessments", "taxExemptionOverride", "pmiRateLocked", "pmiRateOverride", "pmiSource", "discountPts", "discountAmt", "originatorComp", "originatorPct", "buydownType", "lenderCredit", "sellerCredit", "realtorCredit",
  "adminFee", "lenderWireFee", "underwritingFee", "processingFee", "appraisalFee", "creditReportFee", "floodCertFee", "mersFee", "taxServiceFee", "titleInsurance", "titleSearch", "settlementFee", "escrowFee", "courierFee", "loanTieInFee", "notaryFee", "envProtectionLien", "recordingFee", "customFees", "hiddenFees", "feeLabels", "settled", "sideNotes",
  "closingYear", "closingMonth", "closingDay", "debts", "incomes", "otherIncome", "otherIncome2", "assets", "reos", "rateLock", "rateLadder", "extraPayment",
  "refiCurrentRate", "refiCurrentBalance", "refiCurrentPayment", "refiCurrentMI", "refiCurrentLoanType", "refiCurrentRateType", "refiHomeValue", "refiOriginalAmount", "refiOriginalTerm", "refiPurpose", "refiCashOut", "refiClosedDate", "refiExtraPaid", "refiAnnualTax", "refiAnnualIns",
  "refiCurEscrowTax", "refiCurEscrowIns", "refiNewEscrowTax", "refiNewEscrowIns", "refiEscrowBalance", "refiSkipMonths", "refiNewLoanAmtOverride", "refiHasStatement", "refiLastPaymentDate", "refiClosingPmtOverride", "refiPayoffFees", "refiSecondLien", "refiSecondBalance", "refiThirdLien", "refiThirdBalance", "refiPayoffDebts"];
const plain = (v) => (Array.isArray(v) ? v.map(plain) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, plain(v[k])])) : v ?? null);
/** One number for all of those answers: the same number later means nobody changed one. */
export function editSignature(state = {}) {
  const text = JSON.stringify(EDITED.map((k) => plain(state[k])));
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h || 1;
}

/** The numbers an outside checker reads, off the running engine. No names. */
export function prebuiltSummary(state = {}, calc = {}) {
  const gap = calc.refiGap === "payment", pre = state.refiPrebuilt;
  return {
    originalAmount: cents(state.refiOriginalAmount), closedDate: state.refiClosedDate || "",
    currentRate: n(state.refiCurrentRate), estBalance: cents(calc.refiEffBalance),
    currentPI: cents(calc.refiEffPI), currentMI: cents(state.refiCurrentMI),
    newRate: n(state.rate), newLoan: cents(calc.refiNewLoanAmt), newPI: cents(calc.refiNewPi), newMI: cents(calc.refiNewMI),
    // P&I and MI, the figure breakeven is worked out on.
    monthlySavings: gap ? null : cents(calc.refiPiMiSavings),
    closingCosts: cents(calc.totalClosingCosts), breakevenMonths: gap ? null : n(calc.refiBreakevenMonths) || null,
    homeValue: cents(state.salesPrice), ltv: Math.round(n(calc.refiNewLTV) * 10000) / 100,
    program: calc.refiProgram || "",
    // The financed government fee, and what FHA credits from the old one.
    upfrontFee: cents(calc.refiUpfrontFee), upfrontRefund: cents(calc.refiUpfrontRefund),
    cashToClose: cents(-n(calc.refiEstCashOut)),
    // Held at the insurance step the old loan closed in, the rest in cash.
    cappedAtLtv: n(calc.refiCapShort) > 0 ? { ltv: n(calc.refiCapLtv), cash: cents(calc.refiCapShort) } : null,
    cappedAt80: n(calc.refiCapLtv) === 80 ? cents(calc.refiCapShort) : 0, capOver: cents(calc.refiCapOver),
    miTierWas: state.loanType === "Conventional" ? Math.round(miTier(n(state.refiOriginalAmount) / (n(state.salesPrice) || Infinity)) * 100) : 0,
    miTierNow: state.loanType === "Conventional" ? Math.round(miTier(calc.refiNewLTV) * 100) : 0,
    newClosing: state.closingYear ? `${state.closingYear}-${pad(state.closingMonth)}-${pad(state.closingDay)}` : "",
    eligibleFrom: calc.refiEligibleFrom || "",
    arm: pre?.arm ? (pre.armYears ? `${pre.armYears}/${pre.armEvery}` : "ARM") : "",
    loanType: state.loanType || "", purpose: state.refiPurpose || "", term: n(state.term),
    occupancy: refiOccupancyOf(state.loanPurpose), maxLtv: Math.round(n(calc.refiMaxLtv) * 100) || null,
  };
}

/** What a person should look at. Never a reason not to build it. */
export function prebuiltWarnings(payload, s, { today = new Date(), closed = null } = {}) {
  const out = [], pf = payload?.prefill || {}, loan = payload?.loan || {};
  if (!s) return out;
  if (!(s.currentRate > 0)) out.push("current rate missing");
  if (!(s.newRate < s.currentRate)) out.push("new rate is not below the current rate");
  if (!(s.estBalance > 0)) out.push("estimated balance is zero");
  if (s.originalAmount > 0 && s.estBalance > s.originalAmount) out.push("estimated balance is over the original amount");
  if (!s.closedDate) out.push("closed date missing");
  else if (s.closedDate > dayOf(today)) out.push("closed date is in the future");
  if (!isoDay(loan.funded_date) && s.closedDate && !closed?.original) out.push("no funding date in the file: used its closing date");
  if (!(s.homeValue > 0)) out.push("home value missing");
  if (s.ltv > 100 && !s.program) out.push("LTV is over 100%");
  else if (s.occupancy && s.occupancy !== "primary" && s.maxLtv && s.ltv > s.maxLtv) out.push(`LTV is over the ${s.maxLtv}% limit for ${s.occupancy === "second" ? "a second home" : "an investment property"}`);
  if (!(s.monthlySavings > 0)) out.push("no monthly savings");
  if (!(s.breakevenMonths > 0)) out.push("no breakeven");
  if (!pf.loanType || !KNOWN_TYPES.includes(s.loanType)) out.push("loan type unknown");
  if (originalLoan(payload, pf.loanType).derived && !closed?.original) out.push("loan amount missing: worked out from the price and down payment");
  if (vaReadsExempt(loan, pf.loanType)) out.push("VA file financed no funding fee: read as exempt, confirm on the Certificate of Eligibility");
  else if (UPFRONT_FEE.includes(pf.loanType) && !(n(loan.total_loan_amount) > n(loan.base_loan_amount))) out.push(`${pf.loanType} file shows no financed upfront fee`);
  if (s.program && s.eligibleFrom && s.eligibleFrom > dayOf(today)) out.push(`${s.program === "irrrl" ? "VA IRRRL" : "FHA streamline"} cannot close before ${s.eligibleFrom}`);
  if (s.program && !s.eligibleFrom) out.push("closing date unknown: check the 210-day and six-payment rule");
  if (s.program === "irrrl" && s.breakevenMonths > 36) out.push("VA wants an IRRRL's costs earned back within 36 months");
  if (s.program === "streamline" && !s.closedDate) out.push(`no upfront MIP refund counted: FHA credits one for ${UFMIP_REFUND_PCT.length} months after closing`);
  if (s.arm) out.push(`current loan is an ARM (${s.arm}): compared at its fixed-period rate only`);
  if (s.cappedAtLtv) out.push(`new loan held at ${s.cappedAtLtv.ltv}% of value: $${Math.round(s.cappedAtLtv.cash).toLocaleString("en-US")} of the payoff is in the cash to close`);
  if (s.capOver > 0) out.push(`not held at the loan-to-value it closed in: that would take $${Math.round(s.capOver).toLocaleString("en-US")}, over 1.5% of the balance`);
  if (s.newMI > 0 && !(s.currentMI > 0)) out.push("the new loan adds mortgage insurance the current one does not have");
  if (s.currentMI > 0 && s.newMI > s.currentMI * 1.1 && s.loanType === "Conventional") out.push(`mortgage insurance goes from $${Math.round(s.currentMI)} to $${Math.round(s.newMI)} a month: the payoff's interest and fees put the new loan at ${s.ltv}% of value`);
  if (s.currentMI > 0 && !(s.newMI > 0) && s.loanType === "Conventional") out.push("the new loan is at or under 80% of value: mortgage insurance drops off here, on the price at closing. Confirm the value");
  else if (s.currentMI > 0 && s.miTierWas > s.miTierNow && s.miTierNow > 80) out.push(`mortgage insurance falls from the ${s.miTierWas}% to the ${s.miTierNow}% price here, on the price at closing. Confirm the value`);
  // One plain word, so a list of results can be sorted by it.
  if ((s.monthlySavings > 0 && s.monthlySavings < 75) || s.breakevenMonths > 60) out.push("weak");
  if (closed?.caDefaults) out.push("the as-closed scenario uses California's tax exemption and assessments outside California: left out here");
  if (closed?.insDefault) out.push("the as-closed scenario is on the old flat $1,500 insurance estimate: this one uses the estimate for the home's value");
  if (Array.isArray(payload?.missing) && payload.missing.length) out.push(`Arive did not give: ${payload.missing.join(", ")}`);
  if (closed?.taxIn === undefined && typeof pf.includeEscrow !== "boolean" && typeof pf.refiNewEscrowTax !== "boolean") out.push("escrow answer missing: assumed tax and insurance are in the payment");
  return out;
}
