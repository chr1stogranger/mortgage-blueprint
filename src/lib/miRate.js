import { getPMIRate, conventionalPmiRate, getFHAMipRate, vaFundingFeeRate } from "./finance.js";
import { getUwmPmiRate } from "./uwmPmi.js";
import { isInvestmentPurpose, refiOccupancyOf } from "./occupancy.js";

// What a loan pays in mortgage insurance, decided once. The live engine
// (purchase and refinance) and Compare's estimate of a scenario that isn't
// open both read these. Compare used to charge a flat 0.5% at any credit
// score, so it named savings that were not there (Chris 2026-12-17).

export const USDA_ANNUAL_RATE = 0.0035;

const bucketOf = (ltv) => { const p = ltv * 100; return p > 95 ? 97 : p > 90 ? 95 : p > 85 ? 90 : 85; };

// The card behind the automatic rate: Radian's (default) or UWM's.
export function pmiCardRateFor(ltv, { source, creditScore, borrowers, term, loanPurpose } = {}) {
 return source === "uwm"
  ? getUwmPmiRate({ ltv, fico: creditScore, borrowers, termYears: term, occupancy: isInvestmentPurpose(loanPurpose) ? "investment" : refiOccupancyOf(loanPurpose) })
  : getPMIRate(ltv, creditScore);
}

// The loan officer's own figure for the LTV band wins over the card.
export function autoPmiRateFor(ltv, p = {}) {
 if (!(ltv > 0.80)) return 0;
 const own = Number(p.chart?.[bucketOf(ltv)]) || 0;
 return own > 0 ? own / 100 : pmiCardRateFor(ltv, p);
}

// Annual rate as a fraction of the base loan. Jumbo, VA and the loan types
// with no monthly mortgage insurance are 0.
export function miRateFor(p) {
 const { loanType, ltv, baseLoan, locked = true, override = 0, mipTerm } = p; // mipTerm: a refinance's term, for FHA's shorter schedule
 if (loanType === "Conventional") return conventionalPmiRate({ ltv, autoRate: autoPmiRateFor(ltv, p), locked, override });
 if (loanType === "FHA") return getFHAMipRate(baseLoan, ltv, mipTerm);
 if (loanType === "USDA") return USDA_ANNUAL_RATE;
 return 0;
}

// The same inputs, read off a saved scenario.
export function miInputsOf(s) {
 return {
  loanType: s.loanType || "Conventional", creditScore: s.creditScore, borrowers: s.numBorrowers || 1, term: s.term || 30,
  loanPurpose: s.loanPurpose, source: s.pmiSource, chart: s.pmiChartOverrides,
  locked: s.pmiRateLocked !== false, override: Number(s.pmiRateOverride) || 0,
 };
}

// Upfront fees financed into a purchase loan.
export function financedFeesOf(s, baseLoan, downPct) {
 const typed = s.vaFundingFeeLocked === false && Number(s.vaFundingFeeOverride) > 0 ? Number(s.vaFundingFeeOverride) : null;
 return {
  fhaUp: s.loanType === "FHA" ? baseLoan * 0.0175 : 0,
  // A typed funding fee only counts on a VA loan: a saved override never rides along to another loan type.
  vaFF: s.loanType === "VA" ? (typed ?? baseLoan * vaFundingFeeRate(s.vaUsage || "First Use", downPct)) : 0,
  usdaFee: s.loanType === "USDA" ? baseLoan * 0.01 : 0,
 };
}
