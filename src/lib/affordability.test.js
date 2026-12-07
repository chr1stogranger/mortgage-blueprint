import { describe, it, expect } from "vitest";
import { solveMaxPrice, solveScenarioPrice, maxDtiOverrideFor } from "./affordability.js";
import FIX from "./fixtures/affordability.parity.json";

// Parity fixtures: outputs captured on 2026-10-21 by running the
// pre-extraction IIFE from content/QualifyContent.jsx (verbatim) with these
// inputs. Texas 1.68% effective tax, no insurance/HOA entered (insurance
// falls back to max($1,200, 0.35% of price)/12), confLimit = CONF_BASELINE[1].
const base = { monthlyDebts: 500, rate: 6.5, termYears: 30, confLimit: 832750, effTaxRate: 0.0168, insMonthly: null, hoaMonthly: 0 };
const CASES = {
  convDti: { ...base, monthlyIncome: 12500, cashAvailable: 60000, loanType: "Conventional" },
  fhaCash: { ...base, monthlyIncome: 12500, cashAvailable: 20000, loanType: "FHA" },
  convTiny: { ...base, monthlyIncome: 12500, cashAvailable: 5000, loanType: "Conventional" },
  noIncome: { ...base, monthlyIncome: 0, cashAvailable: 60000, loanType: "Conventional" },
  debtsExceed: { ...base, monthlyIncome: 4000, monthlyDebts: 2500, cashAvailable: 60000, loanType: "Conventional" },
  vaJumbo: { ...base, monthlyIncome: 30000, monthlyDebts: 1000, cashAvailable: 50000, loanType: "VA" },
  jumboCap: { ...base, monthlyIncome: 25000, cashAvailable: 200000, loanType: "Conventional" },
  jumboHit: { ...base, monthlyIncome: 40000, cashAvailable: 700000, loanType: "Conventional" },
  jumboProgram: { ...base, monthlyIncome: 40000, cashAvailable: 700000, loanType: "Jumbo" },
  // Insurance carried over from the calculator ($150/mo); HOA = max(0, 3,500 − 2,800 − 700 − 150) = 0
  withInsHoa: { ...base, monthlyIncome: 12500, cashAvailable: 60000, loanType: "Conventional", insMonthly: 150, hoaMonthly: 0 },
};

describe("solveMaxPrice — parity with the pre-extraction Qualify solver", () => {
  for (const [name, input] of Object.entries(CASES)) {
    it(name, () => {
      const want = FIX[name];
      const got = solveMaxPrice(input);
      if (!want.ok) { expect(got).toEqual(want); return; }
      const { scenarios, programType, programMaxDTI, ...fields } = want;
      expect(got).toMatchObject(fields);
      expect(got.program.type).toBe(programType);
      expect(got.program.maxDTI).toBe(programMaxDTI);
      const sc = [36, 43, 50].map((d) => solveScenarioPrice(input, d));
      expect(sc.map((s) => ({ qPrice: s.price, total: s.payment.total, isQJumbo: s.payment.isJumbo, mhp: s.maxHousing }))).toEqual(scenarios);
    });
  }
});

