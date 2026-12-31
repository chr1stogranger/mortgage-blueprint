// src/lib/finance.test.js
//
// The 10 highest-value tests from the CIO audit (M-3), pinning the money math.
// Run: npm test   (vitest)
//
// Expected values are computed INDEPENDENTLY (by hand / closed-form), not by
// running the code under test — so a regression in finance.js fails loudly.

import { describe, it, expect } from "vitest";
import {
  fedTaxTable, saltLimits, progressiveTax, stateBrackets, STATE_TAX,
  calcPI, calcBalance, balanceAfter, computeLTV, computeDTI,
  getPMIRate, conventionalPmiRate, getFHAMipRate, vaFundingFeeRate, toMonthly, computeRentalTaxEffect,
  computeTaxSavings, buildAmortization, firstYearInterest, computeProp19, calcTempBuydown,
  computeIncomeMethods, isDecliningIncome, incomeDecline, computePassiveLossAllowance, stateGainTax, stateGainBreakNote, shortTermGainFedTax,
  longTermGainFedTax, gainNIIT,
} from "./finance.js";

// ── 1. P&I — standard formula + 0%-rate guard ───────────────────────────────
describe("calcPI", () => {
  it("matches the closed-form payment: $640k @ 6.5% / 30yr ≈ $4,045", () => {
    // M = P·r(1+r)^n/((1+r)^n−1); r=0.065/12, n=360 → 4045.18 (hand-computed)
    expect(calcPI(640000, 6.5, 30)).toBeCloseTo(4045.18, 0);
  });
  it("0% rate falls back to straight-line principal (no division by zero)", () => {
    expect(calcPI(360000, 0, 30)).toBe(1000); // 360000 / 360
  });
  it("zero / missing loan returns 0", () => {
    expect(calcPI(0, 6.5, 30)).toBe(0);
    expect(calcPI(undefined, 6.5, 30)).toBe(0);
  });
});

// ── 2. Amortization — zeroes out, no drift, extra payments save interest ────
describe("buildAmortization", () => {
  const loan = 500000, rate = 6, term = 30;
  const mr = rate / 100 / 12, np = term * 12;
  const pi = calcPI(loan, rate, term);
  const closeDate = new Date(2026, 0, 15);

  it("final balance zeroes out exactly (≤ 1 cent) over the full term", () => {
    const a = buildAmortization({ loan, mr, np, pi, extra: 0, closeDate });
    expect(a.amortStandard).toHaveLength(360);
    expect(a.amortStandard[359].bal).toBeLessThanOrEqual(0.01);
    expect(a.amortSchedule[a.amortSchedule.length - 1].bal).toBeLessThanOrEqual(0.01);
  });
  it("total interest matches closed form: pi×360 − principal", () => {
    const a = buildAmortization({ loan, mr, np, pi, extra: 0, closeDate });
    // Σinterest = total paid − principal = 2997.75×360 − 500000 ≈ 579,191
    expect(a.totalIntStandard).toBeCloseTo(pi * 360 - loan, 0);
  });
  it("extra payments shorten the loan and save interest", () => {
    const a = buildAmortization({ loan, mr, np, pi, extra: 500, closeDate });
    expect(a.monthsSaved).toBeGreaterThan(0);
    expect(a.intSaved).toBeGreaterThan(0);
    expect(a.amortSchedule.length).toBeLessThan(360);
  });
});

// ── 3. PMI matrix — bucket boundaries + FICO default ─────────────────────────
describe("conventionalPmiRate", () => {
  it("charges nothing at 80% LTV even with a custom rate left unlocked", () => {
    expect(conventionalPmiRate({ ltv: 0.80, autoRate: 0, locked: false, override: 0.48 })).toBe(0);
    expect(conventionalPmiRate({ ltv: 0.75, autoRate: 0, locked: false, override: 0.48 })).toBe(0);
  });
  it("uses the custom rate above 80% when unlocked, else the card", () => {
    expect(conventionalPmiRate({ ltv: 0.95, autoRate: 0.0048, locked: false, override: 0.6 })).toBeCloseTo(0.006);
    expect(conventionalPmiRate({ ltv: 0.95, autoRate: 0.0048, locked: true, override: 0.6 })).toBe(0.0048);
    expect(conventionalPmiRate({ ltv: 0.95, autoRate: 0.0048, locked: false, override: 0 })).toBe(0.0048);
  });
});

describe("getPMIRate", () => {
  it("95% LTV / 760 FICO → 0.38% (Radian card)", () => {
    expect(getPMIRate(0.95, 760)).toBe(0.0038);
  });
  it("LTV just above 95% jumps to the 97 bucket", () => {
    expect(getPMIRate(0.96, 760)).toBe(0.0058);
  });
  it("85% LTV / 700 FICO → 0.25%; missing FICO defaults to 700 column", () => {
    expect(getPMIRate(0.85, 700)).toBe(0.0025);
    expect(getPMIRate(0.95, 0)).toBe(0.0068); // defaults to 700
  });
});

// ── 4. FHA MIP — base-limit and LTV boundaries ───────────────────────────────
describe("getFHAMipRate", () => {
  it("≤ $726,200 base: 0.55% above 95% LTV, 0.50% at/below", () => {
    expect(getFHAMipRate(500000, 0.965)).toBe(0.0055);
    expect(getFHAMipRate(500000, 0.95)).toBe(0.0050);
  });
  it("> $726,200 base: 0.75% / 0.70%; boundary itself counts as NOT over", () => {
    expect(getFHAMipRate(800000, 0.96)).toBe(0.0075);
    expect(getFHAMipRate(800000, 0.90)).toBe(0.0070);
    expect(getFHAMipRate(726200, 0.96)).toBe(0.0055); // exactly at limit
  });
});

// ── 5. VA funding fee tiers ───────────────────────────────────────────────────
describe("vaFundingFeeRate", () => {
  it("First Use: 2.15% / 1.5% / 1.25% by down-payment band", () => {
    expect(vaFundingFeeRate("First Use", 0)).toBe(0.0215);
    expect(vaFundingFeeRate("First Use", 5)).toBe(0.015);
    expect(vaFundingFeeRate("First Use", 10)).toBe(0.0125);
  });
  it("Subsequent use 0-down → 3.3%; Disabled → 0; unknown usage → 0", () => {
    expect(vaFundingFeeRate("Subsequent", 0)).toBe(0.033);
    expect(vaFundingFeeRate("Disabled", 0)).toBe(0);
    expect(vaFundingFeeRate("???", 0)).toBe(0);
  });
});

// ── 6. Tax savings — standard-vs-itemized crossover + $750k cap ──────────────
describe("computeRentalTaxEffect", () => {
  // Single, Texas (no state tax), $160K W-2, half the building rented.
  // Schedule A: 50% of $8K tax + 50% of $30K interest = $19K > $16,100 std,
  // so taxable is $141K — and ±$10K of Schedule E stays inside the 24% band
  // ($105,701–$201,775). Exact federal effect is therefore $10K × 24%.
  const base = { yearlyInc: 160000, married: "Single", taxState: "Texas", yearlyTax: 8000, loan: 500000, rate: 6, schedAShare: 0.5 };

  it("is zero with no Schedule E figure", () => {
    expect(computeRentalTaxEffect({ ...base, schedEIncome: 0 }).rentalTaxEffect).toBe(0);
  });

  it("saves tax at the marginal rate when the rental shows a deductible loss", () => {
    const r = computeRentalTaxEffect({ ...base, schedEIncome: -10000 });
    expect(r.fedEffect).toBeCloseTo(2400, 6);
    expect(r.stateEffect).toBe(0);
    expect(r.rentalTaxEffect).toBeCloseTo(2400, 6);
  });

  it("costs tax at the marginal rate when the rental shows a profit", () => {
    expect(computeRentalTaxEffect({ ...base, schedEIncome: 10000 }).rentalTaxEffect).toBeCloseTo(-2400, 6);
  });
});

