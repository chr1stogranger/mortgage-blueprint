import { describe, it, expect } from "vitest";
import { normalizeRateLock, makeRateLock, rungFields, lockStatus, lockOptions, lockedLadder, creditForLoan, ptsNow } from "./rateLock.js";
import { calcPI } from "./finance.js";

const rungs = [{ rate: 6.875, pts: -0.75 }, { rate: 6.75, pts: -0.375 }, { rate: 6.625, pts: 0 }, { rate: 6.5, pts: 0.5 }, { rate: 6.375, pts: 1 }];
const lock = makeRateLock({ rate: 6.625, rungs, loanType: "Conventional", term: 30, loan: 800000 });
const calc = { loan: 800000, feeLoanBasis: 800000, ltv: 80 };
const day = (y, m, d) => new Date(y, m - 1, d);

describe("rate lock", () => {
  it("reads nothing as not locked", () => {
    for (const v of [null, undefined, {}, { rate: 0 }, "x"]) expect(normalizeRateLock(v)).toBe(null);
  });
  it("keeps the sheet it was locked on, apart from the live one", () => {
    expect(lock.sheet).toHaveLength(5);
    const live = { rungs: [{ rate: 7, pts: 0 }], holdYears: 7 };
    expect(lockedLadder(live, lock, "2026-12-12")).toMatchObject({ rungs: lock.sheet, asOf: "2026-12-12", holdYears: 7 });
    expect(lockedLadder(live, null)).toBe(live);
  });
  it("locks a typed rate on its own when the sheet does not have it", () => {
    expect(makeRateLock({ rate: 6.49, pts: 0.25, rungs, loanType: "FHA", term: 30 }).sheet).toEqual([{ rate: 6.49, pts: 0.25 }]);
  });
  it("sets the rate with its points or its credit, never both", () => {
    expect(rungFields(rungs[0], 800000)).toEqual({ rate: 6.875, discountPts: 0, lenderCredit: 6000 });
    expect(rungFields(rungs[4], 800000)).toEqual({ rate: 6.375, discountPts: 1, lenderCredit: 0 });
    expect(rungFields(rungs[2], 800000)).toEqual({ rate: 6.625, discountPts: 0, lenderCredit: 0 });
  });
  it("counts the days from Side Notes' own dates", () => {
    const notes = { lockDate: "2026-12-12", lockDays: 30 }, base = { lock, notes, loanType: "Conventional", term: 30, today: day(2026, 12, 15) };
    expect(lockStatus({ ...base, closing: day(2027, 1, 8) })).toMatchObject({ state: "held", daysLeft: 27, short: 0, fits: true });
    expect(lockStatus({ ...base, closing: day(2027, 1, 11) }).state).toBe("held"); // the last day still counts
    expect(lockStatus({ ...base, closing: day(2027, 1, 16) })).toMatchObject({ state: "short", short: 5 });
    expect(lockStatus({ ...base, today: day(2027, 1, 11), closing: day(2027, 1, 11) })).toMatchObject({ state: "held", daysLeft: 0 });
    expect(lockStatus({ ...base, today: day(2027, 1, 12), closing: day(2027, 1, 8) }).state).toBe("expired");
    expect(lockStatus({ ...base, notes: { lockDate: "", lockDays: 30 } }).state).toBe("nodate");
    expect(lockStatus({ ...base, loanType: "FHA" }).fits).toBe(false);
    expect(lockStatus({ ...base, term: 15 }).fits).toBe(false);
  });
  it("offers the locked sheet, with the locked rate and the one in use always on it", () => {
    const rateLadder = { rungs: [{ rate: 7, pts: 0 }], taxMode: "off", holdYears: 5 };
    const o = lockOptions({ lock, rateLadder, calc, term: 30, rate: 6.875 });
    expect(o.find((x) => x.locked).rate).toBe(6.625);
    const c = o.find((x) => x.inUse);
    expect(c).toMatchObject({ rate: 6.875, points: -6000, moreClose: -6000 });
    expect(c.pi).toBeCloseTo(calcPI(800000, 6.875, 30), 6);
    expect(c.morePay).toBeCloseTo(calcPI(800000, 6.875, 30) - calcPI(800000, 6.625, 30), 6);
    expect(o.some((x) => x.rate === 7)).toBe(false);
    expect(o.map((x) => x.rate)).toEqual([...o.map((x) => x.rate)].sort((a, b) => b - a));
  });
  it("offers five to try, less any the loan officer took the star off", () => {
    const at = { lock, calc, term: 30, rate: 6.625 };
    expect(lockOptions({ ...at, rateLadder: { taxMode: "off" } }).map((x) => x.rate)).toEqual([6.875, 6.75, 6.625, 6.5, 6.375]);
    expect(lockOptions({ ...at, rateLadder: { taxMode: "off", stars: { "6.375": false } } }).some((x) => x.rate === 6.375)).toBe(false);
  });
  it("carries a star the loan officer adds after locking", () => {
    const o = lockOptions({ lock, rateLadder: { stars: { "6.750": true }, taxMode: "off" }, calc, term: 30, rate: 6.625 });
    expect(o.some((x) => x.rate === 6.75)).toBe(true);
  });
  it("moves this sheet's credit with the loan, and leaves a typed one alone", () => {
    const at = { lock, rate: 6.875, oldLoan: 800000, loan: 900000 };
    expect(creditForLoan({ ...at, lenderCredit: 6000 })).toBe(6750);
    expect(creditForLoan({ ...at, lenderCredit: 2500 })).toBe(null);
    expect(creditForLoan({ ...at, rate: 6.375, lenderCredit: 0 })).toBe(null);
    expect(creditForLoan({ ...at, loan: 800000, lenderCredit: 6000 })).toBe(null);
  });
  it("reads the points in hand net of the credit", () => {
    expect(ptsNow({ pointsCost: 0, lenderCredit: 6000, loan: 800000 })).toBe(-0.75);
    expect(ptsNow({ pointsCost: 8000, lenderCredit: 0, loan: 0 })).toBe(0);
  });
});
