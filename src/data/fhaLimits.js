/**
 * FHA single-family forward mortgage limits, calendar year 2027.
 *
 * SOURCE OF RECORD (read 2026-12-03):
 *   HUD, FHA INFO 2026-29, December 2, 2026: "Federal Housing Administration
 *   Announces 2027 Nationwide Mortgage Loan Limits"
 *   https://www.hud.gov/hud-partners/single-family-fha-info
 * Applies to FHA case numbers assigned January 1, 2027 through December 31, 2027.
 * HUD had not listed a Mortgagee Letter number for these limits when this was
 * read; add it to `source` once one is posted at
 *   https://www.hud.gov/hudclips/letters/mortgagee
 *
 * Every number is exactly as HUD prints it: never computed from FHFA's
 * conforming limit, never estimated. Replace the whole table each December
 * from HUD's own announcement.
 *
 * floor   = low-cost area limit (most counties)
 * ceiling = high-cost area limit
 * A county's own FHA limit sits between the two (HUD's FHA Mortgage Limits
 * lookup); this file holds only the national floor and ceiling. Alaska,
 * Hawaii, Guam and the U.S. Virgin Islands have a higher special-exception
 * ceiling, kept in `specialException`.
 */
export const FHA_LIMITS_2027 = {
  year: 2027,
  floor: { 1: 556010, 2: 711900, 3: 860525, 4: 1069475 },
  ceiling: { 1: 1283100, 2: 1642875, 3: 1985850, 4: 2468025 },
  specialException: { 1: 1924650, 2: 2464300, 3: 2978775, 4: 3702025 },
  source: "HUD FHA INFO 2026-29 (December 2, 2026)",
  url: "https://www.hud.gov/hud-partners/single-family-fha-info",
};

// The table the app reads. Point this at the new year's const each December.
export const FHA_LIMITS = FHA_LIMITS_2027;
