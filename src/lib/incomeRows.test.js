// The one income-row engine (finance.js, 2026-12-02). Every figure here is the
// number an income row shows AND the number the DTI total adds up.
import { describe, it, expect } from "vitest";
import {
  isVariablePay, incomeMethodsFor, incomeMethodOf, ytdMonthsOf,
  incomeRowMonthly, incomeRowDecline, incomeRowYearsUsed, qualifyingIncomeMonthly,
} from "./finance.js";

const DEC = new Date(2026, 11, 2);
const row = (o) => ({ borrower: 1, source: "Santa Clara County", end: "", amount: 0, frequency: "Monthly", ytd: 0, py1: 0, py2: 0, ...o });

describe("fixed pay always counts as amount × frequency", () => {
  it("the live repro: a Salary row still carrying an averaging pick counts in full", () => {
    // Santa Clara County, 2026-12-02: $11,939.20 salary showed on its row and
    // was $0 in the total because the row kept "2Y_YTD" from an earlier pay type.
    const salary = row({ payType: "Salary", amount: 11939.2, selection: "2Y_YTD" });
    const overtime = row({ payType: "Overtime", ytd: 44830.37, py1: 44000, py2: 0, selection: "2Y_YTD" });
    expect(incomeRowMonthly(salary, DEC)).toBeCloseTo(11939.2, 2);
    expect(incomeRowMonthly(overtime, DEC)).toBeCloseTo(2467.51, 1);
    expect(qualifyingIncomeMonthly([salary, overtime], DEC)).toBeCloseTo(14406.71, 1);
  });

  it("ignores a missing or junk selection on Salary and Hourly rows", () => {
    expect(incomeRowMonthly(row({ payType: "Salary", amount: 120000, frequency: "Annual" }), DEC)).toBe(10000);
    expect(incomeRowMonthly(row({ payType: "Hourly", amount: 50, frequency: "Hourly", selection: "2Y+" }), DEC)).toBeCloseTo(8666.67, 1);
    expect(incomeMethodOf(row({ payType: "Pension", selection: "1Y_YTD" }))).toBe("Amount");
  });
});

describe("averaging methods by pay type", () => {
  it("overtime is always with the year to date; a once-a-year bonus never is", () => {
    expect(incomeMethodsFor("Overtime")).toEqual(["1Y_YTD", "2Y_YTD"]);
    expect(incomeMethodsFor("Bonus", "Annual")).toEqual(["1Y+", "2Y+"]);
    expect(incomeMethodsFor("Bonus")).toEqual(["1Y+", "2Y+"]); // no frequency saved = once a year
    // Paid more than once a year, the year to date is a real pace and is
    // always in the figure: the two year-to-date methods only.
    for (const f of ["Bi-Annual", "Quarterly", "Monthly", "Bi-Weekly"]) expect(incomeMethodsFor("Bonus", f)).toEqual(["1Y_YTD", "2Y_YTD"]);
    expect(incomeMethodsFor("Sch-C")).toEqual(["1Y+", "2Y+"]);
    // Commission, stock vesting and tips are earned through the year too.
    for (const t of ["Commission", "RSU", "Tips"]) expect(incomeMethodsFor(t)).toEqual(["1Y_YTD", "2Y_YTD"]);
    expect(incomeMethodsFor("Other")).toHaveLength(4);
  });

  it("a saved pick the pay type no longer allows keeps its span of years", () => {
    expect(incomeMethodOf(row({ payType: "Bonus", frequency: "Annual", py1: 1, selection: "2Y_YTD" }))).toBe("2Y+");
    expect(incomeMethodOf(row({ payType: "Bonus", frequency: "Annual", py1: 1, selection: "1Y_YTD" }))).toBe("1Y+");
    // A quarterly bonus keeps its year-to-date pick.
    expect(incomeMethodOf(row({ payType: "Bonus", frequency: "Quarterly", py1: 1, selection: "2Y_YTD" }))).toBe("2Y_YTD");
    expect(incomeMethodOf(row({ payType: "Bonus", frequency: "Quarterly", py1: 1 }))).toBe("1Y_YTD");
    // A plain average saved on it moves to the same span with the year to date.
    expect(incomeMethodOf(row({ payType: "Bonus", frequency: "Quarterly", py1: 1, selection: "2Y+" }))).toBe("2Y_YTD");
    expect(incomeMethodOf(row({ payType: "Bonus", frequency: "Monthly", py1: 1, selection: "1Y+" }))).toBe("1Y_YTD");
    expect(incomeMethodOf(row({ payType: "Overtime", py1: 1, selection: "2Y+" }))).toBe("2Y_YTD");
    expect(incomeMethodOf(row({ payType: "Overtime", py1: 1, selection: "1Y+" }))).toBe("1Y_YTD");
    expect(incomeMethodOf(row({ payType: "Overtime", py1: 1 }))).toBe("1Y_YTD");
    expect(incomeMethodOf(row({ payType: "Bonus", frequency: "Annual", py1: 1 }))).toBe("2Y+");
    expect(incomeMethodOf(row({ payType: "Commission", py1: 1, selection: "2Y+" }))).toBe("2Y_YTD");
    expect(incomeMethodOf(row({ payType: "RSU", py1: 1, selection: "1Y+" }))).toBe("1Y_YTD");
    expect(incomeMethodOf(row({ payType: "Other", py1: 1, selection: "2Y+" }))).toBe("2Y+");
  });

  it("an imported variable row counts as stated until a year is entered", () => {
    const stated = row({ payType: "Bonus", frequency: "Annual", amount: 12000, selection: "Amount" });
    expect(incomeMethodOf(stated)).toBe("Amount");
    expect(incomeRowMonthly(stated, DEC)).toBe(1000);
    const withHistory = { ...stated, py1: 24000, py2: 18000 };
    expect(incomeMethodOf(withHistory)).toBe("2Y+");
    expect(incomeRowMonthly(withHistory, DEC)).toBe(1750);
  });

  it("knows which pay is variable, legacy names included", () => {
    for (const t of ["Overtime", "Bonus", "Commission", "RSU", "Tips", "Sch-C", "1120-S", "1065", "Self-Employment", "Other"]) expect(isVariablePay(t)).toBe(true);
    for (const t of ["Salary", "Hourly", "Pension", "SSI", "Child-Support"]) expect(isVariablePay(t)).toBe(false);
  });
});

