import { describe, it, expect } from "vitest";
import { bizOf, bizYear, bizLiquidity, BIZ_FORMS } from "./bizIncome.js";
import { incomeRowMonthly, incomeMethodOf, incomeRowDecline, qualifyingIncomeMonthly, incomeRowHasValue } from "./finance.js";

const now = new Date(2027, 0, 1);
const row = (payType, years, over = {}) => ({ id: 1, borrower: 1, payType, selection: "2Y+", biz: { year: 2025, years, ...over.biz }, ...over.row });

// The 1120-S block of Chris's sheet, 2025 and 2024.
const S25 = { w2: 145828, ord: 139094, rent: 0, rent2: 0, dist: 184344, own: 100, te: 571 };
const S24 = { w2: 168000, ord: 146825, dist: 5197, own: 100, te: 1448 };

describe("1120-S, the sheet's figures", () => {
  it("business income: $284,351 and $313,377, and the most recent year on a declining file", () => {
    const b = bizOf(row("1120-S", [S25, S24]));
    expect(b.years.map((y) => y.ordinary)).toEqual([284351, 313377]);
    expect(b.oneYr).toBeCloseTo(23695.92, 1);
    expect(b.twoYr).toBeCloseTo(24905.33, 2);
    expect(b).toMatchObject({ declining: true, method: "1Y+" });
    expect(incomeRowMonthly(row("1120-S", [S25, S24]))).toBeCloseTo(284351 / 12, 6);
  });
  it("distributions: $330,172 and $173,197, $27,514 or $20,974 a month", () => {
    const b = bizOf(row("1120-S", [S25, S24], { biz: { basis: "dist" } }));
    expect(b.years.map((y) => y.distributed)).toEqual([330172, 173197]);
    expect(Math.round(b.oneYr)).toBe(27514);
    expect(Math.round(b.twoYr)).toBe(20974);
    expect(b.monthly).toBe(b.twoYr);
    expect(b.needsLiquidity).toBe(false);
  });
  it("asks for liquidity when a year's distributions did not cover the K-1 income", () => {
    expect(bizOf(row("1120-S", [S25, S24]))).toMatchObject({ needsLiquidity: true, shortYears: [2024] });
    expect(bizOf(row("1120-S", [S25])).needsLiquidity).toBe(false);
  });
  it("adjustments are the borrower's share; K-1 and W-2 are not scaled", () => {
    const y = bizYear("1120-S", { w2: 50000, ord: 40000, own: 50, dep: 20000, notes: 4000 }, 2025);
    expect(y.ordinary).toBe(50000 + 40000 + 8000);
  });
  it("adjustments with no ownership typed do not count yet", () => {
    expect(bizYear("1120-S", { ord: 40000, dep: 100 }, 2025)).toMatchObject({ ready: false, problem: "own" });
    expect(bizYear("1120-S", { ord: 40000 }, 2025)).toMatchObject({ ready: true, ordinary: 40000 });
    expect(bizYear("1120-S", { dep: 100, own: 100 }, 2025).problem).toBe("base");
  });
});

describe("the other returns", () => {
  it("1065: guaranteed payments count on both bases, other partnerships come off", () => {
    const y = bizYear("1065", { ord: 60000, gp: 24000, dist: 30000, own: 50, dep: 10000, otherBiz: 4000 }, 2025);
    expect(y.ordinary).toBe(60000 + 24000 + 3000);
    expect(y.distributed).toBe(54000);
  });
  it("Schedule C: the add-backs, miles at the year's depreciation rate, less meals and one-time income", () => {
    const c = { net: 80000, dep: 5000, home: 2000, miles: 10000, meals: 1200, other: 800 };
    expect(bizYear("Sch-C", c, 2025).ordinary).toBeCloseTo(80000 + 5000 + 2000 + 3300 - 1200 - 800, 6);
    expect(bizYear("Sch-C", c, 2024).add).toBeCloseTo(10000, 6);
  });
  it("1120: total tax comes off; earnings count only at 100%, a loss always", () => {
    const c = { w2: 90000, ord: 50000, tax: 10500, dep: 8000, nol: 2000, div: 5000, own: 100 };
    expect(bizYear("1120", c, 2025).ordinary).toBe(90000 + 44500);
    expect(bizYear("1120", { ...c, own: 60 }, 2025)).toMatchObject({ ordinary: 90000, excluded: true });
    expect(bizYear("1120", { ord: -20000, own: 50 }, 2025).ordinary).toBe(-10000);
  });
  it("a loss takes away from the household's income", () => {
    const loss = row("Sch-C", [{ net: -12000 }]);
    expect(incomeRowMonthly(loss)).toBe(-1000);
    expect(qualifyingIncomeMonthly([{ payType: "Salary", amount: 120000, frequency: "Annual", borrower: 1, source: "A" }, { ...loss, source: "B" }])).toBe(9000);
  });
});