describe("computeTaxSavings", () => {
  it("returns $0 when the standard deduction wins (small loan, no-tax state)", () => {
    // MFJ itemized = 2000 prop tax + 3000 interest = 5000 < 32200 std → no benefit
    const t = computeTaxSavings({ yearlyInc: 80000, married: "MFJ", taxState: "Texas", yearlyTax: 2000, loan: 100000, rate: 3 });
    expect(t.totalTaxSavings).toBe(0);
  });
  it("applies the $750k interest cap pro-rata ($800k loan → 93.75% deductible)", () => {
    const t = computeTaxSavings({ yearlyInc: 300000, married: "MFJ", taxState: "California", yearlyTax: 10000, loan: 800000, rate: 6.5 });
    expect(t.deductibleLoanPct).toBeCloseTo(750000 / 800000, 10);
    expect(t.totalMortInt).toBeCloseTo(52000, 5); // 800000 × 6.5% (year-1 estimate)
    expect(t.totalTaxSavings).toBeGreaterThan(0);
  });
  it("takes year-1 interest from the schedule when given, and falls back to loan x rate", () => {
    // $720k at 6.5% over 30 years: the balance falls every month, so the first
    // twelve payments carry $46,563 of interest, not the flat $46,800.
    const pi = calcPI(720000, 6.5, 30);
    const y1 = firstYearInterest({ loan: 720000, mr: 6.5 / 1200, pi });
    expect(y1).toBeCloseTo(46563, -1);
    const base = { yearlyInc: 300000, married: "MFJ", taxState: "California", yearlyTax: 10000, loan: 720000, rate: 6.5 };
    expect(computeTaxSavings({ ...base, yearOneInterest: y1 }).totalMortInt).toBeCloseTo(y1, 6);
    expect(computeTaxSavings({ ...base, yearOneInterest: 0 }).totalMortInt).toBeCloseTo(46800, 6);
    expect(computeTaxSavings({ ...base, yearOneInterest: NaN }).totalMortInt).toBeCloseTo(46800, 6);
    // interest-only (a flip or All In One payment) is exactly loan x rate
    expect(firstYearInterest({ loan: 720000, mr: 6.5 / 1200, pi: 720000 * 6.5 / 1200 })).toBeCloseTo(46800, 6);
  });
  it("never returns negative savings", () => {
    const t = computeTaxSavings({ yearlyInc: 0, married: "Single", taxState: "California", yearlyTax: 0, loan: 0, rate: 0 });
    expect(t.totalTaxSavings).toBeGreaterThanOrEqual(0);
  });

  // ── Sheet parity — "Blueprint Tax Section — Recap FINAL (Aug 13, 2026)" ──
  // Known-good checksums from the TEMPLATE - Blueprint sheet after the SALT
  // rebuild: federal on 2026 figures, California on 2026 FTB figures (moved from
  // 2025 on 2026-12-31; expected values worked out by hand from Schedules X / Y). The sheet's
  // scenario back-solves to a $750K loan at 6.5% with $13,642/yr property tax.
  const SHEET = { taxState: "California", yearlyTax: 13642, loan: 750000, rate: 6.5, taxYear: 2026 };
  it("Single $250K: renting side already itemizes on CA income tax (sheet checksums)", () => {
    const t = computeTaxSavings({ ...SHEET, yearlyInc: 250000, married: "Single" });
    expect(t.stStdDeduction).toBe(5900);
    expect(t.stateTaxBefore).toBeCloseTo(19018, -1);          // CA renting tax
    expect(t.fedDeductionBefore).toBeCloseTo(19018, -1);      // beats the $16,100 standard deduction
    expect(t.fedTaxBefore).toBeCloseTo(50369, -1);            // Federal renting
    expect(t.fedTaxAfter).toBeCloseTo(33058, -1);             // Federal owning
    expect(t.fedSavings).toBeCloseTo(17310, -1);              // $1,442/mo
    expect(t.saltCap).toBe(40400);
    expect(t.fedSalt).toBeCloseTo(13642 + 19018, -1);         // cap not binding
    expect(t.propTaxFedValue).toBeCloseTo(3274, -1);          // $273/mo
  });
  it("MFJ $250K: standard deduction beats capped SALT on the renting side (sheet checksums)", () => {
    const t = computeTaxSavings({ ...SHEET, yearlyInc: 250000, married: "MFJ" });
    expect(t.stStdDeduction).toBe(11800);
    expect(t.stateTaxBefore).toBeCloseTo(14787, -1);          // hand-verified vs FTB Schedule Y
    expect(t.fedDeductionBefore).toBe(32200);                 // Best Deduction (Renting) = standard
    expect(t.fedSavings).toBeCloseTo(10023, -1);              // $835/mo
  });
  it("Single $550K stress test: SALT cap phases out and property tax adds $0 federally", () => {
    const t = computeTaxSavings({ ...SHEET, yearlyInc: 550000, married: "Single" });
    expect(t.saltCap).toBe(26900);                            // 40,400 − 0.30 × 45,000
    expect(t.fedSalt).toBe(26900);                            // MIN snaps the bucket to the cap
    expect(t.saltUncapped).toBeGreaterThan(60000);
    expect(t.propTaxFedValue).toBe(0);                        // state income tax alone fills the cap
    expect(t.fedPropTax).toBe(0);
  });
  it("SALT cap floors at $10,000 and MFS gets half of everything", () => {
    const t = computeTaxSavings({ ...SHEET, yearlyInc: 2000000, married: "Single" });
    expect(t.saltCap).toBe(10000);
    const m = computeTaxSavings({ ...SHEET, yearlyInc: 300000, married: "MFS" });
    expect(m.saltCap).toBe(20200 - 0.3 * (300000 - 252500));
    expect(m.mortIntDeductLimit).toBe(375000);
    expect(m.stMortIntLimit).toBe(500000);
  });
  it("2027: the SALT cap and its income line are up 1%, with the 2027 brackets and standard deduction", () => {
    const at = (yearlyInc, married, taxYear = 2027) => computeTaxSavings({ ...SHEET, yearlyInc, married, taxYear });
    const t = at(300000, "MFJ");
    expect([t.fedTaxYear, t.saltBase, t.saltPhaseoutStart, t.saltCap]).toEqual([2027, 40804, 510050, 40804]);
    expect(t.fedStdDeduction).toBe(33200);
    expect(at(510050, "Single").saltCap).toBe(40804);
    expect(at(550000, "Single").saltCap).toBe(28819);         // 40,804 − 0.30 × 39,950
    expect(at(2000000, "MFJ").saltCap).toBe(10000);
    const m = at(300000, "MFS");
    expect([m.saltBase, m.saltPhaseoutStart, m.saltFloor]).toEqual([20402, 255025, 5000]);
    expect(m.saltCap).toBe(Math.round(20402 - 0.3 * (300000 - 255025)));
  });
  it("2027 bracket tables reproduce the tax the IRS prints at each step (Rev. Proc. 2026-35)", () => {
    const top = { Single: [661375, 199237.75], MFJ: [793650, 213290.5], MFS: [396825, 106645.25], HOH: [661350, 197360] };
    for (const [status, [income, tax]] of Object.entries(top)) {
      // Bracket floors carry the table's +$1 convention, so a few cents a step.
      expect(Math.abs(progressiveTax(income, fedTaxTable(2027).brackets[status]) - tax)).toBeLessThan(2);
    }
  });
  it("the cap rises 1% a year through 2029 and is a flat $10,000 from 2030", () => {
    expect(saltLimits(2028, "MFJ")).toEqual({ base: 41212, phaseStart: 515151, floor: 10000 });
    expect(saltLimits(2029, "Single").base).toBe(41624);
    expect(saltLimits(2030, "MFJ")).toEqual({ base: 10000, phaseStart: null, floor: 10000 });
    expect(saltLimits(2035, "MFS").base).toBe(5000);
    expect(computeTaxSavings({ ...SHEET, yearlyInc: 250000, married: "MFJ", taxYear: 2030 }).saltCap).toBe(10000);
  });
  it("California allows interest on $1M of debt where federal stops at $750K", () => {
    const t = computeTaxSavings({ ...SHEET, yearlyInc: 300000, married: "MFJ", loan: 1200000 });
    expect(t.deductibleLoanPct).toBeCloseTo(750000 / 1200000, 10);
    expect(t.stateDeductibleLoanPct).toBeCloseTo(1000000 / 1200000, 10);
    expect(t.stateMortInt).toBeGreaterThan(t.fedMortInt);
    const tx = computeTaxSavings({ ...SHEET, taxState: "Texas", yearlyInc: 300000, married: "MFJ" });
    expect(tx.stateIncomeTax).toBe(0);                        // no-tax state: SALT is property tax only
    expect(tx.fedSalt).toBe(13642);
    expect(tx.fedDeductionBefore).toBe(32200);
  });
});

