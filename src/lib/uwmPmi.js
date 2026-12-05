/**
 * UWM's borrower-paid monthly PMI, reverse-engineered from 343 Instant Price
 * Quotes (Easy Qualifier's engine, through Ops' UWM Pricing route) on
 * 2026-12-04. Every quote is pinned in uwmPmi.test.js.
 *
 * What moves the rate (annual %, of the loan amount):
 *   - LTV band: 80.01-85, 85.01-90, 90.01-95, 95.01-97 (80% and under: none)
 *   - FICO band: 620, 640, 660, 680, 700, 720, 740, 760+ (20-point steps).
 *     In the 95.01-97 band 780+ is one step (0.01) under 760.
 *   - Term 20 years or less (10 / 15 / 20 price alike; 25 prices as 30)
 *   - Two or more borrowers (three price as two)
 *   - Second home, investment property, manufactured home: a flat add-on per
 *     FICO band, the same at every LTV.
 * The short-term and two-borrower discounts and the add-ons stack by plain
 * addition (checked on 22 combined quotes), except that a manufactured home
 * gets no short-term discount.
 *
 * What does NOT move it: DTI over 45%, purchase vs rate-term refinance, condo /
 * PUD / 2-unit, first-time buyer, fixed vs ARM, self-employed, loan size, high
 * balance, and state (CA, OR, WA, NV, CO, TX, HI, AZ all identical). The note
 * rate doesn't either: MI is the same at every point on the rate sheet.
 *
 * Eligibility is not decided here (UWM's limits seen: 95.01-97 needs a
 * first-time buyer or a refinance; second home to 90; investment to 85;
 * manufactured to 95; 2-unit to 95). Split and single premium are out of scope.
 *
 * Rates drift: re-run the sweep before trusting this past mid-2027.
 */

// Annual MI rate in percent, by FICO band. Columns: LTV 85, 90, 95, 97.
const FICO_BANDS = [760, 740, 720, 700, 680, 660, 640, 620];
const LTV_BANDS = [85, 90, 95, 97];

const BASE = {
  760: [0.10, 0.15, 0.19, 0.31],
  740: [0.10, 0.21, 0.29, 0.46],
  720: [0.12, 0.26, 0.36, 0.60],
  700: [0.14, 0.33, 0.45, 0.71],
  680: [0.20, 0.45, 0.61, 0.89],
  660: [0.28, 0.69, 0.98, 1.22],
  640: [0.32, 0.77, 1.04, 1.42],
  620: [0.33, 0.79, 1.17, 1.56],
};

// Term of 20 years or less.
const SHORT_TERM = {
  760: [0.10, 0.12, 0.17, 0.27],
  740: [0.10, 0.13, 0.20, 0.40],
  720: [0.12, 0.17, 0.29, 0.51],
  700: [0.14, 0.18, 0.33, 0.52],
  680: [0.15, 0.23, 0.38, 0.74],
  660: [0.17, 0.30, 0.57, 1.21],
  640: [0.20, 0.36, 0.68, 1.35],
  620: [0.25, 0.39, 0.72, 1.44],
};

// Two or more borrowers.
const MULTI_BORROWER = {
  760: [0.09, 0.13, 0.16, 0.25],
  740: [0.09, 0.18, 0.25, 0.38],
  720: [0.10, 0.23, 0.32, 0.52],
  700: [0.12, 0.29, 0.39, 0.59],
  680: [0.18, 0.41, 0.53, 0.74],
  660: [0.24, 0.60, 0.86, 1.07],
  640: [0.28, 0.68, 0.92, 1.27],
  620: [0.29, 0.68, 1.05, 1.41],
};

// Flat add-ons per FICO band (same at every LTV).
const ADD_ON = {
  second:       { 760: 0.11, 740: 0.12, 720: 0.13, 700: 0.15, 680: 0.18, 660: 0.32, 640: 0.40, 620: 0.45 },
  investment:   { 760: 0.31, 740: 0.34, 720: 0.34, 700: 0.47, 680: 0.50, 660: 0.57, 640: 0.65, 620: 0.75 },
  manufactured: { 760: 0.18, 740: 0.20, 720: 0.20, 700: 0.25, 680: 0.30, 660: 0.50, 640: 0.55, 620: 0.60 },
};

export const UWM_PMI_TABLES = { FICO_BANDS, LTV_BANDS, BASE, SHORT_TERM, MULTI_BORROWER, ADD_ON };

/** LTV percent → band column index, or -1 at 80% and under. */
export function ltvBandIndex(ltvPct) {
  const l = Math.round(Number(ltvPct) * 100) / 100;
  if (!(l > 80)) return -1;
  if (l <= 85) return 0;
  if (l <= 90) return 1;
  if (l <= 95) return 2;
  return 3;
}

/** FICO → band key (620 floor: UWM has no conventional below it). */
export function ficoBand(fico) {
  const s = Number(fico) || 700;
  return FICO_BANDS.find((b) => s >= b) ?? 620;
}

/**
 * UWM borrower-paid monthly PMI, annual rate as a fraction of the loan amount
 * (0.0029 = 0.29%; monthly premium = rate × loan / 12), the same shape as
 * getPMIRate in finance.js.
 * @param {object} o
 * @param {number} o.ltv          LTV as a fraction (0.95 = 95%)
 * @param {number} o.fico         qualifying score
 * @param {number} [o.borrowers]  number of borrowers (default 1)
 * @param {number} [o.termYears]  loan term (default 30)
 * @param {"primary"|"second"|"investment"} [o.occupancy]
 * @param {boolean} [o.manufactured]
 */
export function getUwmPmiRate({ ltv, fico, borrowers = 1, termYears = 30, occupancy = "primary", manufactured = false } = {}) {
  const col = ltvBandIndex(Number(ltv) * 100);
  if (col < 0) return 0;
  const band = ficoBand(fico);
  const base = BASE[band][col];
  let pct = base;
  if (Number(termYears) <= 20 && !manufactured) pct += SHORT_TERM[band][col] - base;
  if (Number(borrowers) >= 2) pct += MULTI_BORROWER[band][col] - base;
  if (occupancy === "second") pct += ADD_ON.second[band];
  else if (occupancy === "investment") pct += ADD_ON.investment[band];
  if (manufactured) pct += ADD_ON.manufactured[band];
  if (col === 3 && Number(fico) >= 780) pct -= 0.01;
  return Math.round(pct * 100) / 10000;
}