describe("against Fannie Mae's guide, 2027-01-01", () => {
  it("Schedule C, every line of his sheet: meals come off, the rest go on", () => {
    const c = { net: 60000, depl: 100, dep: 2000, home: 1500, miles: 1000, meals: 700 };
    expect(bizYear("Sch-C", c, 2025).ordinary).toBeCloseTo(60000 + 100 + 2000 + 1500 + 330 - 700, 6);
    expect(bizYear("Sch-C", { net: 60000, other: -5000 }, 2025).ordinary).toBe(65000);
  });
  it("an 1120's counted earnings always need liquidity; a W-2 alone or a loss does not", () => {
    const need = (y) => bizOf(row("1120", [y])).needsLiquidity;
    expect(need({ w2: 90000, ord: 50000, own: 100 })).toBe(true);
    expect(need({ w2: 90000 })).toBe(false);
    expect(need({ w2: 90000, ord: 50000, own: 60 })).toBe(false);
    expect(need({ w2: 90000, ord: -5000, own: 100 })).toBe(false);
  });
  it("one return: asked when one year is used, not on a declining file", () => {
    const of = (years, five, over) => bizOf(row("Sch-C", years, { biz: { five }, ...over }));
    expect(of([{ net: 100 }])).toMatchObject({ oneReturn: true, five: null });
    expect(of([{ net: 100 }], true)).toMatchObject({ oneReturn: true, five: true });
    expect(of([{ net: 100 }, { net: 90 }], false)).toMatchObject({ oneReturn: false, five: false });
    expect(of([{ net: 100 }, { net: 90 }], false, { row: { selection: "1Y+" } }).oneReturn).toBe(true);
    expect(of([{ net: 90 }, { net: 100 }], false).oneReturn).toBe(false);
  });
});

describe("which years count", () => {
  it("a blank second year is never averaged in as $0", () => {
    const b = bizOf(row("Sch-C", [{ net: 120000 }, {}]));
    expect(b).toMatchObject({ twoYr: null, method: "1Y+", monthly: 10000 });
  });
  it("two-year average unless one year is picked, and the engine agrees", () => {
    const years = [{ net: 120000 }, { net: 96000 }];
    expect(incomeRowMonthly(row("Sch-C", years))).toBe(9000);
    expect(incomeMethodOf(row("Sch-C", years))).toBe("2Y+");
    expect(incomeRowMonthly(row("Sch-C", years, { row: { selection: "1Y+" } }))).toBe(10000);
    expect(incomeRowDecline(row("Sch-C", [years[1], years[0]]))).toMatchObject({ kind: "prior", toAnnual: 96000 });
  });
  it("yearly totals typed before the calculator still count until it is used", () => {
    const old = { payType: "1120-S", selection: "2Y+", py1: 120000, py2: 96000 };
    expect(incomeRowMonthly(old)).toBe(9000);
    expect(incomeRowMonthly({ ...old, biz: { years: [{ ord: 24000 }] } })).toBe(2000);
    expect(incomeRowHasValue({ payType: "1120-S" })).toBe(false);
    expect(incomeRowHasValue({ payType: "1120-S", biz: { years: [{ ord: -5 }] } })).toBe(true);
  });
  it("the year starts at the newest filed return", () => {
    expect(bizOf({ payType: "1120" }, now)).toMatchObject({ year: 2025, on: false, monthly: 0 });
    expect(bizOf({ payType: "Salary" }, now)).toBeNull();
  });
});

it("quick ratio: notes carry over from the adjustments, 1 or more passes", () => {
  expect(bizLiquidity({ cash: 50000, ar: 10000, ap: 20000 }, 10000)).toMatchObject({ ratio: 2, ok: true });
  expect(bizLiquidity({ cash: 5000, ap: 20000, notes: 0 }, 10000)).toMatchObject({ ratio: 0.25, ok: false });
  expect(bizLiquidity({}, 10000)).toMatchObject({ entered: false, ratio: null, ok: false });
  expect(Object.keys(BIZ_FORMS).sort()).toEqual(["1065", "1120", "1120-S", "Sch-C"]);
});