// ── 7+8. Prop 19 — basis transfer rules ──────────────────────────────────────
describe("computeProp19", () => {
  const base = {
    autoCountyRate: 0.012, rateOverridePct: 0, oldTaxableValue: 200000,
    oldSalePrice: 1000000, isPrimary: true, fixedAssessments: 0,
    transfersUsed: 0, saleDate: "", purchaseDate: "", isCalifornia: true,
  };
  it("equal-or-lesser replacement keeps the old Prop 13 base 1:1", () => {
    const p = computeProp19({ ...base, replacementPrice: 900000 });
    expect(p.sameOrLower).toBe(true);
    expect(p.newTaxableValue).toBe(200000);
    // (200000 − 7000 exemption) × 1.2% = 2,316/yr vs (900000−7000)×1.2% = 10,716
    expect(p.prop19Annual).toBeCloseTo(2316, 5);
    expect(p.annualSavings).toBeCloseTo(10716 - 2316, 5);
  });
  it("greater-value replacement adds ONLY the price difference to the old base", () => {
    const p = computeProp19({ ...base, replacementPrice: 1500000 });
    expect(p.sameOrLower).toBe(false);
    expect(p.newTaxableValue).toBe(200000 + 500000); // old base + (1.5M − 1.0M)
  });
  it("730-day window: 729 days OK, 731 days warns (local-midnight parsing, L-6)", () => {
    const ok = computeProp19({ ...base, replacementPrice: 900000, saleDate: "2025-01-01", purchaseDate: "2026-12-31" }); // 729 days
    expect(ok.warnings.join(" ")).not.toMatch(/730/);
    const bad = computeProp19({ ...base, replacementPrice: 900000, saleDate: "2024-01-01", purchaseDate: "2026-01-01" }); // 731 days (2024 leap)
    expect(bad.warnings.join(" ")).toMatch(/730/);
  });
});

// ── 9. LTV / DTI guards ───────────────────────────────────────────────────────
describe("computeLTV / computeDTI guards", () => {
  it("LTV returns 0 (not NaN/Infinity) when value is 0", () => {
    expect(computeLTV(100000, 0)).toBe(0);
    expect(computeLTV(850000, 1000000)).toBeCloseTo(0.85, 10);
  });
  it("DTI returns null (not 0) when income is unknown — UI shows '—'", () => {
    expect(computeDTI(5000, 0)).toBeNull();
    expect(computeDTI(5000, -1)).toBeNull();
  });
});

// ── 10. DTI display regression (audit C-2: '43%' not '0.4%') ─────────────────
describe("DTI fraction → percent display", () => {
  it("$6,785 payment on $25,000/mo income renders 27.1%, not 0.3%", () => {
    const dti = computeDTI(6785, 25000);
    expect(dti).toBeCloseTo(0.2714, 4);              // the fraction
    expect(((dti ?? 0) * 100).toFixed(1) + "%").toBe("27.1%"); // the display (C-2 fix)
  });
});

// ── bonus: balance + toMonthly sanity ────────────────────────────────────────
describe("balances and income frequency", () => {
  it("balance after 0 payments = full loan; after all payments ≈ 0", () => {
    expect(calcBalance(300000, 6, 30, 0)).toBeCloseTo(300000, 6);
    expect(calcBalance(300000, 6, 30, 360)).toBeCloseTo(0, 6);
    expect(balanceAfter(300000, 0.005, 360, 360)).toBeCloseTo(0, 6);
  });
  it("toMonthly converts every supported frequency", () => {
    expect(toMonthly(120000, "Annual")).toBe(10000);
    expect(toMonthly(60000, "Bi-Annual")).toBe(10000);
    expect(toMonthly(30000, "Quarterly")).toBe(10000);
    expect(toMonthly(5000, "Semi-Monthly")).toBe(10000);
    expect(toMonthly(4615.38, "Bi-Weekly")).toBeCloseTo(10000, 0);
    expect(toMonthly(50, "Hourly")).toBeCloseTo(8666.67, 1); // 50×2080/12
    expect(toMonthly(10000, "Monthly")).toBe(10000);
  });
});

