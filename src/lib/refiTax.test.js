import { describe, it, expect } from "vitest";
import { refiTaxInputs } from "./refiTax.js";
import { calcPI, computeTaxSavings } from "./finance.js";

const pi = (loan, rate, yrs = 30) => calcPI(loan, rate, yrs);

describe("refiTaxInputs", () => {
  it("rate and term: same tax both sides, less interest on the new loan", () => {
    const r = refiTaxInputs({ yearlyTax: 12000, first: { balance: 600000, rate: 7.5, pi: pi(600000, 7.5) }, next: { loan: 605000, rate: 6, pi: pi(605000, 6) } });
    expect(r.yearlyTax).toBe(12000);
    expect(r.current.yearlyTax).toBe(12000);
    expect(r.loan).toBe(605000);
    expect(r.current.loan).toBe(600000);
    expect(r.yearOneInterest).toBeLessThan(r.current.mortInt);
    expect(r.current.mortInt).toBeGreaterThan(600000 * 0.075 * 0.98);
    expect(r.current.mortInt).toBeLessThan(600000 * 0.075);
    expect(r.current.rateKnown).toBe(true);
    expect(r.current.rate).toBeCloseTo(7.5, 6);
    // Less interest to write off means more tax: the engine reads it as added tax.
    const t = computeTaxSavings({ yearlyInc: 300000, married: "MFJ", taxState: "California", yearlyTax: r.yearlyTax, loan: r.loan, rate: 6, yearOneInterest: r.yearOneInterest, current: r.current });
    expect(t.totalTaxSavings).toBeLessThan(0);
  });
  it("a second that is paid off is only on the current side; one that stays is on both", () => {
    const base = { yearlyTax: 9000, first: { balance: 400000, rate: 4, pi: pi(400000, 4) }, next: { loan: 500000, rate: 6.5, pi: pi(500000, 6.5) } };
    const paid = refiTaxInputs({ ...base, liens: [{ bal: 100000, rate: 9, kind: "heloc", plan: "payoff" }] });
    const kept = refiTaxInputs({ ...base, liens: [{ bal: 100000, rate: 9, kind: "heloc", plan: "keep" }] });
    expect(paid.current.loan).toBe(500000);
    expect(paid.loan).toBe(500000);
    expect(kept.loan).toBe(600000);
    expect(kept.yearOneInterest - paid.yearOneInterest).toBeCloseTo(9000, 6);
    expect(kept.current.mortInt).toBeCloseTo(paid.current.mortInt, 6);
    expect(paid.current.rate).toBeCloseTo(5, 6);
  });
  it("a deferred lien has no interest and no balance in the figures", () => {
    const r = refiTaxInputs({ yearlyTax: 9000, first: { balance: 400000, rate: 4, pi: pi(400000, 4) }, liens: [{ bal: 50000, rate: 1, kind: "deferred", plan: "payoff" }], next: { loan: 450000, rate: 6, pi: pi(450000, 6) } });
    expect(r.current.loan).toBe(400000);
    expect(r.current.rateKnown).toBe(true);
  });
  it("cash out and paid-off debts are not home debt", () => {
    const r = refiTaxInputs({ yearlyTax: 9000, first: { balance: 400000, rate: 4, pi: pi(400000, 4) }, next: { loan: 500000, rate: 6, pi: pi(500000, 6) }, nonHome: 100000 });
    const all = refiTaxInputs({ yearlyTax: 9000, first: { balance: 400000, rate: 4, pi: pi(400000, 4) }, next: { loan: 500000, rate: 6, pi: pi(500000, 6) } });
    expect(r.loan).toBe(400000);
    expect(r.nonHome).toBe(100000);
    expect(r.yearOneInterest).toBeCloseTo(all.yearOneInterest * 0.8, 6);
  });
  it("never guesses a current loan", () => {
    const r = refiTaxInputs({ yearlyTax: 0, first: { balance: 400000, rate: 0, pi: 0 }, next: { loan: 400000, rate: 6, pi: pi(400000, 6) } });
    expect(r.current.mortInt).toBe(0);
    expect(r.current.rateKnown).toBe(false);
    expect(r.current.taxKnown).toBe(false);
  });
  it("an interest-only new loan is balance × rate", () => {
    const r = refiTaxInputs({ yearlyTax: 9000, first: { balance: 400000, rate: 4, pi: pi(400000, 4) }, next: { loan: 400000, rate: 7, pi: 400000 * 0.07 / 12, interestOnly: true } });
    expect(r.yearOneInterest).toBeCloseTo(28000, 6);
  });
});
