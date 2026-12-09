// src/lib/liveRates.js
//
// Which market-rate series a loan type tracks. Only PUBLISHED series may
// become the scenario rate: products the source doesn't publish get filled
// off the 30yr with fixed spreads for the reference grid, flagged in
// `estimated`, and must never be auto-applied as a "live" rate (house rule:
// never fabricate a rate).
//
// Non-QM (Chris 2026-12-09) is the one product priced off another: it
// follows today's published conventional rate for the term plus a fixed
// 0.75%. The spread is never hidden: the Rate card shows the published rate
// and the 0.75% beside the result (rateSpreadFor / publishedRateFor).

export const NON_QM = "Non-QM";
export const RATE_SPREAD = { [NON_QM]: 0.75 };
/** What this loan type adds to the published rate it follows (0 for most). */
export const rateSpreadFor = (loanType) => RATE_SPREAD[loanType] || 0;

export const RATE_KEY_FOR = (loanType, term) => ({
  Conventional: term === 15 ? "15yr_fixed" : "30yr_fixed",
  FHA: "30yr_fha",
  VA: "30yr_va",
  Jumbo: "30yr_jumbo",
  USDA: "30yr_fixed",
  [NON_QM]: term === 15 ? "15yr_fixed" : "30yr_fixed",
}[loanType]);

export const isEstimatedRate = (rates, key) =>
  !!(rates && Array.isArray(rates.estimated) && rates.estimated.includes(key));

// The published series this loan type follows, before any product spread,
// or null (estimated/missing).
export function publishedRateFor(rates, loanType, term) {
  const key = RATE_KEY_FOR(loanType, term);
  if (!rates || !key || isEstimatedRate(rates, key)) return null;
  const v = Number(rates[key]);
  return v > 0 && !isNaN(v) ? v : null;
}

// The rate to apply for this loan type: the published rate plus the
// product's spread (Non-QM), or null (estimated/missing).
export function liveRateFor(rates, loanType, term) {
  const v = publishedRateFor(rates, loanType, term);
  if (v == null) return null;
  const s = rateSpreadFor(loanType);
  return s ? Math.round((v + s) * 1000) / 1000 : v;
}