// ── 11. Temporary buydown (B2) — 2-1 / 1-0 / 1-1 / 3-2-1 escrow subsidy math ───────
describe("calcTempBuydown", () => {
  // $500k @ 6.5% / 30yr — hand-checked reference values (±$2 on the totals);
  // internal consistency asserted against calcPI's own outputs so a rounding
  // tweak in calcPI can't silently drift these tests.
  const loan = 500000, note = 6.5, term = 30;
  const notePI = calcPI(loan, note, term); // ≈ 3160.34

  it("2-1: yr1 @ 4.5% ≈ $2,533.43, yr2 @ 5.5% ≈ $2,838.95, total ≈ $11,379.6", () => {
    const b = calcTempBuydown(loan, note, term, "2-1");
    expect(b.notePI).toBeCloseTo(notePI, 6);
    expect(b.notePI).toBeCloseTo(3160.34, 1);
    expect(b.years).toHaveLength(2);
    expect(b.years[0].rate).toBe(4.5);
    expect(b.years[0].pi).toBeCloseTo(2533.43, 1);
    expect(b.years[0].monthlySavings).toBeCloseTo(626.91, 1);
    expect(b.years[1].rate).toBe(5.5);
    expect(b.years[1].pi).toBeCloseTo(2838.95, 1);
    expect(b.years[1].monthlySavings).toBeCloseTo(321.39, 1);
    expect(Math.abs(b.totalCost - 11379.6)).toBeLessThan(2);
    // consistency: totalCost is exactly the sum of annual savings from calcPI
    const expected = b.years.reduce((s, y) => s + (notePI - calcPI(loan, y.rate, term)) * 12, 0);
    expect(b.totalCost).toBeCloseTo(expected, 6);
  });

  it("1-0: single year @ 5.5%, total ≈ $3,856.7", () => {
    const b = calcTempBuydown(loan, note, term, "1-0");
    expect(b.years).toHaveLength(1);
    expect(b.years[0].rate).toBe(5.5);
    expect(b.years[0].annualSavings).toBeCloseTo((notePI - calcPI(loan, 5.5, term)) * 12, 6);
    expect(Math.abs(b.totalCost - 3856.7)).toBeLessThan(2);
  });

  it("1-1: two years both @ 5.5%, total = 2 × the 1-0 year", () => {
    const b = calcTempBuydown(loan, note, term, "1-1");
    expect(b.years).toHaveLength(2);
    expect(b.years.map(y => y.rate)).toEqual([5.5, 5.5]);
    expect(b.years.map(y => y.year)).toEqual([1, 2]);
    const one = calcTempBuydown(loan, note, term, "1-0");
    expect(b.totalCost).toBeCloseTo(one.totalCost * 2, 6);
  });

  it("unknown type: no buydown years, zero cost, no throw", () => {
    const b = calcTempBuydown(loan, note, term, "9-9");
    expect(b.years).toEqual([]);
    expect(b.totalCost).toBe(0);
  });

  it("3-2-1: three descending cuts, years numbered 1..3", () => {
    const b = calcTempBuydown(loan, note, term, "3-2-1");
    expect(b.years.map(y => y.rate)).toEqual([3.5, 4.5, 5.5]);
    expect(b.years.map(y => y.year)).toEqual([1, 2, 3]);
    // deeper cut in yr1 must save more than yr2, yr2 more than yr3
    expect(b.years[0].monthlySavings).toBeGreaterThan(b.years[1].monthlySavings);
    expect(b.years[1].monthlySavings).toBeGreaterThan(b.years[2].monthlySavings);
  });

  it("clamps at 0% when the cut exceeds the note rate (2.5% note, 3-2-1)", () => {
    const b = calcTempBuydown(400000, 2.5, 30, "3-2-1");
    expect(b.years[0].rate).toBe(0);
    expect(b.years[0].pi).toBeCloseTo(400000 / 360, 6); // calcPI 0%-rate straight-line
    expect(b.years[1].rate).toBeCloseTo(0.5, 10);
  });

  it("zero loan yields all-zero payments and zero cost", () => {
    const b = calcTempBuydown(0, 6.5, 30, "2-1");
    expect(b.notePI).toBe(0);
    expect(b.totalCost).toBe(0);
  });
});

// ── Variable-income averaging — declining-income protection ─────────────────
// Guards the drift that shipped: the Income tab applied the Fannie/Freddie
// declining collapse but the qualifying-income aggregation didn't, so DTI ran
// optimistic for declining-income borrowers (py1=40k, py2=50k showed
// $3,333/mo on Income but fed $3,750/mo into DTI). Both now import this.
describe("isDecliningIncome", () => {
  it("true only when both years entered and year-2 exceeds year-1", () => {
    expect(isDecliningIncome(40000, 50000)).toBe(true);
    expect(isDecliningIncome(50000, 40000)).toBe(false);
    expect(isDecliningIncome(50000, 50000)).toBe(false);
  });
  it("a missing year never counts as declining", () => {
    expect(isDecliningIncome(0, 50000)).toBe(false);
    expect(isDecliningIncome(40000, 0)).toBe(false);
    expect(isDecliningIncome("", 50000)).toBe(false);
  });
});

describe("computeIncomeMethods", () => {
  // Year-to-date methods are dollars ÷ months: 6 months of YTD beside a full
  // prior year is 18 months of pay, not two "years" averaged.
  const base = { ytd: 24000, py1: 40000, py2: 50000, monthsElapsed: 6 };

  it("declining (py2 > py1): 2-year methods collapse to most recent year", () => {
    const m = computeIncomeMethods(base);
    expect(m["2Y+"]).toBe(40000);              // NOT (40k+50k)/2 = 45k
    expect(m["2Y_YTD"] / 12).toBeCloseTo((40000 + 24000) / 18, 6); // 2025 + YTD over 18 months, 2024 left out
    // the live repro: $40k declining "2Y+" must be $3,333/mo, not $3,750
    expect(m["2Y+"] / 12).toBeCloseTo(3333.33, 1);
  });

  it("declining leaves the 1-year methods untouched", () => {
    const m = computeIncomeMethods(base);
    expect(m["1Y+"]).toBe(40000);
    expect(m["1Y_YTD"] / 12).toBeCloseTo((40000 + 24000) / 18, 6);
  });

  it("rising (py1 ≥ py2): true 2-year averages", () => {
    const m = computeIncomeMethods({ ytd: 26000, py1: 50000, py2: 40000, monthsElapsed: 6 });
    expect(m["2Y+"]).toBe(45000);
    expect(m["2Y_YTD"] / 12).toBeCloseTo((50000 + 40000 + 26000) / 30, 6); // 30 months of pay
  });

  it("string inputs and missing fields coerce safely", () => {
    const m = computeIncomeMethods({ ytd: "", py1: "40000", py2: "50000", monthsElapsed: 6 });
    expect(m["2Y+"]).toBe(40000);      // declining still detected from strings
    expect(m["1Y_YTD"] / 12).toBeCloseTo(40000 / 18, 6);   // no YTD typed: $0 over its 6 months
  });

  it("monthsElapsed floors at 1 (no divide-by-zero on January YTD)", () => {
    const m = computeIncomeMethods({ ytd: 5000, py1: 60000, py2: 0, monthsElapsed: 0 });
    expect(m["1Y_YTD"] / 12).toBeCloseTo((60000 + 5000) / 13, 6); // 13 months of pay
  });

  it("Chris 2026-12-02: 2-yr + YTD through Nov 22 divides by 34.7 months, not 3 years", () => {
    const months = 10 + 22 / 30;
    const m = computeIncomeMethods({ ytd: 44830.37, py1: 35000, py2: 30000, monthsElapsed: months });
    expect(m["2Y_YTD"] / 12).toBeCloseTo(109830.37 / (24 + months), 6);
    expect(m["2Y_YTD"] / 12).toBeCloseTo(3162.1, 1);
    expect(m["1Y_YTD"] / 12).toBeCloseTo(79830.37 / (12 + months), 6);
  });
});

describe("YTD running below last year (2026-11-29)", () => {
  it("Dallas Dean: annual bonus 72.5k → 102.5k → 75k YTD qualifies at 6,250/mo on every method", () => {
    const m = computeIncomeMethods({ ytd: 75000, py1: 102500, py2: 72500, monthsElapsed: 11, lumpSum: true });
    for (const k of ["1Y+", "2Y+", "1Y_YTD", "2Y_YTD"]) expect(m[k] / 12).toBe(6250);
    expect(incomeDecline({ ytd: 75000, py1: 102500, py2: 72500, monthsElapsed: 11, lumpSum: true }))
      .toEqual({ kind: "ytd", fromAnnual: 102500, toAnnual: 75000 });
  });
  it("uses the annualized YTD for income earned through the year", () => {
    const m = computeIncomeMethods({ ytd: 20000, py1: 60000, py2: 50000, monthsElapsed: 6 });
    expect(m["2Y+"]).toBe(40000);
  });
  it("no decline when YTD is on pace or not entered", () => {
    expect(incomeDecline({ ytd: 30000, py1: 60000, py2: 50000, monthsElapsed: 6 })).toBe(null);
    expect(incomeDecline({ ytd: 0, py1: 60000, py2: 50000, monthsElapsed: 6 })).toBe(null);
    expect(incomeDecline({ ytd: 0, py1: 40000, py2: 50000, monthsElapsed: 6 }).kind).toBe("prior");
  });
});

