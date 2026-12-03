// src/lib/rateAdj.js
//
// The loan officer's adjustment to today's rate (Chris 2026-12-02, after the
// rate-spread council: council/council-report-2026-12-02-rate-spread.html).
//
// Today's published rate is a national average. The loan officer knows this
// file prices higher (an investment property, +0.50%) or lower (50% down,
// -0.25%), so a Blueprint can carry ONE adjustment on top of the market rate.
// The rate still follows the loan type and the market: 30yr 7.05% + 0.50% is
// 7.55%, and a switch to FHA is FHA's rate + 0.50%. A typed rate still wins.
//
// Rules from the council:
// - One adjustment per Blueprint, set by the loan officer, never an account-
//   wide grid (real pricing adjustments are FICO x LTV tables, not add-ons).
// - The borrower sees it, in plain words: today's average, the loan officer's
//   adjustment and why, their estimated rate, and that it is not a rate lock.
// - Steps of 0.125, capped at +/-1.50.
// - Only a published series carries it; an "est." tile never does.

export const RATE_ADJ_STEP = 0.125;
export const RATE_ADJ_MAX = 1.5;
export const RATE_ADJ_PICKS = [-0.25, 0.25, 0.5, 0.75];
export const RATE_ADJ_REASONS = [
  "Investment property",
  "Second home",
  "Large down payment",
  "Credit score",
  "Cash-out",
  "Condo",
  "Lender pricing",
];

const round3 = (v) => Math.round(v * 1000) / 1000;

// Any input → a number on the 0.125 grid inside +/-1.50, or 0.
export function clampAdj(v) {
  const n = Number(v);
  if (!isFinite(n) || n === 0) return 0;
  const stepped = Math.round(n / RATE_ADJ_STEP) * RATE_ADJ_STEP;
  return round3(Math.max(-RATE_ADJ_MAX, Math.min(RATE_ADJ_MAX, stepped)));
}

// Market rate + adjustment, to three decimals (7.05 + 0.125 = 7.175).
export function withAdj(market, adj) {
  const m = Number(market);
  if (!(m > 0)) return m;
  return round3(m + clampAdj(adj));
}

// 0.5 → "+0.50%", -0.25 → "−0.25%", 0.125 → "+0.125%". A real minus sign.
export function fmtAdj(adj) {
  const a = clampAdj(adj);
  const abs = Math.abs(a);
  const s = Math.round(abs * 100) === abs * 100 ? abs.toFixed(2) : abs.toFixed(3);
  return `${a < 0 ? "−" : "+"}${s}%`;
}

// A rate as people write it: 7.55, 7.175, 7.5 → "7.55%", "7.175%", "7.50%".
export function fmtRate(r) {
  const n = round3(Number(r) || 0);
  return `${Math.round(n * 100) === n * 100 ? n.toFixed(2) : n.toFixed(3)}%`;
}

// What is saved with the scenario. A cleared adjustment saves nothing extra.
export function adjFromState(s) {
  const adj = clampAdj(s && s.rateAdj);
  if (!adj) return { rateAdj: 0, rateAdjReason: "", rateAdjSetAt: "", rateAdjBy: "", rateAdjNmls: "" };
  return {
    rateAdj: adj,
    rateAdjReason: typeof s.rateAdjReason === "string" ? s.rateAdjReason.slice(0, 60) : "",
    rateAdjSetAt: typeof s.rateAdjSetAt === "string" ? s.rateAdjSetAt : "",
    rateAdjBy: typeof s.rateAdjBy === "string" ? s.rateAdjBy.slice(0, 80) : "",
    // Saved with it: a borrower's own device has no loan officer identity.
    rateAdjNmls: s.rateAdjNmls != null ? String(s.rateAdjNmls).slice(0, 20) : "",
  };
}