describe("solveMaxPrice — spec numbers (BLUEPRINT-CHATGPT-MCP-PROMPT A3)", () => {
  it("Conventional, DTI-bound: $730,000", () => {
    const r = solveMaxPrice(CASES.convDti);
    expect(r.maxPrice).toBe(730000);
    expect(r.loan).toBe(670000);
    expect(r.pi).toBeCloseTo(4234.86, 2);
    expect(r.tax).toBeCloseTo(1022.0, 2);       // 730,000 × 1.68% / 12
    expect(r.ins).toBeCloseTo(212.92, 2);       // max(1,200, 2,555) / 12
    expect(r.mi).toBeCloseTo(279.17, 2);        // 670,000 × 0.5% / 12
    expect(r.total).toBeCloseTo(5748.94, 2);    // cap 12,500 × 50% − 500 = 5,750
    expect(r.dti).toBeCloseTo(0.5, 3);
    expect(r.limitedBy).toBe("dti");
  });
  it("FHA, cash-bound: $571,000", () => {
    const r = solveMaxPrice(CASES.fhaCash);
    expect(r.maxPrice).toBe(571000);
    expect(r.loan).toBe(551000);
    expect(r.totalLoan).toBeCloseTo(560642.5, 2); // + 1.75% UFMIP
    expect(r.pi).toBeCloseTo(3543.64, 2);
    expect(r.mi).toBeCloseTo(256.96, 2);
    expect(r.total).toBeCloseTo(4766.54, 2);
    expect(r.dti).toBeCloseTo(0.421, 3);
    expect(r.limitedBy).toBe("cash");
  });
  it("Conventional, tiny cash: $99,000", () => {
    const r = solveMaxPrice(CASES.convTiny);
    expect(r.maxPrice).toBe(99000);
    expect(r.limitedBy).toBe("cash");
  });
  it("no income / debts exceed", () => {
    expect(solveMaxPrice(CASES.noIncome)).toEqual({ ok: false, reason: "no-income" });
    expect(solveMaxPrice(CASES.debtsExceed)).toEqual({ ok: false, reason: "debts-exceed" }); // 4,000 × 50% − 2,500 < 0
  });
  it("auto-switches to Jumbo above the conforming limit and reports the max before Jumbo", () => {
    const r = solveMaxPrice(CASES.jumboHit);
    expect(r.isJumbo).toBe(true);
    expect(r.program.type).toBe("Jumbo");
    expect(r.maxConfPrice).toBe(1532000);
  });
});

describe("LO max DTI override", () => {
  const conv = { ...base, monthlyIncome: 12500, cashAvailable: 60000, loanType: "Conventional" };

  it("caps the solver at the LO's number and reports it", () => {
    const def = solveMaxPrice(conv);
    const capped = solveMaxPrice({ ...conv, maxDtiPct: 45 });
    expect(capped.program.maxDTI).toBe(45);
    expect(capped.maxPrice).toBeLessThan(def.maxPrice);
    expect(capped.dti).toBeLessThanOrEqual(0.45);
  });

  it("can raise a program's cap too, and null means the default", () => {
    const jumbo = { ...base, monthlyIncome: 40000, cashAvailable: 700000, loanType: "Jumbo" };
    expect(solveMaxPrice({ ...jumbo, maxDtiPct: 45 }).program.maxDTI).toBe(45);
    expect(solveMaxPrice({ ...conv, maxDtiPct: null })).toEqual(solveMaxPrice(conv));
  });

  it("uses Jumbo's 43% when a capped loan crosses into Jumbo, unless the LO set it lower", () => {
    const big = { ...base, monthlyIncome: 40000, cashAvailable: 700000, loanType: "Conventional" };
    expect(solveMaxPrice({ ...big, maxDtiPct: 45 }).program.maxDTI).toBe(43);
    expect(solveMaxPrice({ ...big, maxDtiPct: 40 }).program.maxDTI).toBe(40);
  });

  it("flags debts that clear the default but not the LO's cap", () => {
    const tight = { ...conv, monthlyIncome: 4000, monthlyDebts: 1900 };
    expect(solveMaxPrice(tight).reason).not.toBe("debts-exceed");
    expect(solveMaxPrice({ ...tight, maxDtiPct: 45 }).reason).toBe("debts-exceed");
  });

  it("reads overrides per loan type and ignores non-DTI programs", () => {
    const o = { Conventional: 45, DSCR: 30, HELOC: 40 };
    expect(maxDtiOverrideFor(o, "Conventional")).toBe(45);
    expect(maxDtiOverrideFor(o, "FHA")).toBeNull();
    expect(maxDtiOverrideFor(o, "DSCR")).toBeNull();
    expect(maxDtiOverrideFor(o, "HELOC")).toBeNull();
    expect(maxDtiOverrideFor(undefined, "Conventional")).toBeNull();
  });
});

