import { describe, it, expect } from "vitest";
import { SIDE_NOTES_DEFAULTS, normalizeSideNotes, parseYmd, toYmd, addDays, daysBetween, escrowSchedule, supplementalEstimate, keyDates, inDays } from "./sideNotes.js";

const cents = (n) => Math.round(n * 100) / 100;

describe("normalizeSideNotes", () => {
  it("fills defaults for a scenario saved before Side Notes", () => {
    expect(normalizeSideNotes(undefined)).toEqual({ ...SIDE_NOTES_DEFAULTS });
    expect(normalizeSideNotes(null)).toEqual({ ...SIDE_NOTES_DEFAULTS });
  });
  it("keeps good values and drops bad ones", () => {
    const n = normalizeSideNotes({ sellerTaxes: "5000", ratified: "2026-12-01", apprDays: 12, loanDays: -3, lockDate: "2026-02-31", lockDays: 45 });
    expect(n).toEqual({ sellerTaxes: 5000, ratified: "2026-12-01", apprDays: 12, loanDays: 17, lockDate: "", lockDays: 45 });
  });
  it("treats an empty seller bill as not entered, and zero as zero", () => {
    expect(normalizeSideNotes({ sellerTaxes: "" }).sellerTaxes).toBe(null);
    expect(normalizeSideNotes({ sellerTaxes: 0 }).sellerTaxes).toBe(0);
  });
});

describe("dates", () => {
  it("parses and prints local days", () => {
    const d = parseYmd("2026-12-01");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 1]);
    expect(toYmd(d)).toBe("2026-12-01");
    expect(parseYmd("2026-13-01")).toBe(null);
    expect(parseYmd("")).toBe(null);
  });
  it("counts days across a year end", () => {
    expect(toYmd(addDays(parseYmd("2026-12-01"), 45))).toBe("2027-01-15");
    expect(daysBetween(parseYmd("2026-12-01"), parseYmd("2027-01-15"))).toBe(45);
    expect(daysBetween(parseYmd("2027-01-15"), parseYmd("2026-12-01"))).toBe(-45);
  });
});

describe("escrowSchedule", () => {
  // Chris's template: $1,642.13 taxes + $200 insurance a month, reserves of
  // 6 months of taxes and 3 of insurance, closing in January.
  const base = { closingMonth: 1, monthlyTax: 19705.61 / 12, monthlyIns: 200, startingBalance: 10452.81 };

  it("starts with the first payment, two months after closing", () => {
    const s = escrowSchedule(base);
    expect(s.rows).toHaveLength(12);
    expect(s.firstMonthIdx).toBe(2);                    // March
    expect(s.rows[0].monthIdx).toBe(2);
    expect(s.rows[11].monthIdx).toBe(1);                // February
    expect(cents(s.monthlyDeposit)).toBe(1842.13);
  });
  it("matches the template's running balance", () => {
    const s = escrowSchedule(base);
    expect(cents(s.rows[0].balance)).toBe(12294.94);    // March
    expect(cents(s.rows[1].disbursement)).toBe(9852.81); // April installment
    expect(cents(s.rows[1].balance)).toBe(4284.27);
    expect(cents(s.rows[8].balance)).toBe(17179.21);    // November
    expect(s.lowIdx).toBe(1);
    expect(cents(s.peak)).toBe(17179.21);
  });
  it("pays the insurance out on the closing-month anniversary", () => {
    const s = escrowSchedule(base);
    const jan = s.rows.find((r) => r.monthIdx === 0);
    expect(cents(jan.disbursement)).toBe(2400);
    const dec = s.rows.find((r) => r.monthIdx === 11);
    expect(cents(dec.disbursement)).toBe(9852.81);
  });
  it("uses the policy's own renewal month when given one", () => {
    const s = escrowSchedule({ ...base, insMonth: 7 });
    expect(cents(s.rows.find((r) => r.monthIdx === 6).disbursement)).toBe(2400);
    expect(s.rows.find((r) => r.monthIdx === 0).disbursement).toBe(0);
  });
  it("leaves out whatever isn't escrowed", () => {
    const s = escrowSchedule({ ...base, monthlyIns: 0, startingBalance: 9852.81 });
    expect(cents(s.monthlyDeposit)).toBe(1642.13);
    expect(s.rows.every((r) => r.monthIdx === 3 || r.monthIdx === 11 || r.disbursement === 0)).toBe(true);
  });
  it("wraps the year for a December closing", () => {
    const s = escrowSchedule({ ...base, closingMonth: 12 });
    expect(s.firstMonthIdx).toBe(1);                    // February
  });
});

describe("supplementalEstimate", () => {
  it("is null until the seller's bill is entered", () => {
    expect(supplementalEstimate({ yearlyTax: 19705.61, sellerTaxes: null })).toBe(null);
  });
  it("is the gap between the two yearly bills, in two halves", () => {
    const s = supplementalEstimate({ yearlyTax: 19705.61, sellerTaxes: 5000 });
    expect(cents(s.total)).toBe(14705.61);
    expect(cents(s.each)).toBe(7352.81);
  });
  it("never goes negative", () => {
    expect(supplementalEstimate({ yearlyTax: 4000, sellerTaxes: 5000 }).total).toBe(0);
  });
});

describe("keyDates", () => {
  const notes = { ratified: "2026-12-01", apprDays: 12, loanDays: 17, lockDate: "2026-12-02", lockDays: 45 };
  const closing = parseYmd("2027-01-15");
  const today = parseYmd("2026-12-01");

  it("lays out a purchase", () => {
    const k = keyDates({ closing, notes, california: true, today });
    expect(k.contract.map((r) => [r.id, r.date && toYmd(r.date)])).toEqual([
      ["ratified", "2026-12-01"], ["appr", "2026-12-13"], ["loan", "2026-12-18"], ["coe", "2027-01-15"],
    ]);
    expect(k.contract[3].days).toBe(45);
    expect(toYmd(k.lock[1].date)).toBe("2027-01-16");
    expect(k.lockShort).toBe(0);
    expect(k.after.map((r) => [r.id, toYmd(r.date)])).toEqual([
      ["ins", "2027-01-15"], ["first", "2027-03-01"], ["tax1", "2027-04-10"], ["tax2", "2027-12-10"],
    ]);
    expect(k.next).toMatchObject({ id: "appr", days: 12 });
  });
  it("flags a lock that runs out before closing", () => {
    const k = keyDates({ closing, notes: { ...notes, lockDays: 30 }, today });
    expect(toYmd(k.lock[1].date)).toBe("2027-01-01");
    expect(k.lockShort).toBe(14);
  });
  it("has no contract, insurance or tax rows it can't stand behind", () => {
    const k = keyDates({ closing, notes: {}, isRefi: true, california: false, today });
    expect(k.contract).toEqual([{ id: "coe", label: "Closing", date: closing }]);
    expect(k.lock.map((r) => r.date)).toEqual([null, null]);
    expect(k.after.map((r) => r.id)).toEqual(["first"]);
    expect(k.next).toMatchObject({ id: "coe", days: 45 });
  });
  it("leaves contingency dates blank until the contract is ratified", () => {
    const k = keyDates({ closing, notes: {}, today });
    expect(k.contract.slice(0, 3).map((r) => r.date)).toEqual([null, null, null]);
    expect(k.contract[3].days).toBe(null);
  });
  it("words the countdown", () => {
    expect([inDays(0), inDays(1), inDays(12)]).toEqual(["today", "tomorrow", "in 12 days"]);
  });
});
