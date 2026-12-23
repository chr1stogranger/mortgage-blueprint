// A refinance through the app's own math: the payment is the new loan's, a
// second lien counts only when it stays, nothing is compared to a payment
// nobody entered, and a final disclosure's old loan and escrow answer are
// followed and undone. Every figure here is made up.
import { describe, it, expect, beforeAll } from "vitest";
import { loadEngine } from "./engine.mjs";
import { statementFromReading, buildPlan, planPatch } from "../../src/lib/settlement.js";

let createEngine;
beforeAll(async () => { ({ createEngine } = await loadEngine()); }, 240000);
const incomes = [{ id: 1, borrower: 1, source: "Job", payType: "Salary", amount: 14000, frequency: "Monthly" }];
const REFI = { isRefi: true, salesPrice: 680000, downPct: 0, rate: 6.5, term: 30, loanType: "Conventional", propertyState: "California", city: "Oakland", closingYear: 2027, closingMonth: 3, closingDay: 12,
  incomes, creditScore: 760, loanPurpose: "Refi Rate/Term", refiAnnualTax: 8400, refiAnnualIns: 1560, refiNewLoanAmtOverride: 390000 };
const OLD = { refiHasStatement: true, refiCurrentBalance: 388000, refiCurrentPayment: 2950, refiCurrentRate: 7.5, refiRemainingMonths: 330 };
const open = (s) => { const e = createEngine(); e.load(s); return e; };
const calcOf = (s) => open(s).read().calc;
const PI = 2465.07; // 390,000 at 6.5% over 30 years

describe("a refinance's payment, equity and savings", () => {
  it("top bar, page and DTI all read the new loan", () => {
    const c = calcOf({ ...REFI, ...OLD });
    expect(c.refiNewPi).toBeCloseTo(PI, 1);
    expect(c.housingPayment).toBeCloseTo(PI + 700 + 130, 1);
    expect(c.displayPayment).toBeCloseTo(c.housingPayment, 2);
    expect(c.yourDTI).toBeCloseTo(c.housingPayment / 14000, 4);
    expect(calcOf({ ...REFI, ...OLD, refiNewEscrowTax: false, refiNewEscrowIns: false }).housingPayment).toBeCloseTo(c.housingPayment, 2);
  });
  it("a second lien counts once, and only when it is there and stays", () => {
    const base = calcOf({ ...REFI, ...OLD }).housingPayment;
    const second = { refiSecondKind: "heloc", refiSecondBalance: 48000, refiSecondRate: 9 };
    expect(calcOf({ ...REFI, ...OLD, ...second, refiSecondLien: false, refiSecondPlan: "sub" }).housingPayment).toBeCloseTo(base, 2);
    expect(calcOf({ ...REFI, ...OLD, ...second, refiSecondLien: true, refiSecondPlan: "payoff" }).refiLienPmtKept).toBe(0);
    const kept = calcOf({ ...REFI, ...OLD, ...second, refiSecondLien: true, refiSecondPlan: "sub" });
    expect(kept.refiLienPmtKept).toBeGreaterThan(300);
    expect(kept.housingPayment).toBeCloseTo(base + kept.refiLienPmtKept, 2);
    expect(kept.yourDTI).toBeCloseTo(kept.housingPayment / 14000, 4);
  });
  it("equity pays down the new loan, not the home's value", () => {
    const c = calcOf({ ...REFI, ...OLD });
    expect(c.amortLoan).toBe(390000); expect(c.amortDown).toBe(0);
    expect(Math.abs(c.totalIntStandard - (c.refiNewPi * 360 - 390000))).toBeLessThan(50);
  });
  it("with no current payment nothing is compared, and entering one brings it back", () => {
    const c = calcOf({ ...REFI, ...OLD, refiCurrentPayment: 0, refiRemainingMonths: 0 });
    expect(c.refiGap).toBe("payment");
    expect([c.refiMonthlySavings, c.refiMonthlyTotalSavings, c.refiIntSavings, c.refiLifetimeSavings]).toEqual([0, 0, 0, 0]);
    expect([c.refiTest2Pass, c.refiTest3Pass]).toEqual([null, null]);
    const back = calcOf({ ...REFI, ...OLD });
    expect(back.refiGap).toBe(""); expect(back.refiMonthlySavings).toBeCloseTo(2950 - back.refiNewPi, 1);
  });
  it("a payment that does not cover the interest keeps the monthly figure and drops the lifetime ones", () => {
    const c = calcOf({ ...REFI, ...OLD, refiCurrentPayment: 2300 });
    expect(c.refiGap).toBe("interest");
    expect(c.refiMonthlySavings).toBeLessThan(0);
    expect([c.refiIntSavings, c.refiLifetimeSavings, c.refiTest3Pass]).toEqual([0, 0, null]);
  });
});

describe("a final disclosure with another old loan and no escrow account", () => {
  const L = (section, description, debit, credit = null) => ({ section, description, debit, credit });
  const reading = { kind: "closing_disclosure", estimated: false, property_address: "9 Imaginary Row, Anytown, CA 90000", settlement_date: "2027-03-08", disbursement_date: "2027-03-12", loan_amount: 390000,
    lines: [L("A. Origination Charges", "Underwriting Fee", 950), L("F. Prepaids", "Prepaid Interest ($69.45 per day from 3/12/27 to 4/1/27)", 1389), L("Payoffs and Payments", "Payoff to Sample Bank for Mortgage Loan", 611222.33)],
    due_from_buyer: 223561.33, due_to_buyer: null, escrow_account: "no", tax_in_escrow: "no", insurance_in_escrow: "no", monthly_taxes_insurance: 901.5 };
  it("follows both, still matches to the cent, and Undo puts them back", () => {
    const { statement } = statementFromReading(reading, "", { isRefi: true });
    const e = open({ ...REFI, ...OLD, refiCurrentBalance: 390000, refiNewEscrowTax: true, refiNewEscrowIns: true });
    const before = e.read(); const saved = e.save();
    const plan = buildPlan(statement, { isRefi: true, loanType: "Conventional", balanceNow: 390000, escrowNow: { tax: true, ins: true } });
    const patch = planPatch(plan, statement, before.state);
    e.patch(patch);
    const { calc, state } = e.read();
    expect(state).toMatchObject({ refiCurrentBalance: 611222.33, refiNewEscrowTax: false, refiNewEscrowIns: false });
    expect(calc.settledOn).toBe(true);
    expect(calc.balanceDue).toBeCloseTo(223561.33, 2);
    expect(calc.displayPayment).toBeCloseTo(PI, 1);
    expect(calc.housingPayment).toBeCloseTo(before.calc.housingPayment, 2);
    expect(calc.refiGap).toBe("interest"); // the old payment is another loan's
    e.reopen(); expect(e.read().calc.settledOn).toBe(true);
    e.patch(Object.fromEntries(Object.keys(patch).map((k) => [k, saved[k] ?? null])));
    expect(e.read().state).toMatchObject({ refiCurrentBalance: 390000, refiNewEscrowTax: true, refiNewEscrowIns: true });
  });
});