describe("most recent paystub date", () => {
  it("counts months from January 1 through the paystub date", () => {
    expect(ytdMonthsOf({ ytdThru: "2026-11-15" }, DEC)).toBeCloseTo(10.5, 5);
    expect(ytdMonthsOf({ ytdThru: "2026-06-30" }, DEC)).toBe(6);
    expect(ytdMonthsOf({ ytdThru: "2026-12-31" }, DEC)).toBe(12);
    expect(ytdMonthsOf({ ytdThru: "2026-01-07" }, DEC)).toBe(0.5); // never under half a month
  });

  it("falls back to the current month number with no date", () => {
    expect(ytdMonthsOf({}, DEC)).toBe(12);
    expect(ytdMonthsOf({ ytdThru: "" }, new Date(2026, 5, 20))).toBe(6);
    expect(ytdMonthsOf({ ytdThru: "garbage" }, DEC)).toBe(12);
  });

  it("divides overtime by the paystub months, not the calendar month", () => {
    // 2025 plus $44,830.37 through Nov 15 is 22.5 months of pay.
    const ot = row({ payType: "Overtime", ytd: 44830.37, py1: 44000, py2: 0, selection: "1Y_YTD", ytdThru: "2026-11-15" });
    expect(incomeRowMonthly(ot, DEC)).toBeCloseTo((44000 + 44830.37) / 22.5, 2);
    expect(incomeRowMonthly({ ...ot, ytdThru: "" }, DEC)).toBeCloseTo((44000 + 44830.37) / 24, 2);
  });
});