describe("computePassiveLossAllowance (§469i)", () => {
 const run = (magi, loss = 50000, married = "MFJ") => computePassiveLossAllowance({ magi, loss, married });

 it("gives the full $25K below the phase-out", () => {
  expect(run(80000).allowance).toBe(25000);
  expect(run(100000).allowance).toBe(25000);
 });

 it("burns off at 50 cents per dollar through the band", () => {
  expect(run(110000).allowance).toBe(20000);
  expect(run(130000).allowance).toBe(10000);
  expect(run(140000).allowance).toBe(5000);
 });

 it("is zero at and above $150K — the case the old copy got wrong", () => {
  expect(run(150000).allowance).toBe(0);
  expect(run(162000).allowance).toBe(0);
  expect(run(500000).allowance).toBe(0);
 });

 it("suspends whatever it cannot deduct, losing nothing", () => {
  const r = run(162000, 76904);
  expect(r.deductibleNow).toBe(0);
  expect(r.suspended).toBe(76904);
  const mid = run(130000, 76904);
  expect(mid.deductibleNow + mid.suspended).toBe(76904);
 });

 it("never deducts more than the loss itself", () => {
  const r = run(80000, 4000);
  expect(r.deductibleNow).toBe(4000);
  expect(r.suspended).toBe(0);
 });

 it("halves the allowance and the band for MFS", () => {
  expect(run(40000, 50000, "MFS").allowance).toBe(12500);
  expect(run(60000, 50000, "MFS").allowance).toBe(7500);
  expect(run(75000, 50000, "MFS").allowance).toBe(0);
 });

 it("handles a zero loss and junk input without throwing", () => {
  expect(run(120000, 0).deductibleNow).toBe(0);
  expect(computePassiveLossAllowance({ magi: NaN, loss: NaN }).suspended).toBe(0);
 });
});

describe("annual bonus YTD (lump sum)", () => {
  it("counts an annual bonus's YTD as the year's amount, not annualized", () => {
    // $30k bonus paid in March, 9 months elapsed: YTD is $30k, not $40k
    const lump = computeIncomeMethods({ ytd: 30000, py1: 30000, py2: 24000, monthsElapsed: 9, lumpSum: true });
    expect(lump["1Y_YTD"]).toBe(30000);
    expect(lump["2Y_YTD"]).toBe(28000);
    const even = computeIncomeMethods({ ytd: 30000, py1: 30000, py2: 24000, monthsElapsed: 9 });
    expect(even["1Y_YTD"] / 12).toBeCloseTo(60000 / 21, 6); // 12 + 9 months of pay
  });
});

// ── Rate & Points breakeven ladder (2026-09-11) ─────────────────────────────
// Expected values are the sheet's own cells ($650k, 30yr, 15% bracket, real
// 70.01–75% LTV pricing) so a drift from the sheet fails loudly.
import { computeRateLadder, compareRungs, breakevenBand, scaffoldRateLadder } from "./finance.js";
describe("rate ladder", () => {
  const rungs = [
    { rate: 7.000, pts: 0.016 }, { rate: 6.875, pts: 0.638 }, { rate: 6.750, pts: 1.309 },
    { rate: 6.625, pts: 1.222 }, { rate: 6.500, pts: 1.628 }, { rate: 6.375, pts: 2.366 },
  ];
  const opts = { loan: 650000, termYears: 30, rungs, baseIdx: 0, holdMonths: 60, taxRate: 0.15, deductPct: 1 };

  it("reference row 7.000% → 6.875%: sheet pieces match, but the lost write-off is recurring (65 → 78 mo)", () => {
    const r = computeRateLadder(opts).rows[1];
    // pre-tax pieces, sheet parity
    expect(r.delta).toBeCloseTo(54.43, 1);
    expect(r.cost).toBeCloseTo(4043, 0);
    expect(r.postTaxCost).toBeCloseTo(3436.55, 0);
    expect(r.writeOffLost).toBeCloseTo(121.875, 1); // per year
    // engine: the write-off comes out of the monthly savings, not the upfront cost
    expect(r.writeOffMonthly).toBeCloseTo(10.16, 1);
    expect(r.netDelta).toBeCloseTo(44.27, 1);
    expect(r.netCost).toBeCloseTo(3436.55, 0);
    expect(Math.round(r.breakeven)).toBe(78); // the sheet says 65 by adding one year of write-off once
  });
  it("with no tax basis the after-tax and pre-tax deltas are identical", () => {
    const r = computeRateLadder({ ...opts, taxRate: 0 }).rows[1];
    expect(r.netDelta).toBeCloseTo(r.delta, 6);
    expect(r.writeOffMonthly).toBe(0);
    expect(r.netCost).toBeCloseTo(r.cost, 6);
  });
  it("flags 6.750% as dominated by 6.625% (cheaper AND lower) instead of printing −7 months", () => {
    const rows = computeRateLadder(opts).rows;
    expect(rows[2].rate).toBe(6.75);
    expect(rows[2].dominated).toBe(true);
    expect(rows[2].dominatedBy).toBe(6.625);
    // 6.625% steps from 6.875%, skipping the dominated rung
    expect(rows[3].step.delta).toBeCloseTo(108.02, 1);
  });
  it("ROI at N months equals (N − breakeven) × after-tax delta ÷ net", () => {
    const r = computeRateLadder({ ...opts, holdMonths: 120 }).rows[1];
    const sheet = (120 - r.breakeven) * r.netDelta / r.netCost;
    expect(r.roiAtHold).toBeCloseTo(sheet, 6);
  });
  it("sweet spot moves with the hold: none at 3 yrs, 6.500% at 5 and 8 yrs, 6.375% at 10 yrs", () => {
    // At a 33.3% basis the recurring write-off pushes the 6.375% marginal step
    // past 8 years; it used to clear at 8 when the write-off was one-time.
    const tax = { ...opts, taxRate: 0.333 };
    expect(computeRateLadder({ ...tax, holdMonths: 36 }).spot).toBeNull();
    expect(computeRateLadder({ ...tax, holdMonths: 60 }).spot.rate).toBe(6.5);
    expect(computeRateLadder({ ...tax, holdMonths: 96 }).spot.rate).toBe(6.5);
    expect(computeRateLadder({ ...tax, holdMonths: 120 }).spot.rate).toBe(6.375);
  });
  it("a lender credit has no tax effect; refi points get no upfront offset", () => {
    const credit = compareRungs({ rate: 6.5, pts: 0 }, { rate: 6.625, pts: -0.5 }, { loan: 650000, taxRate: 0.24 });
    expect(credit.cost).toBe(-3250);
    expect(credit.postTaxCost).toBe(-3250);
    expect(credit.breakeven).toBeGreaterThan(0); // months until the higher payment eats the credit
    const refi = compareRungs({ rate: 6.5, pts: 0 }, { rate: 6.375, pts: 0.5 }, { loan: 650000, taxRate: 0.24, pointsDeductible: false });
    expect(refi.postTaxCost).toBe(3250);
  });
  it("stepping off a lender credit only deducts the points actually paid", () => {
    const o = { loan: 1040000, taxRate: 0.24 };
    // credit → par: gives up $5,200 of credit, pays no points → no offset
    const toPar = compareRungs({ rate: 7.0, pts: -0.5 }, { rate: 6.875, pts: 0 }, o);
    expect(toPar.cost).toBeCloseTo(5200, 6);
    expect(toPar.postTaxCost).toBeCloseTo(5200, 6);
    // credit → 1 pt: $15,600 more, but only the $10,400 of points deducts
    const toPts = compareRungs({ rate: 7.0, pts: -0.5 }, { rate: 6.625, pts: 1.0 }, o);
    expect(toPts.cost).toBeCloseTo(15600, 6);
    expect(toPts.postTaxCost).toBeCloseTo(15600 - 10400 * 0.24, 6);
    // par → points: the whole cost deducts
    const pp = compareRungs({ rate: 6.875, pts: 0 }, { rate: 6.75, pts: 0.5 }, o);
    expect(pp.postTaxCost).toBeCloseTo(5200 * 0.76, 6);
  });
  it("jumbo: the points offset is capped by deductPct like the interest write-off", () => {
    // $1.5M loan, $750K cap → half the points deduct
    const j = compareRungs({ rate: 6.875, pts: 0 }, { rate: 6.75, pts: 0.5 }, { loan: 1500000, taxRate: 0.24, deductPct: 0.5 });
    expect(j.cost).toBeCloseTo(7500, 6);
    expect(j.postTaxCost).toBeCloseTo(7500 - 7500 * 0.5 * 0.24, 6);
  });
  it("every rung compares to the rate above it, par or not (Chris's sheet)", () => {
    const rungs2 = [{ rate: 7.125, pts: -0.9 }, { rate: 7.0, pts: -0.5 }, { rate: 6.875, pts: 0 }, { rate: 6.75, pts: 0.5 }];
    const L = computeRateLadder({ loan: 1040000, termYears: 30, rungs: rungs2, baseIdx: 2, holdMonths: 36, taxRate: 0 });
    const [r7125, r7, par, r675] = L.rows;
    expect(par.isBase).toBe(true);
    expect(r7125.step).toBeNull(); // the top rate starts the walk
    expect(r7.stepFrom).toBe(7.125);
    expect(r7.stepDir).toBe("down");
    expect(par.stepFrom).toBe(7.0);
    // par gives up $5,200 of credit for $87.09 a month less: 60 months
    expect(par.step.cost).toBeCloseTo(5200, 6);
    expect(Math.round(par.step.breakeven)).toBe(60);
    expect(r675.stepDir).toBe("down");
    expect(r675.stepFrom).toBe(6.875);
    // 3-yr hold: the credit outlasts it, so the credit is the pick
    expect(L.creditPick.rate).toBe(7.125);
  });
  it("equity at hold: the lower rate has paid down more principal", () => {
    const r = computeRateLadder({ ...opts, holdMonths: 84 }).rows[4];
    expect(r.equityAtHold).toBeGreaterThan(4000);
    expect(r.equityAtHold).toBeLessThan(6000);
  });
  it("bands follow the Breakeven Key", () => {
    expect(breakevenBand(12).key).toBe("nobrainer");
    expect(breakevenBand(30).key).toBe("sense");
    expect(breakevenBand(40).key).toBe("situational");
    expect(breakevenBand(70).key).toBe("hold");
    expect(breakevenBand(null).key).toBe("none");
  });
  it("scaffold builds eighth-point rungs around par", () => {
    const s = scaffoldRateLadder(6.5);
    expect(s.map(r => r.rate)).toEqual([6.875, 6.75, 6.625, 6.5, 6.375, 6.25, 6.125]);
    expect(s[3].pts).toBe(0); // par in the middle
    expect(s[0].pts).toBeLessThan(0);
  });
});

