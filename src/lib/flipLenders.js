// ─── Fix & Flip lender presets (Chris 2026-12-04, Phase 2) ───────────────────
// Picking a lender on the Flip Deal tab sets the limits, term, reserves, draw
// fee and the lender's points and fees to that lender's own sheet. Written
// from the sheet itself, like AQ_PROGRAMS in nonQm.js, and each preset carries
// the date of its sheet: lender terms move often, and an old sheet says so.
//
// Rates are a range on every sheet, so a preset never sets the rate: the
// loan officer types the quote. The range shows beside the pick.
//
// Not here on purpose:
//   • Nextres: their Dec 2026 answer (299 Franconia) was the Ground-Up program
//     only. Their budget rules feed the scope-of-work checks (lib/flipScope.js)
//     and the ground-up warning; a fix & flip preset waits for their sheet.
//   • Stonecrest: bridge rate sheets, not a fix & flip program with draws.

/** Projects that count toward experience: flips, fix-and-holds and ground-up builds. */
export function flipProjects(exp) {
  const e = exp || {};
  return (e.flips || 0) + (e.refiHolds || 0) + (e.groundUp || 0);
}

export const FLIP_LENDERS = Object.freeze([
  {
    id: "lendsure",
    name: "LendSure",
    sheet: "2026-12-02",
    source: "Fix & Flip cheat sheet and LTC & ARV breakdown (Raymond Hashimi)",
    rates: "9.25% – 14.999%",
    terms: "12–18 months",
    loanMin: 200000, loanMax: 3000000, minFico: 660,
    // LTC by experience (flips or builds in the last 36 months) and credit.
    ltc({ projects, fico }) {
      if (projects >= 3) return fico >= 700 ? 90 : 85;
      return 80;
    },
    ltcNote: "80% with 0–2 projects; 85% with 3–5 (90% at 700+)",
    arvPct: null,        // 70%, 65% in a judicial state: the state default already
    asIsPct: 100,        // no as-is test on the sheet: the cost and ARV tests size it
    months: 12,
    irMax: 12,           // 6–12 months of interest reserve, if the deal allows
    reserveMonths: 6,
    contingencyPct: 10,
    origPts: 2,
    lenderFees: 2950,
    drawFee: 175,        // $130–175 per inspection, by location
    drawFeeNote: "$130–175 per inspection",
    interestOn: null,    // not on the sheet: keep what is set
    notes: [
      "Holdback set from the scope of work; draws in-house, no receipts.",
      "Assets: down payment, 6 months of interest (less any reserve) and 10% of the budget.",
      "Half the origination can be paid at payoff.",
    ],
  },
  {
    id: "parkplace",
    name: "Park Place",
    sheet: "2024-09-23",
    source: "Estimated terms for 45 Cerritos Ave (Zane Kampfer)",
    rates: "10.99% on that deal",
    terms: "12 months",
    loanMin: null, loanMax: null, minFico: null,
    ltc: () => 80,
    ltcNote: "80% of cost",
    arvPct: 70,
    asIsPct: 90,
    months: 12,
    irMax: null,
    reserveMonths: 6,
    contingencyPct: 10,
    origPts: 1.25,
    lenderFees: 2030,    // $1,495 + $535 on the 45 Cerritos sheet
    drawFee: null,
    drawFeeNote: null,
    interestOn: "full",  // interest on the whole loan from closing
    notes: [
      "Repair budget on their Exhibit B form: description and cost per line.",
      "Reserves: 6 months of interest plus 10% of the rehab.",
    ],
  },
]);

export const flipLender = (id) => FLIP_LENDERS.find((l) => l.id === id) || null;

/** "Dec 2, 2026" from the sheet date, and whether it is over a year old. */
export function sheetAge(iso, today = new Date()) {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return { label: iso, stale: false };
  const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return { label, stale: today - d > 365 * 864e5 };
}

/**
 * What picking this lender writes on the scenario's `flip`. `exp` and `fico`
 * set the LTC tier. The lender's points and fees go to Costs separately.
 */
export function lenderPatch(lender, { exp, fico } = {}) {
  if (!lender) return { lender: "" };
  const patch = {
    lender: lender.id,
    ltcPct: lender.ltc({ projects: flipProjects(exp), fico: Number(fico) || 0 }),
    arvPct: lender.arvPct,
    asIsPct: lender.asIsPct,
    months: lender.months,
    reserveMonths: lender.reserveMonths,
    contingencyPct: lender.contingencyPct,
    drawFee: lender.drawFee,
  };
  if (lender.interestOn) patch.interestOn = lender.interestOn;
  return patch;
}