describe("declining income goes off the most recent year", () => {
  it("overtime running below last year qualifies off this year's pace only", () => {
    const ot = row({ payType: "Overtime", ytd: 15000, py1: 44000, py2: 40000, selection: "2Y_YTD", ytdThru: "2026-06-30" });
    expect(incomeRowDecline(ot, DEC)).toMatchObject({ kind: "ytd", toAnnual: 30000 });
    expect(incomeRowMonthly(ot, DEC)).toBe(2500);
  });

  it("a quarterly bonus averages its year-to-date dollars over the paystub months", () => {
    // $18,000 through Sep 30 is 9 months: with 2025 at $20,000 the 1-yr + YTD
    // average is $38,000 over 21 months, and 2-yr + YTD is $54,000 over 33.
    const q = row({ payType: "Bonus", frequency: "Quarterly", ytd: 18000, py1: 20000, py2: 16000, selection: "1Y_YTD", ytdThru: "2026-09-30" });
    expect(incomeRowMonthly(q, DEC)).toBeCloseTo(38000 / 21, 2);
    expect(incomeRowMonthly({ ...q, selection: "2Y_YTD" }, DEC)).toBeCloseTo(54000 / 33, 2);
  });

  // Chris 2026-12-02: an annual bonus averages the most recent years it was
  // paid. Once this year's is in, the 2-year average is this year and last.
  it("an annual bonus already paid this year is the most recent year", () => {
    const b = row({ payType: "Bonus", frequency: "Annual", ytd: 30000, py1: 20000, py2: 15000, selection: "2Y+", ytdThru: "2026-11-15" });
    expect(incomeRowMonthly(b, DEC)).toBeCloseTo(50000 / 24, 2); // 2026 and 2025, not 2025 and 2024
    expect(incomeRowYearsUsed(b, "2Y+", DEC)).toEqual(["p1", "ytd"]);
    expect(incomeRowMonthly({ ...b, selection: "1Y+" }, DEC)).toBeCloseTo(30000 / 12, 2);
    expect(incomeRowYearsUsed(b, "1Y+", DEC)).toEqual(["ytd"]);
    expect(incomeRowDecline(b, DEC)).toBeNull();
  });

  it("until this year's annual bonus is paid, the averages stay on the two years before", () => {
    const b = row({ payType: "Bonus", frequency: "Annual", ytd: 0, py1: 20000, py2: 15000, selection: "2Y+" });
    expect(incomeRowMonthly(b, DEC)).toBeCloseTo(35000 / 24, 2);
    expect(incomeRowYearsUsed(b, "2Y+", DEC)).toEqual(["p2", "p1"]);
    expect(incomeRowMonthly({ ...b, selection: "1Y+" }, DEC)).toBeCloseTo(20000 / 12, 2);
  });

  it("a paid annual bonus is compared with last year only: an older high year is not a decline", () => {
    // 2024 $30,000, 2025 $20,000, 2026 $25,000: up on last year.
    const b = row({ payType: "Bonus", frequency: "Annual", ytd: 25000, py1: 20000, py2: 30000, selection: "2Y+" });
    expect(incomeRowDecline(b, DEC)).toBeNull();
    expect(incomeRowMonthly(b, DEC)).toBeCloseTo(45000 / 24, 2);
    // Below last year: this year only, on either method.
    const down = { ...b, ytd: 15000 };
    expect(incomeRowDecline(down, DEC)).toMatchObject({ kind: "ytd" });
    expect(incomeRowMonthly(down, DEC)).toBeCloseTo(15000 / 12, 2);
    expect(incomeRowYearsUsed(down, "2Y+", DEC)).toEqual(["ytd"]);
  });

  it("a bonus that fell year over year uses the most recent year, not the average", () => {
    const bonus = row({ payType: "Bonus", frequency: "Annual", py1: 40000, py2: 50000, selection: "2Y+" });
    expect(incomeRowDecline(bonus, DEC)).toMatchObject({ kind: "prior" });
    expect(incomeRowMonthly(bonus, DEC)).toBeCloseTo(3333.33, 1);
  });

  it("fixed pay is never flagged", () => {
    expect(incomeRowDecline(row({ payType: "Salary", amount: 9000, py1: 1, py2: 2 }), DEC)).toBeNull();
  });
});

describe("qualifyingIncomeMonthly", () => {
  it("leaves out a previous employer as a whole group and honors the override", () => {
    const rows = [
      row({ payType: "Salary", amount: 8000 }),
      row({ payType: "Bonus", py1: 24000, py2: 24000, moOverride: 1500 }),
      row({ source: "Old Job", payType: "Salary", amount: 7000, end: "2025-03-01" }),
      row({ source: "Old Job", payType: "Bonus", py1: 12000 }),
    ];
    expect(qualifyingIncomeMonthly(rows, DEC)).toBe(9500);
    expect(qualifyingIncomeMonthly(null, DEC)).toBe(0);
  });
});
