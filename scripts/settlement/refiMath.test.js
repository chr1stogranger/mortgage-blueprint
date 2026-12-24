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

describe("equity, escrow, APR and the buydown on the new loan", () => {
  const REST = { ...REFI, ...OLD };
  it("equity is the home less the new loan and any lien that stays, below zero included", () => {
    const eq = (s) => calcOf({ ...REST, refiHomeValue: 680000, ...s });
    expect(eq({ refiCurrentBalance: 700000 }).refiNewEquity).toBe(290000); // the old loan is not in it
    const kept = eq({ refiSecondLien: true, refiSecondKind: "heloc", refiSecondBalance: 48000, refiSecondRate: 9, refiSecondPlan: "sub" });
    expect([kept.refiNewEquity, kept.amortLiens]).toEqual([242000, 48000]);
    expect(eq({ refiNewLoanAmtOverride: 700000 }).refiNewEquity).toBe(-20000);
  });
  it("no current payment: no receipt and no skipped payment", () => {
    const c = calcOf({ ...REST, refiCurrentPayment: 0, refiRemainingMonths: 0, refiSkipMonths: 2 });
    expect([c.refiGap, c.refiPaymentRows, c.refiPaymentTotal, c.refiSkipPmtAmt]).toEqual(["payment", [], 0, 0]);
    expect(calcOf(REST).refiPaymentTotal).toBeGreaterThan(2949);
  });
  it("tax and insurance changing hands never moves the savings", () => {
    const on = { refiCurEscrowTax: true, refiCurEscrowIns: true, refiNewEscrowTax: true, refiNewEscrowIns: true };
    // Set after opening: the new loan's switches follow the current loan's as a file opens.
    const of = (s) => { const e = open({ ...REST, ...on }); Object.entries(s).forEach(([k, v]) => e.set(k, v)); ["refiNewEscrowTax", "refiNewEscrowIns"].forEach((k) => e.set(k, s[k] ?? true)); return e.read().calc; };
    const base = of({});
    expect(base.refiMonthlyTotalSavings).toBeCloseTo(base.refiPiMiSavings, 2);
    const cases = [
      [{ refiNewEscrowTax: false, refiNewEscrowIns: false }, 830],
      [{ refiCurEscrowTax: false, refiCurEscrowIns: false }, -830],
      [{ refiCurEscrowTax: false, refiCurEscrowIns: false, refiNewEscrowTax: false, refiNewEscrowIns: false }, 0],
      [{ refiNewEscrowIns: false }, 130],
      [{ refiEscrowMode: "combined", refiEscrowCombined: 11400, refiNewEscrowTax: false, refiNewEscrowIns: false }, 830],
    ];
    cases.forEach(([s, moved]) => {
      const c = of(s);
      expect(c.refiEscrowMoved).toBeCloseTo(moved, 2);
      expect(c.refiMonthlyTotalSavings).toBeCloseTo(base.refiMonthlyTotalSavings, 2);
      expect(c.refiCurCmpTotalPmt - c.refiNewTotalPmt - c.refiEscrowMoved).toBeCloseTo(c.refiMonthlyTotalSavings, 2);
    });
  });
  it("APR and the buydown are worked out on the new loan", () => {
    const s = { ...REST, buydownType: "2-1", discountPts: 1 };
    const c = calcOf(s);
    expect(c.buydown.notePI).toBeCloseTo(PI, 1);
    // The down payment behind the purchase's loan has no say in either.
    const other = calcOf({ ...s, downPct: 40 });
    expect(other.apr).toBeCloseTo(c.apr, 6);
    expect(other.buydown.totalCost).toBeCloseTo(c.buydown.totalCost, 6);
    expect(c.apr).toBeGreaterThan(6.5);
  });
});

describe("the current mortgage's row under Debts", () => {
  it("follows the payoff that is used, holds the lock, counts once and is undone", () => {
    const line = (section, description, debit) => ({ section, description, debit, credit: null });
    const { statement } = statementFromReading({ kind: "closing_disclosure", estimated: false, settlement_date: "2027-03-08", disbursement_date: "2027-03-12", loan_amount: 390000,
      lines: [line("A. Origination Charges", "Underwriting Fee", 950), line("Payoffs and Payments", "Payoff to Sample Bank for Mortgage Loan", 611222.33)], due_from_buyer: 222172.33, due_to_buyer: null }, "", { isRefi: true });
    const row = { id: 5, name: "Current Mortgage", type: "Mortgage", balance: 390000, monthly: 0, rate: 7.5, payoff: "Yes - at Escrow", linkedReoId: "", subjectLien: "first" };
    const e = open({ ...REFI, ...OLD, refiCurrentBalance: 390000, debts: [row] });
    const before = e.read();
    const patch = planPatch(buildPlan(statement, { isRefi: true, loanType: "Conventional", balanceNow: 390000 }), statement, before.state);
    expect(patch.subjectDebt.balance).toBe(611222.33);
    e.patch(patch);
    expect(e.read().state.debts[0].balance).toBe(611222.33);
    expect(e.read().calc.settledOn).toBe(true);
    expect(e.read().calc.householdRate.today.totalOwed).toBeCloseTo(611222.33, 2);
    e.reopen(); expect(e.read().calc.settledOn).toBe(true);
    e.patch({ subjectDebt: { id: 5, balance: 390000, payoffAmount: undefined }, refiCurrentBalance: 390000, settled: null });
    expect(e.read().state.debts[0].balance).toBe(390000);
    expect(e.read().calc.householdRate.today.totalOwed).toBe(390000);
  });
  it("a row left at another balance is still one loan", () => {
    const c = calcOf({ ...REFI, ...OLD, refiCurrentBalance: 611000, debts: [{ id: 5, name: "Current Mortgage", type: "Mortgage", balance: 390000, rate: 7.5, payoff: "Yes - at Escrow", linkedReoId: "", subjectLien: "first" }] });
    expect(c.householdRate.today.totalOwed).toBe(611000);
  });
});
