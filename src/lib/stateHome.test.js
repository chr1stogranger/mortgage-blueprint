import { describe, it, expect } from "vitest";
import { STATE_HOME, stateHomeSide, stateHomeNote, minnesotaCut } from "./stateHome";
import { STATE_TAX, computeTaxSavings, stateStdDeduction } from "./finance";

// $12,000 of property tax and $39,000 of interest in every case.
const on = (taxState, more = {}) => computeTaxSavings({ yearlyInc: 200000, married: "Single", taxState, yearlyTax: 12000, loan: 600000, rate: 6.5, taxYear: 2026, ...more });
const small = { yearlyTax: 3000, loan: 100000 }; // $9,500: under every federal standard deduction
const fmt = (n) => "$" + Math.round(n).toLocaleString("en-US");
const noteFor = (state, more = {}) => { const t = on(state, more); return stateHomeNote({ state, married: "Single", income: more.yearlyInc || 200000, taxPaid: t.schedATax, side: t.stateSide, fmt }); };

describe("what a home takes off each state's tax", () => {
  it("every state with an income tax has a rule, and only those", () => {
    const taxed = Object.keys(STATE_TAX).filter((k) => STATE_TAX[k].type !== "none").sort();
    expect(Object.keys(STATE_HOME).sort()).toEqual(taxed);
  });
  it("no figure is ever broken, at any income, filing status or home", () => {
    for (const state of Object.keys(STATE_HOME)) for (const married of ["Single", "MFJ", "MFS", "HOH"]) for (const yearlyInc of [0, 60000, 180000, 420000, 900000, 3000000]) {
      const t = on(state, { married, yearlyInc });
      for (const k of ["stateSavings", "stateItemized", "statePropTax", "stateMortInt", "stateTaxAfter", "stateDeductionAfter"]) expect(Number.isFinite(t[k]), `${state} ${married} ${yearlyInc} ${k}`).toBe(true);
      expect(t.stateSavings, `${state} ${married} ${yearlyInc}`).toBeGreaterThanOrEqual(-0.01);
      expect(t.stateItemized).toBeGreaterThanOrEqual(0);
      expect(t.stateTaxAfter).toBeGreaterThanOrEqual(0);
    }
  });
  it("states with no write-off save nothing, and say so", () => {
    for (const s of ["Pennsylvania", "Rhode Island", "Ohio", "Massachusetts", "Louisiana", "South Carolina", "Vermont", "West Virginia", "Michigan", "Indiana"]) {
      expect(on(s).stateSavings, s).toBe(0);
      expect(noteFor(s), s).toBeTruthy();
    }
    expect(noteFor("Ohio").text).toContain("don't lower Ohio income tax");
  });
  it("Illinois gives back 5% of the property tax, up to an income line", () => {
    expect(on("Illinois").stateSavings).toBeCloseTo(600, 2);
    expect(on("Illinois", { yearlyInc: 250001 }).stateSavings).toBe(0);
    expect(on("Illinois", { yearlyInc: 400000, married: "MFJ" }).stateSavings).toBeCloseTo(600, 2);
  });
  it("Connecticut's $300 credit shrinks 15% a step", () => {
    expect(on("Connecticut", { yearlyInc: 60000 }).stateSavings).toBeCloseTo(210, 2); // $10,500 over = two steps
    expect(on("Connecticut").stateSavings).toBe(0);
  });
  it("New Jersey deducts property tax to $15,000 and no interest", () => {
    expect(on("New Jersey").stateSavings).toBeCloseTo(12000 * 0.0637, 1);
    expect(on("New Jersey", { yearlyTax: 22000 }).stateItemized).toBe(15000);
  });
  it("Indiana counts property tax only against another home, since renters deduct rent", () => {
    const t = on("Indiana", { yearlyTax: 2500, current: { yearlyTax: 1000, mortInt: 0, loan: 0 } });
    expect(t.stateDeductionAfter - t.stateDeductionBefore).toBe(1500);
  });
  it("Utah: 6% of the federal deduction, less 1.3% of income over $18,696", () => {
    expect(on("Utah").stateSavings).toBeCloseTo(51000 * 0.06 - (200000 - 18696) * 0.013, 2); // renting, the credit is gone
    const low = on("Utah", { yearlyInc: 60000 }); // renting, $966 less $536.95
    expect(low.stateCreditBefore).toBeCloseTo(429.05, 1);
    expect(low.stateSavings).toBeCloseTo((51000 - 16100) * 0.06, 1);
    expect(on("Utah", { yearlyInc: 400000 }).stateSavings).toBe(0);
  });
  it("Wisconsin: 5% of the interest over its own deduction, never property tax", () => {
    expect(on("Wisconsin").stStdDeduction).toBe(0);
    expect(on("Wisconsin").stateSavings).toBeCloseTo(1950, 2);
    expect(on("Wisconsin").statePropTax).toBe(0);
  });
  it("overall caps: North Carolina $20,000, Oklahoma $17,000, Maine $37,100", () => {
    const nc = on("North Carolina");
    expect(nc.stateItemized).toBe(20000);
    expect(nc.stateSavings).toBeCloseTo((20000 - nc.stStdDeduction) * STATE_TAX["North Carolina"].rate, 2);
    expect(on("Oklahoma").stateItemized).toBe(17000);
    expect(on("Maine", { yearlyInc: 90000 }).stateItemized).toBe(37100);
    expect(on("Maine").stateSavings).toBe(0); // both deductions are gone by $177,250
  });
  it("Kentucky counts interest only; Minnesota $10,000 of property tax", () => {
    expect(on("Kentucky").stateItemized).toBe(39000);
    expect(on("Minnesota").stateItemized).toBe(49000);
    expect(noteFor("Minnesota").text).toContain("$10,000");
    expect(noteFor("Minnesota", { yearlyTax: 6000 })).toBeNull();
  });
  it("income limits: California, Hawaii, Maryland, DC, New York, Minnesota", () => {
    expect(on("California").stateItemized).toBe(51000);
    expect(on("California", { yearlyInc: 400000 }).stateItemized).toBeCloseTo(51000 - 0.06 * (400000 - 260778), 2);
    expect(on("California", { yearlyInc: 5000000 }).stateItemized).toBeCloseTo(51000 * 0.2, 2);
    expect(on("Hawaii").stateItemized).toBeCloseTo(51000 - 0.03 * 33200, 2);
    expect(on("Maryland", { yearlyInc: 250000 }).stateItemized).toBeCloseTo(51000 - 3750, 2);
    expect(on("District of Columbia", { yearlyInc: 300000 }).stateItemized).toBeCloseTo(51000 - 5000, 2);
    expect(on("New York").stateItemized).toBeCloseTo(51000 * 0.75, 2);
    expect(on("New York", { yearlyInc: 1100000 }).stateSavings).toBe(0);
    expect(minnesotaCut(49000, 300000, "Single")).toBeCloseTo(0.03 * 55600, 2);
    expect(minnesotaCut(49000, 400000, "Single")).toBeCloseTo(0.03 * 93400 + 0.1 * 62200, 2);
    expect(stateStdDeduction(STATE_TAX.Minnesota, "Single", 300000)).toBeCloseTo(15300 - 1668, 2);
  });
  it("Iowa and North Dakota take the federal deduction as it is", () => {
    for (const s of ["Iowa", "North Dakota"]) expect(on(s).stateDeductionAfter, s).toBeCloseTo(on(s).fedDeductionAfter, 2);
  });
  it("Georgia: one $10,000 cap with its income tax, and $300 for itemizing", () => {
    const t = on("Georgia");
    expect(t.stateItemized).toBe(49000);
    expect(t.stateCreditAfter).toBe(300);
  });
  it("a state that follows the federal return gives nothing when that takes the standard deduction", () => {
    for (const s of ["Virginia", "Maryland", "Montana", "Nebraska", "Missouri", "Oklahoma"]) expect(on(s, { ...small, yearlyInc: 90000 }).stateSavings, s).toBe(0);
    expect(noteFor("Virginia", { ...small, yearlyInc: 90000 }).label).toBe("Virginia · follows federal");
    expect(on("California", { ...small, yearlyInc: 90000 }).stateSavings).toBeGreaterThan(0); // its own choice
  });
  it("when the federal cap binds: Oregon keeps property tax, Missouri its share, Mississippi what is left", () => {
    const p = { married: "Single", income: 400000, propTax: 30000, mortInt: 0, stateTax: 20000, saltCap: 40000, fedItemizes: true };
    expect(stateHomeSide({ ...p, state: "Oregon" }).propTax).toBe(30000);
    expect(stateHomeSide({ ...p, state: "Missouri" }).propTax).toBe(24000);
    expect(stateHomeSide({ ...p, state: "Mississippi" }).propTax).toBe(20000);
  });
});
