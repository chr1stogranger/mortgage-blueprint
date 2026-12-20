import { describe, it, expect } from "vitest";
import { shortKey, normalizeRateLock, makeRateLock, rungFields, lockStatus, lockOptions, lockedLadder, creditForLoan, sheetMoved, lockText } from "./rateLock.js";
import { calcPI } from "./finance.js";

const rungs = [{ rate: 6.875, pts: -0.75 }, { rate: 6.75, pts: -0.375 }, { rate: 6.625, pts: 0 }, { rate: 6.5, pts: 0.5 }, { rate: 6.375, pts: 1 }];
const lock = makeRateLock({ rateLadder: { rungs }, loanType: "Conventional", term: 30 });
const calc = { loan: 800000, feeLoanBasis: 800000, ltv: 80 };
const day = (y, m, d) => new Date(y, m - 1, d);
const stars = { "6.875": true, "6.750": false, "6.625": true, "6.500": false, "6.375": true };

describe("rate sheet lock", () => {
  it("reads nothing, or a lock with no sheet, as not locked", () => {
    for (const v of [null, undefined, {}, { sheet: [] }, { rate: 6.5 }, "x"]) expect(normalizeRateLock(v)).toBe(null);
  });
  it("opens a lock saved when it still named one rate", () => {
    expect(normalizeRateLock({ rate: 6.625, pts: 0, sheet: rungs, loanType: "Conventional", term: 30, loan: 1 })).toEqual(lock);
  });
  it("locks every rate, only the borrower's price, and never an estimated ladder", () => {
    expect(makeRateLock({ rateLadder: { rungs: rungs.map((r) => ({ ...r, comp: 2 })) }, loanType: "Conventional", term: 30 })).toEqual(lock);
    expect(makeRateLock({ rateLadder: { rungs, estimated: true } })).toBe(null);
  });
  it("keeps the locked sheet when the live one changes, and says it moved", () => {
    const live = { rungs: [{ rate: 7, pts: 0 }], holdYears: 7 };
    expect(lockedLadder(live, lock, "2026-12-12")).toMatchObject({ rungs: lock.sheet, asOf: "2026-12-12", holdYears: 7 });
    expect(lockedLadder(live, null)).toBe(live);
    expect(sheetMoved(lock, live.rungs)).toBe(true);
    expect(sheetMoved(lock, [...rungs].reverse())).toBe(false);
    expect(sheetMoved(null, rungs)).toBe(false);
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
    expect(lockStatus({ ...base, today: day(2027, 1, 12), closing: day(2027, 1, 8) }).state).toBe("expired");
    expect(lockStatus({ ...base, notes: { lockDate: "", lockDays: 30 } }).state).toBe("nodate");
    expect(lockStatus({ ...base, loanType: "FHA" }).fits).toBe(false);
  });
  it("says it is locked only while it is, for this loan", () => {
    const n = { lockDate: "2026-12-12", lockDays: 30 };
    expect(lockText(lock, n, "Conventional", 30, day(2026, 12, 15))).toBe("Rate sheet locked Dec 12, good through Jan 11");
    expect(lockText(lock, n, "Conventional", 30, day(2027, 1, 12))).toBe("");
    expect(lockText(lock, n, "FHA", 30, day(2026, 12, 15))).toBe("");
    expect(lockText(null, n, "Conventional", 30)).toBe("");
  });
  it("offers the starred rates on the locked sheet, at their locked points", () => {
    const o = lockOptions({ lock, rateLadder: { rungs: [{ rate: 7, pts: 0 }], taxMode: "off", stars }, calc, term: 30, rate: 6.875 });
    expect(o.map((x) => x.rate)).toEqual([6.875, 6.625, 6.375]);
    expect(o[0]).toMatchObject({ inUse: true, points: -6000, morePay: 0 });
    expect(o[1].morePay).toBeCloseTo(calcPI(800000, 6.625, 30) - calcPI(800000, 6.875, 30), 6);
  });
  it("adds the rate in use when it isn't starred, and none when it is off the sheet", () => {
    const at = { lock, rateLadder: { taxMode: "off", stars }, calc, term: 30 };
    expect(lockOptions({ ...at, rate: 6.5 }).map((x) => x.rate)).toEqual([6.875, 6.625, 6.5, 6.375]);
    const off = lockOptions({ ...at, rate: 7.25 });
    expect(off.map((x) => x.rate)).toEqual([6.875, 6.625, 6.375]);
    expect(off.every((x) => !x.inUse && x.morePay === null)).toBe(true);
  });
  it("moves this sheet's credit with the loan, and leaves a typed one alone", () => {
    const at = { lock, rate: 6.875, oldLoan: 800000, loan: 900000 };
    expect(creditForLoan({ ...at, lenderCredit: 6000 })).toBe(6750);
    expect(creditForLoan({ ...at, lenderCredit: 2500 })).toBe(null);
    expect(creditForLoan({ ...at, rate: 6.375, lenderCredit: 0 })).toBe(null);
  });
});

describe("clearing the short lock alert", () => {
  const at = (closing) => lockStatus({ lock, notes: { lockDate: "2026-12-16", lockDays: 29 }, closing, loanType: "Conventional", term: 30, today: new Date(2026, 11, 17) });
  it("stays cleared for those dates, survives a save, and comes back when closing moves", () => {
    const s = at(new Date(2027, 0, 16));
    expect(s.state).toBe("short");
    const saved = normalizeRateLock(JSON.parse(JSON.stringify({ ...lock, shortOk: shortKey(s) })));
    expect(saved.shortOk).toBe(shortKey(s));
    expect(saved.shortOk).not.toBe(shortKey(at(new Date(2027, 0, 20))));
  });
  it("a new lock starts with the alert on", () => expect(lock).not.toHaveProperty("shortOk"));
});