describe("shortTermGainFedTax", () => {
  it("stacks the gain on top of other income", () => {
    // Single, $116,100 income → $100,000 taxable. The gain takes it to $150,000:
    // (105,700 − 100,000) × 22% + (150,000 − 105,701) × 24% = 1,254 + 10,631.76
    expect(shortTermGainFedTax(50000, 116100, "Single", 2026)).toBeCloseTo(11885.76, 2);
  });
  it("lets the standard deduction absorb the first dollars when there's no income", () => {
    // Single, $0 income, $50,000 gain → $33,900 taxable:
    // 12,400 × 10% + (33,900 − 12,401) × 12% = 1,240 + 2,579.88
    expect(shortTermGainFedTax(50000, 0, "Single", 2026)).toBeCloseTo(3819.88, 2);
  });
  it("uses the filing status brackets", () => {
    // MFJ, $232,200 income → $200,000 taxable, $250,000 with the gain:
    // (211,400 − 200,000) × 22% + (250,000 − 211,401) × 24% = 2,508 + 9,263.76
    expect(shortTermGainFedTax(50000, 232200, "MFJ", 2026)).toBeCloseTo(11771.76, 2);
  });
  it("is $0 with no gain", () => {
    expect(shortTermGainFedTax(0, 200000, "Single", 2026)).toBe(0);
    expect(shortTermGainFedTax(-5000, 200000, "Single", 2026)).toBe(0);
  });
});

describe("longTermGainFedTax", () => {
  it("fills the 0% bracket before charging 15%", () => {
    // Single, $20,000 income → $3,900 taxable, $63,900 with the gain:
    // (63,900 − 49,450) × 15%
    expect(longTermGainFedTax(60000, 20000, "Single", 2026)).toBeCloseTo(2167.5, 2);
  });
  it("comes in under the short-term tax on the same sale", () => {
    expect(longTermGainFedTax(60000, 20000, "Single", 2026)).toBeLessThan(shortTermGainFedTax(60000, 20000, "Single", 2026));
  });
  it("charges a flat 15% when the whole gain sits in that bracket", () => {
    // Single, $116,100 income → $100,000 to $150,000 taxable
    expect(longTermGainFedTax(50000, 116100, "Single", 2026)).toBeCloseTo(7500, 2);
  });
  it("charges 20% only on the part above the top threshold", () => {
    // Single, $516,100 income → $500,000 to $600,000 taxable:
    // (545,500 − 500,000) × 15% + (600,000 − 545,500) × 20% = 6,825 + 10,900
    expect(longTermGainFedTax(100000, 516100, "Single", 2026)).toBeCloseTo(17725, 2);
  });
  it("uses the filing status thresholds", () => {
    // MFJ: $50,000 to $90,000 taxable stays under $98,900
    expect(longTermGainFedTax(40000, 82200, "MFJ", 2026)).toBe(0);
    // HOH: $0 to $70,000 taxable: (70,000 − 66,200) × 15%
    expect(longTermGainFedTax(70000, 24150, "HOH", 2026)).toBeCloseTo(570, 2);
    // MFS: $300,000 to $310,000 taxable: 6,850 × 15% + 3,150 × 20%
    expect(longTermGainFedTax(10000, 316100, "MFS", 2026)).toBeCloseTo(1657.5, 2);
  });
  it("lets the standard deduction absorb the first dollars", () => {
    // Single, $0 income → $43,900 taxable, all under $49,450
    expect(longTermGainFedTax(60000, 0, "Single", 2026)).toBe(0);
  });
});

