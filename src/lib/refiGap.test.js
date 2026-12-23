import { describe, it, expect } from "vitest";
import { refiSavingsGap, refiGapNote, knownOr, overTimeOr } from "./refiGap.js";
import { buildCalcSummary, refiLoanFromState } from "./calcSummary.js";
import { keptLienOnDebts } from "./subjectLiens.js";
import { startLabel } from "./equityChart.js";

describe("what a refinance needs before it can be compared", () => {
  const at = (o) => refiSavingsGap({ isRefi: true, balance: 300000, payment: 2100, mr: 0.07 / 12, ...o });
  it("asks for the payment, or says it does not cover the interest", () => {
    expect(at({})).toBe("");
    expect(at({ payment: 0 })).toBe("payment");
    expect(at({ balance: 0, payment: 0 })).toBe("payment");
    expect(at({ payment: 1500 })).toBe("interest"); // interest alone is 1,750
    expect(at({ payment: 1750 })).toBe(""); // interest-only is a real loan
    expect(at({ payment: 1500, armWorst: true })).toBe("");
  });
  it("never asks a purchase, a HELOC beside the first, or a home with no loan taking cash out", () => {
    expect(at({ isRefi: false, payment: 0 })).toBe("");
    expect(at({ standalone: true, payment: 0 })).toBe("");
    expect(at({ balance: 0, payment: 0, cashOut: true })).toBe("");
  });
  it("puts -- where the figure would be", () => {
    expect([knownOr("payment", "$5"), knownOr("interest", "$5"), knownOr("", "$5")]).toEqual(["--", "$5", "$5"]);
    expect([overTimeOr("payment", "$5"), overTimeOr("interest", "$5"), overTimeOr("", "$5")]).toEqual(["--", "--", "$5"]);
    expect(refiGapNote("payment")).toMatch(/current loan's payment/);
    expect(refiGapNote("")).toBe("");
  });
});

describe("the saved summary of a refinance", () => {
  const state = { isRefi: true, salesPrice: 640000, refiHomeValue: 640000, downPct: 0, rate: 6.5, term: 30, refiHasStatement: true, refiCurrentBalance: 310000, refiPurpose: "Rate/Term" };
  it("is the new loan against the home's value, never the home's value as a loan", () => {
    expect(buildCalcSummary({ ...state, refiNewLoanAmtOverride: 320000 })).toMatchObject({ isRefi: true, salesPrice: 640000, loanAmount: 320000, ltv: 50, monthlyPI: 2023, downPayment: 0, downPct: 0 });
    expect(buildCalcSummary(state)).toMatchObject({ loanAmount: 310000 });
  });
  it("takes the engine's own figures when the app has them", () => {
    expect(buildCalcSummary(state, { loanAmount: 311234.56, monthlyPI: 1967.4, ltv: 0.4863 })).toMatchObject({ loanAmount: 311234.56, monthlyPI: 1967, ltv: 48.63 });
    expect(buildCalcSummary(state, { loanAmount: 0 })).toMatchObject({ loanAmount: 310000 });
  });
  it("adds the cash out and only the liens being paid off", () => {
    expect(refiLoanFromState({ ...state, refiPurpose: "Cash-Out", refiCashOut: 25000 })).toBe(335000);
    const second = { refiSecondBalance: 40000, refiSecondPlan: "payoff" };
    expect(refiLoanFromState({ ...state, ...second, refiSecondLien: true })).toBe(350000);
    expect(refiLoanFromState({ ...state, ...second, refiSecondLien: false })).toBe(310000);
    expect(refiLoanFromState({ ...state, ...second, refiSecondLien: true, refiSecondPlan: "sub" })).toBe(310000);
  });
  it("leaves a purchase as it was", () => {
    const p = buildCalcSummary({ salesPrice: 500000, downPct: 20, rate: 6, term: 30 }, { loanAmount: 1 });
    expect(p).toMatchObject({ loanAmount: 400000, ltv: 80, downPayment: 100000, monthlyPI: 2398 });
    expect("isRefi" in p).toBe(false);
  });
});

it("a kept lien on the Debts tab is found once", () => {
  const liens = [{ pos: "2nd", bal: 50000, pmt: 375, plan: "sub" }];
  expect(keptLienOnDebts({ liens, debts: [], reos: [] })).toBe(0);
});
it("a refinance's first equity is not a down payment", () => {
  expect(startLabel(300000, 0)).toBe("Equity at closing");
  expect(startLabel(100000, 100000)).toBe("Down payment");
});
