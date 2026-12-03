import { describe, it, expect } from "vitest";
import { downPctForLoan, loanLockStep, unevenPct } from "./loanLock.js";

describe("downPctForLoan", () => {
  it("gives the percent that leaves the loan on the price", () => {
    expect(downPctForLoan(1200000, 960000)).toBe(20);
    expect(downPctForLoan(900000, 800000)).toBeCloseTo(11.111111, 6);
  });
  it("stops at zero down and at all cash", () => {
    expect(downPctForLoan(500000, 600000)).toBe(0);
    expect(downPctForLoan(500000, 0)).toBe(100);
  });
  it("is zero with no price", () => {
    expect(downPctForLoan(0, 400000)).toBe(0);
  });
});

describe("unevenPct", () => {
  it("is true only for a percent past two decimals", () => {
    expect(unevenPct(20)).toBe(false);
    expect(unevenPct(3.5)).toBe(false);
    expect(unevenPct(12.25)).toBe(false);
    expect(unevenPct(11.111111)).toBe(true);
    expect(unevenPct(27.272727)).toBe(true);
  });
});

describe("loanLockStep", () => {
  const base = { loanLock: 800000, salesPrice: 1000000, downPct: 20, priceChanged: false };

  it("does nothing with no lock", () => {
    expect(loanLockStep({ ...base, loanLock: null })).toBeNull();
    expect(loanLockStep({ ...base, loanLock: 0 })).toBeNull();
  });
  it("does nothing while the loan matches the lock", () => {
    expect(loanLockStep(base)).toBeNull();
    expect(loanLockStep({ ...base, priceChanged: true })).toBeNull();
  });
  it("moves the down payment when the price moves", () => {
    const up = loanLockStep({ ...base, salesPrice: 1100000, priceChanged: true });
    expect(up.downPct).toBeCloseTo(27.272727, 6);
    expect(1100000 * (1 - up.downPct / 100)).toBeCloseTo(800000, 0);
    const down = loanLockStep({ ...base, salesPrice: 900000, priceChanged: true });
    expect(900000 * (1 - down.downPct / 100)).toBeCloseTo(800000, 0);
  });
  it("is settled after its own adjustment, so it cannot loop", () => {
    const step = loanLockStep({ ...base, salesPrice: 1234567, priceChanged: true });
    expect(loanLockStep({ ...base, salesPrice: 1234567, downPct: step.downPct, priceChanged: false })).toBeNull();
  });
  it("releases when the down payment is changed with the price left alone", () => {
    expect(loanLockStep({ ...base, downPct: 25 })).toEqual({ unlock: true });
  });
  it("holds at zero down when the price drops under the locked loan, and keeps the lock", () => {
    const step = loanLockStep({ ...base, salesPrice: 700000, priceChanged: true });
    expect(step).toEqual({ downPct: 0 });
    expect(loanLockStep({ ...base, salesPrice: 700000, downPct: 0, priceChanged: false })).toBeNull();
    // The price comes back: so does the loan.
    const back = loanLockStep({ ...base, salesPrice: 1000000, downPct: 0, priceChanged: true });
    expect(back.downPct).toBe(20);
  });
  it("lets the lock go on a refinance or 1st + HELOC", () => {
    expect(loanLockStep({ ...base, active: false })).toEqual({ unlock: true });
  });
  it("waits for a price", () => {
    expect(loanLockStep({ ...base, salesPrice: 0, priceChanged: true })).toBeNull();
  });
});