describe("gains tax in 2027 (IRS Rev. Proc. 2026-35)", () => {
  it("uses the 2027 thresholds and standard deduction", () => {
    // Single, $16,600 income: $0 taxable before, $60,000 with the gain: (60,000 − 51,050) × 15%
    expect(longTermGainFedTax(60000, 16600, "Single", 2027)).toBeCloseTo(1342.5, 2);
    // MFJ, $633,200 income: $600,000 to $700,000 taxable: 33,600 × 15% + 66,400 × 20%
    expect(longTermGainFedTax(100000, 633200, "MFJ", 2027)).toBeCloseTo(18320, 2);
    // HOH: $0 to $70,000 taxable: (70,000 − 68,350) × 15%
    expect(longTermGainFedTax(70000, 24925, "HOH", 2027)).toBeCloseTo(247.5, 2);
    // MFS: $310,000 to $320,000 taxable: 6,800 × 15% + 3,200 × 20%
    expect(longTermGainFedTax(10000, 326600, "MFS", 2027)).toBeCloseTo(1660, 2);
    // Short-term, Single: $100,000 to $109,125 taxable, all at 22%
    expect(shortTermGainFedTax(9125, 116600, "Single", 2027)).toBeCloseTo(2007.5, 2);
  });
  it("uses the latest table when the year is left out or not published yet", () => {
    const now = longTermGainFedTax(100000, 60000, "Single", 2027);
    expect(longTermGainFedTax(100000, 60000, "Single")).toBe(now);
    expect(longTermGainFedTax(100000, 60000, "Single", 2031)).toBe(now);
  });
});

describe("gainNIIT", () => {
  it("taxes only the income above the threshold", () => {
    // Single, $150,000 + $103,875 = $253,875: 3.8% of the $53,875 over $200,000
    expect(gainNIIT(103875, 150000, "Single")).toBeCloseTo(2047.25, 2);
  });
  it("taxes the whole gain when other income is already over", () => {
    expect(gainNIIT(50000, 300000, "Single")).toBeCloseTo(1900, 2);
  });
  it("is $0 when income plus the gain stays under", () => {
    expect(gainNIIT(50000, 100000, "Single")).toBe(0);
    expect(gainNIIT(0, 500000, "Single")).toBe(0);
  });
  it("uses the filing status thresholds", () => {
    expect(gainNIIT(50000, 240000, "MFJ")).toBeCloseTo(1520, 2); // $40,000 over $250,000
    expect(gainNIIT(50000, 120000, "MFS")).toBeCloseTo(1710, 2); // $45,000 over $125,000
    expect(gainNIIT(20000, 190000, "HOH")).toBeCloseTo(380, 2); // $10,000 over $200,000
  });
});

describe("stateGainTax long-term breaks", () => {
  const lt = { longTerm: true, acquiredYear: 2020 };
  it("Arizona subtracts 25% of a long-term gain on a post-2011 purchase", () => {
    expect(stateGainTax(100000, 80000, "Arizona", "Single", lt)).toBeCloseTo(1875, 2); // $75,000 × 2.5%
    expect(stateGainTax(100000, 80000, "Arizona", "Single", { longTerm: true, acquiredYear: 2012 })).toBeCloseTo(1875, 2);
  });
  it("Arizona gives no subtraction on a pre-2012 purchase or a short-term gain", () => {
    expect(stateGainTax(100000, 80000, "Arizona", "Single", { longTerm: true, acquiredYear: 2011 })).toBeCloseTo(2500, 2);
    expect(stateGainTax(100000, 80000, "Arizona", "Single", { longTerm: false, acquiredYear: 2025 })).toBeCloseTo(2500, 2);
    expect(stateGainTax(100000, 80000, "Arizona", "Single")).toBeCloseTo(2500, 2);
  });
  it("Hawaii charges 7.25% when the gain sits above the ordinary part", () => {
    // Single, $108,000 income − $8,000 deduction = $100,000 taxable, $200,000 with the gain
    expect(stateGainTax(100000, 108000, "Hawaii", "Single", lt)).toBeCloseTo(7250, 2);
  });
  it("Hawaii taxes a short-term gain through the brackets", () => {
    // 25,000 × 7.6% + 49,999 × 7.9% + 24,999 × 8.25% = 1,900 + 3,949.92 + 2,062.42
    expect(stateGainTax(100000, 108000, "Hawaii", "Single", { longTerm: false })).toBeCloseTo(7912.34, 2);
  });
  it("Hawaii's worksheet keeps the first $48,000 at ordinary rates, then 7.25%", () => {
    // Single, $0 taxable before, $120,000 after. Tax on $48,000 (top of the 7.2% bracket)
    // = 2,538.91, plus $72,000 × 7.25% = 5,220. Ordinary on $120,000 would be 8,010.83, so the cap wins.
    expect(stateGainTax(120000, 8000, "Hawaii", "Single", lt)).toBeCloseTo(7758.91, 2);
  });
  it("Hawaii's worksheet stays with ordinary tax when the gain never clears the floor", () => {
    // Single, $0 to $40,000 taxable: all of it sits under the $48,000 floor, so the
    // 7.25% line never applies and the answer is plain ordinary tax, 1,962.91.
    expect(stateGainTax(40000, 8000, "Hawaii", "Single", lt)).toBeCloseTo(1962.91, 2);
  });
  it("Hawaii uses the filing status schedule, deduction and floor", () => {
    // MFJ, $16,000 income less the $16,000 deduction, $240,000 gain: 5,078.11 + $144,000 × 7.25%
    expect(stateGainTax(240000, 16000, "Hawaii", "MFJ", lt)).toBeCloseTo(15518.11, 2);
    // HOH, $12,000 income less the $12,000 deduction, $180,000 gain:
    // tax on $72,000 = 3,808.51, plus $108,000 × 7.25% = 7,830
    expect(stateGainTax(180000, 12000, "Hawaii", "HOH", lt)).toBeCloseTo(11638.51, 2);
  });
  it("describes the break that applied", () => {
    expect(stateGainBreakNote(100000, 80000, "Arizona", "Single", lt)).toBe("after Arizona's 25% long-term subtraction");
    expect(stateGainBreakNote(100000, 80000, "Arizona", "Single", { longTerm: true, acquiredYear: 2011 })).toBe("with no 25% subtraction on a purchase before 2012");
    expect(stateGainBreakNote(100000, 108000, "Hawaii", "Single", lt)).toBe("with Hawaii's 7.25% long-term cap");
    expect(stateGainBreakNote(40000, 8000, "Hawaii", "Single", lt)).toBeNull();
    expect(stateGainBreakNote(100000, 108000, "Hawaii", "Single", { longTerm: false })).toBeNull();
    expect(stateGainBreakNote(100000, 80000, "California", "Single", lt)).toBeNull();
  });
});