describe("solveMaxPrice — cash to close, min down (Christo 2026-11-29)", () => {
  const conv = { monthlyDebts: 500, rate: 6.5, termYears: 30, confLimit: 832750, effTaxRate: 0.0168, insMonthly: null, hoaMonthly: 0, monthlyIncome: 12500, loanType: "Conventional" };
  it("closing costs come out of the cash before the down payment", () => {
    const r = solveMaxPrice({ ...conv, cashAvailable: 60000, closingCostPct: 0.02 });
    expect(r.ok).toBe(true);
    expect(r.closing).toBeCloseTo(r.maxPrice * 0.02, 2);
    expect(r.dp + r.closing).toBeLessThanOrEqual(60000 + 0.01);
    expect(r.maxPrice).toBeLessThan(solveMaxPrice({ ...conv, cashAvailable: 60000 }).maxPrice);
  });
  it("cash-bound: min down + closing costs use up the cash", () => {
    const r = solveMaxPrice({ ...conv, monthlyIncome: 40000, cashAvailable: 30000, closingCostPct: 0.03 });
    expect(r.limitedBy).toBe("cash");
    expect(r.maxPrice).toBeLessThanOrEqual(30000 / 0.08);
    expect(r.maxPrice).toBeGreaterThan(30000 / 0.08 - 2000);
  });
  it("at the loan limit with cash to spare, it is Jumbo's 20% down that is out of reach", () => {
    // Chris's file 2026-12-02: $1,558,000 with 17.7% down, loan $342 under the limit.
    const r = solveMaxPrice({ ...conv, monthlyIncome: 26500, monthlyDebts: 0, confLimit: 1283100, effTaxRate: 0.0107, insMonthly: 260, cashAvailable: 297000, closingCostPct: 0.014, minDownPct: 5 });
    expect(r.limitedBy).toBe("cash");
    expect(r.jumboDownShort).toBe(true);
    expect(r.isJumbo).toBe(false);
    expect(r.loan).toBeLessThanOrEqual(1283100);
    expect(r.dpPct).toBeGreaterThan(5);
  });
  it("plain cash-bound is not a Jumbo story", () => {
    const r = solveMaxPrice({ ...conv, monthlyIncome: 40000, cashAvailable: 30000, closingCostPct: 0.03 });
    expect(r.jumboDownShort).toBe(false);
  });
  it("a 3% first-time-buyer minimum stretches the same cash further", () => {
    const five = solveMaxPrice({ ...conv, monthlyIncome: 40000, cashAvailable: 30000 });
    const three = solveMaxPrice({ ...conv, monthlyIncome: 40000, cashAvailable: 30000, minDownPct: 3 });
    expect(three.maxPrice).toBeGreaterThan(five.maxPrice);
    expect(three.program.minDPpct).toBe(3);
  });
  it("fixed closing items (payoffs at escrow) reduce the down payment", () => {
    const r = solveMaxPrice({ ...conv, cashAvailable: 60000, closingCostFixed: 10000 });
    expect(r.closing).toBe(10000);
    expect(r.dp).toBeLessThanOrEqual(50000);
  });
});

describe("VA with part of the entitlement in use (2026-12-06)", () => {
  const base = { monthlyIncome: 40000, monthlyDebts: 0, rate: 6, termYears: 30, loanType: "VA", confLimit: 5000000, effTaxRate: 0.0125, insMonthly: 150, hoaMonthly: 0, maxDtiPct: null, closingCostPct: 0 };
  it("caps the price at 4 × entitlement left plus what the cash covers at 25% of the rest", () => {
    // left $192,281.25 → $0 down to $769,125; $45,219 cash covers 25% of $180,875 more = $950,000
    const r = solveMaxPrice({ ...base, cashAvailable: 45219, vaEntLeft: 192281.25 });
    expect(r.ok).toBe(true);
    expect(r.limitedBy).toBe("cash");
    expect(r.maxPrice).toBeGreaterThanOrEqual(949000);
    expect(r.maxPrice).toBeLessThanOrEqual(950000);
  });
  it("full entitlement (no vaEntLeft) keeps zero down", () => {
    const r = solveMaxPrice({ ...base, cashAvailable: 0 });
    expect(r.ok).toBe(true);
    expect(r.maxPrice).toBeGreaterThan(950000);
  });
});