describe("stateGainTax", () => {
  it("stacks the gain through the state brackets", () => {
    // CA Single, $20,000 income − $5,900 deduction = $14,100 taxable, $74,100 with the gain:
    // $3,055.68 by hand from Schedule X, less a few cents at the bracket edges
    expect(Math.abs(stateGainTax(60000, 20000, "California", "Single") - 3055.68)).toBeLessThan(0.5);
  });
  it("matches the bracket rate when the whole gain sits in one bracket", () => {
    expect(stateGainTax(103875, 150000, "California", "Single")).toBeCloseTo(9660.375, 2);
  });
  it("uses the filing status brackets and deduction", () => {
    // CA MFJ, $111,800 income → $100,000 to $200,000 taxable:
    // (118,996 − 100,000) × 6% + (150,394 − 118,996) × 8% + (200,000 − 150,394) × 9.3% = 8,264.96
    expect(Math.abs(stateGainTax(100000, 111800, "California", "MFJ") - 8264.96)).toBeLessThan(0.5);
    // CA HOH has its own schedule (Z): $0 to $22,927 at 1%
    expect(stateGainTax(22927, 11800, "California", "HOH")).toBeCloseTo(229.27, 2);
  });
  it("lets the state deduction absorb the first dollars", () => {
    expect(stateGainTax(5000, 0, "California", "Single")).toBe(0);
  });
  it("charges flat states on the whole gain, whatever the income", () => {
    expect(stateGainTax(100000, 300000, "Colorado", "Single")).toBeCloseTo(4400, 2);
  });
  it("adds a surtax only on the part above its threshold", () => {
    expect(stateGainTax(100000, 100000, "Massachusetts", "Single")).toBeCloseTo(5000, 2);
    // $1,007,750 + $200,000: 5% of $200,000 + 4% of the $100,000 over $1,107,750
    expect(stateGainTax(200000, 1007750, "Massachusetts", "Single")).toBeCloseTo(14000, 2);
    expect(stateGainTax(100000, 1200000, "Massachusetts", "Single")).toBeCloseTo(9000, 2);
  });
  it("is $0 with no state tax, an unknown state or no gain", () => {
    expect(stateGainTax(100000, 300000, "Alaska", "Single")).toBe(0);
    expect(stateGainTax(100000, 300000, "Nowhere", "Single")).toBe(0);
    expect(stateGainTax(0, 300000, "California", "Single")).toBe(0);
  });
});

describe("2026 state table (2026-12-31)", () => {
  const home = { married: "Single", yearlyTax: 12000, loan: 600000, rate: 6.5, taxYear: 2027 }; // $51,000 of write-offs
  it("every state is on 2026, with brackets that climb and end open", () => {
    expect(Object.keys(STATE_TAX)).toHaveLength(51);
    for (const [name, st] of Object.entries(STATE_TAX)) {
      if (st.type === "none") continue;
      expect(st.year, name).toBe(2026);
      if (st.type === "flat") { expect(st.rate, name).toBeGreaterThan(0.02); continue; }
      for (const k of ["s", "m", "h", "p"]) {
        if (!st[k]) continue;
        expect(st[k].at(-1).max, name).toBe(Infinity);
        st[k].forEach((b, i) => { if (i) { expect(b.max, name).toBeGreaterThan(st[k][i - 1].max); expect(b.rate, name).toBeGreaterThan(st[k][i - 1].rate); } });
      }
    }
  });
  it("a flat state's own deduction is on both sides, so only the write-offs above it save", () => {
    // Arizona, $200,000: $10,000 of income and property tax + $39,000 of interest, less $16,100, × 2.5%
    expect(computeTaxSavings({ ...home, yearlyTax: 9000, yearlyInc: 200000, taxState: "Arizona" }).stateSavings).toBeCloseTo(822.5, 2);
    // Write-offs under the deduction save nothing
    expect(computeTaxSavings({ ...home, loan: 50000, yearlyTax: 2000, yearlyInc: 200000, taxState: "Arizona" }).stateSavings).toBe(0);
  });
  it("Arizona's $10,000 holds its own income tax and the property tax together", () => {
    const t = computeTaxSavings({ ...home, yearlyInc: 200000, taxState: "Arizona" });
    expect(t.stateIncomeTax).toBeCloseTo(4597.5, 2);
    expect(t.statePropTax).toBeCloseTo(5402.5, 2);
    expect(t.statePropFull).toBe(false);
  });
  it("Colorado: over $300,000 of income the home saves no state tax", () => {
    expect(computeTaxSavings({ ...home, yearlyInc: 300000, taxState: "Colorado" }).stateSavings).toBeCloseTo((51000 - 16100) * 0.044, 2);
    const t = computeTaxSavings({ ...home, yearlyInc: 300001, taxState: "Colorado" });
    expect(t.stateSavings).toBe(0);
    expect(t.stStdDeduction).toBe(1000);
    expect(t.stateAddbackOver).toBe(300000);
  });
  it("South Carolina: no itemizing, and a deduction that runs out with income", () => {
    const t = computeTaxSavings({ ...home, yearlyInc: 67500, taxState: "South Carolina" });
    expect(t.stStdDeduction).toBeCloseTo(7500, 2); // halfway from $40,000 to $95,000
    expect(Math.abs(t.stateTaxBefore - 2160)).toBeLessThan(0.5); // 30,000 × 1.99% + 30,000 × 5.21%
    expect(t.stateSavings).toBe(0);
    expect(t.stateNoItemize).toBe(true);
    expect(computeTaxSavings({ ...home, yearlyInc: 95000, taxState: "South Carolina" }).stStdDeduction).toBe(0);
  });
  it("married separate uses its own table where the state prints one", () => {
    expect(stateBrackets(STATE_TAX["West Virginia"], "MFS")[0].max).toBe(5000);
    expect(stateBrackets(STATE_TAX.California, "MFS")).toBe(STATE_TAX.California.s);
  });
});

describe("computeTaxSavings: a home owned today (Chris 2026-12-06)", () => {
  const base = { yearlyInc: 400000, married: "MFJ", taxState: "California", yearlyTax: 15695, loan: 960000, rate: 7.375 };
  it("no current home changes nothing", () => {
    const a = computeTaxSavings(base), b = computeTaxSavings({ ...base, current: null });
    expect(b.totalTaxSavings).toBe(a.totalTaxSavings);
    expect(b.hasCurrentHome).toBe(false);
    expect(b.curMortInt).toBe(0);
    expect(b.curSaltUncapped).toBe(a.stateIncomeTax);
    expect(b.stateDeductionBefore).toBe(a.stStdDeduction);
  });
  it("a current home's write-offs come off the before side, so savings shrink", () => {
    const rent = computeTaxSavings(base);
    const own = computeTaxSavings({ ...base, current: { yearlyTax: 9000, mortInt: 15000, loan: 500000 } });
    expect(own.stateIncomeTax).toBe(rent.stateIncomeTax); // SALT bucket figure is the same on both sides
    expect(own.fedTaxAfter).toBe(rent.fedTaxAfter);
    expect(own.stateTaxAfter).toBe(rent.stateTaxAfter);
    expect(own.fedTaxBefore).toBeLessThan(rent.fedTaxBefore);
    expect(own.stateTaxBefore).toBeLessThan(rent.stateTaxBefore);
    expect(own.totalTaxSavings).toBeLessThan(rent.totalTaxSavings);
    expect(own.totalTaxSavings).toBeCloseTo(own.fedSavings + own.stateSavings, 6);
    expect(own.curFedSalt).toBe(Math.min(9000 + own.stateIncomeTax, own.saltCap));
    expect(own.curFedItemized).toBeCloseTo(own.curFedSalt + 15000, 6);
    expect(own.curStateItemized).toBeCloseTo(24000, 6);
  });
  it("a current loan over the federal limit is prorated on its own balance", () => {
    const t = computeTaxSavings({ ...base, current: { yearlyTax: 0, mortInt: 30000, loan: 1000000 } });
    expect(t.curFedMortInt).toBeCloseTo(22500, 6);
    expect(t.curStateMortInt).toBeCloseTo(30000, 6);
  });
  it("moving to a smaller home reads as added tax, not zero", () => {
    const t = computeTaxSavings({ ...base, yearlyTax: 4000, loan: 200000, rate: 6, current: { yearlyTax: 15000, mortInt: 50000, loan: 700000 } });
    expect(t.totalTaxSavings).toBeLessThan(0);
  });
});
