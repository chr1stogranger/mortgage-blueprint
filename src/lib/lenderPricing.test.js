import { describe, it, expect } from "vitest";
import { compSettled, lenderPaid, parseNum, parsePricingText, checkRows, priceForBorrower, compPoints, compDollars, rowsFromReading, offGrid, saveSheet, loadSheet, loadPricingHidden, savePricingHidden } from "./lenderPricing.js";

// Copied off UWM's pricing page, 12/15/2026, $800,000 Conventional Elite 30.
const UWM = `NOTE: Selected rate matches the current rate. Please select a new rate.
Commitment Period:
Custom Lock	24
Rates effective as of 12/15/2026 9:30:00 AM EST, quoted at 12/15/2026 3:39:28 PM EST.
CONVENTIONAL ELITE 30 YEAR FIXED
INTEREST RATE	BASE PRICE	FINAL PRICE	DOLLAR AMOUNT	P & I	MI (FACTOR / AMOUNT)	PAYMENT
6.625	-0.100	-0.425	($3,399.84)	$5,122.49	0.00 / $0.00	$5,122.49
VIEW MORE RATES	TOTAL ADJUSTMENT: -0.325
5.999	2.517	2.192	$17,536.16	$4,795.89	0.00 / $0.00	$4,795.89
6.000	2.558	2.233	$17,864.16	$4,796.40	0.00 / $0.00	$4,796.40
6.125	1.996	1.671	$13,368.16	$4,860.88	0.00 / $0.00	$4,860.88
6.250	2.019	1.694	$13,552.16	$4,925.74	0.00 / $0.00	$4,925.74
6.375	1.148	0.823	$6,584.16	$4,990.96	0.00 / $0.00	$4,990.96
6.500	0.405	0.080	$640.16	$5,056.54	0.00 / $0.00	$5,056.54
6.625	-0.100	-0.425	($3,399.84)	$5,122.49	0.00 / $0.00	$5,122.49
6.750	0.256	-0.069	($551.84)	$5,188.78	0.00 / $0.00	$5,188.78
6.875	-0.539	-0.864	($6,911.84)	$5,255.43	0.00 / $0.00	$5,255.43
7.000	-1.154	-1.479	($11,831.84)	$5,322.42	0.00 / $0.00	$5,322.42
7.125	-1.577	-1.902	($15,215.84)	$5,389.75	0.00 / $0.00	$5,389.75
7.250	-1.195	-1.520	($12,159.84)	$5,457.41	0.00 / $0.00	$5,457.41
7.375	-1.880	-2.205	($17,639.84)	$5,525.40	0.00 / $0.00	$5,525.40
7.500	-2.441	-2.766	($22,127.84)	$5,593.72	0.00 / $0.00	$5,593.72
LOAN DETAIL
Total Loan Amount:	$800,000.00
Interest Rate:	6.625
PRICING BREAKDOWN
Base Price:	-0.100	($800.00)
Credit Score 780+ LTV 75.01-85% Purch:	0.375	$3,000.00
40toFinish:	-0.400	($3,200.00)
FINAL PRICE:	-0.425	($3,400.00)`;

describe("parseNum", () => {
  it("reads parentheses as negative and drops $ and commas", () => {
    expect(parseNum("($3,399.84)")).toBe(-3399.84);
    expect(parseNum("$5,122.49")).toBe(5122.49);
    expect(parseNum("-0.425")).toBe(-0.425);
  });
});

describe("parsePricingText on UWM's table", () => {
  const p = parsePricingText(UWM);
  it("takes the loan, date and program off the page", () => {
    expect(p.sheetLoan).toBe(800000);
    expect(p.asOf).toBe("2026-12-15");
    expect(p.product).toMatch(/CONVENTIONAL ELITE 30 YEAR FIXED/);
  });
  it("uses Final Price, not Base Price, and skips the breakdown lines", () => {
    const r = p.rows.find((x) => x.rate === 6.625);
    expect(r.final).toBe(-0.425);
    expect(r.dollar).toBe(-3399.84);
    expect(r.pi).toBe(5122.49);
    expect(p.rows.every((x) => x.rate >= 5 && x.rate <= 8)).toBe(true);
  });
  it("checks every row and drops the repeated selected rate", () => {
    const c = checkRows(p.rows, { loan: 800000, termYears: 30 });
    expect(c.filter((r) => r.rate === 6.625)).toHaveLength(1);
    expect(c.every((r) => r.ok && r.checked)).toBe(true);
  });
  it("flags a misread row", () => {
    const rows = p.rows.map((r) => (r.rate === 7 ? { ...r, final: -1.749 } : r));
    const c = checkRows(rows, { loan: 800000 });
    expect(c.find((r) => r.rate === 7).ok).toBe(false);
  });
  it("flags every row when the sheet was priced on another loan", () => {
    const c = checkRows(p.rows, { loan: 750000 });
    expect(c.some((r) => r.ok)).toBe(false);
  });
});

describe("priceForBorrower", () => {
  const c = checkRows(parsePricingText(UWM).rows, { loan: 800000 });
  it("adds 2 points of comp to every final price", () => {
    const b = priceForBorrower(c, { comp: { mode: "pts", pts: 2 }, loan: 800000, keep: 0 });
    expect(b.rungs.find((r) => r.rate === 6.625).pts).toBe(1.575);
    expect(b.rungs.find((r) => r.rate === 7.25).pts).toBe(0.48);
    expect(b.rungs.find((r) => r.rate === 7.5).pts).toBe(-0.766);
    expect(b.par.rate).toBe(7.125); // -1.902 + 2 = 0.098, closest to zero
  });
  it("turns dollars of comp into points on the loan", () => {
    expect(compPoints({ mode: "usd", usd: 16000 }, 800000)).toBe(2);
    expect(compDollars({ mode: "pts", pts: 2 }, 800000)).toBe(16000);
    const b = priceForBorrower(c, { comp: { mode: "usd", usd: 16000 }, loan: 800000, keep: 0 });
    expect(b.rungs.find((r) => r.rate === 6.625).pts).toBe(1.575);
  });
  it("leaves off-grid rates out unless asked", () => {
    expect(offGrid(5.999)).toBe(true);
    expect(offGrid(6.125)).toBe(false);
    const b = priceForBorrower(c, { comp: { mode: "pts", pts: 0 }, loan: 800000, keep: 0 });
    expect(b.rungs.some((r) => r.rate === 5.999)).toBe(false);
    const all = priceForBorrower(c, { comp: { mode: "pts", pts: 0 }, loan: 800000, keep: 0, offRates: true });
    expect(all.rungs.some((r) => r.rate === 5.999)).toBe(true);
  });
  it("keeps that many rates either side of the borrower's par", () => {
    const b = priceForBorrower(c, { comp: { mode: "pts", pts: 2 }, loan: 800000, keep: 2 });
    expect(b.rungs.map((r) => r.rate)).toEqual([7.375, 7.25, 7.125, 7, 6.875]);
  });
  it("never puts the comp in the rungs", () => {
    const b = priceForBorrower(c, { comp: { mode: "pts", pts: 2 }, loan: 800000 });
    expect(Object.keys(b.rungs[0]).sort()).toEqual(["pts", "rate"]);
  });
});

// NewRez, 12/17/2026: lender paid comp, 2.25 points, already in the sheet's prices.
describe("lender paid comp", () => {
  const rows = [[7.75, -0.583], [7.625, -0.183], [7.5, 0.217], [7.375, 0.599]].map(([rate, final]) => ({ rate, final, dollar: null, pi: null }));
  const lpc = { mode: "pts", pts: 2.25, paidBy: "lender" };
  it("adds nothing to the borrower's price, and keeps par where the sheet has it", () => {
    const b = priceForBorrower(checkRows(rows, { loan: 999915 }), { comp: lpc, loan: 999915 });
    expect(b.rungs).toEqual(rows.map((r) => ({ rate: r.rate, pts: r.final })));
    expect(b.par.rate).toBe(7.625);
    expect(compDollars(lpc, 999915)).toBe(22498);
  });
  it("counts as settled; borrower paid at zero does not", () => {
    expect(lenderPaid(lpc)).toBe(true);
    expect(compSettled(lpc, 999915)).toBe(true);
    expect(compSettled({ mode: "pts", pts: 0 }, 999915)).toBe(false);
    expect(compSettled({ mode: "pts", pts: 2 }, 999915)).toBe(true);
  });
});

describe("rowsFromReading", () => {
  it("takes a screenshot reading and a 100-based price", () => {
    const r = rowsFromReading({ loan_amount: 800000, effective_date: "2026-12-15", rows: [
      { rate: 6.625, base_price: -0.1, final_price: -0.425, dollar_amount: -3399.84, principal_interest: 5122.49 },
      { rate: 7, base_price: null, final_price: 101.479, dollar_amount: null, principal_interest: null },
    ] });
    expect(r.rows[0].final).toBe(-0.425);
    expect(r.rows[1].final).toBe(-1.479);
    expect(r.sheetLoan).toBe(800000);
  });
});

describe("a locked loan's sheet", () => {
  // William Morthel's 15% down sheet, 2026-12-21: locked base, locked final,
  // today's base, today's final. The file prices off the lock.
  it("reads the locked final price off a screenshot, never today's", () => {
    const r = rowsFromReading({ loan_amount: 850000, rows: [
      { rate: 6.625, base_price: 0.624, final_price: 0.599, locked_final_price: -0.285, dollar_amount: null, principal_interest: null },
      { rate: 7.125, base_price: -0.933, final_price: -0.958, locked_final_price: -1.762, dollar_amount: null, principal_interest: null },
      { rate: 7.25, base_price: -0.738, final_price: -0.763, locked_final_price: null, dollar_amount: null, principal_interest: null },
    ] });
    expect(r.locked).toBe(true);
    expect(r.rows.map((x) => [x.rate, x.final])).toEqual([[6.625, -0.285], [7.125, -1.762]]);
  });
  it("reads it off pasted text too", () => {
    const r = parsePricingText("INTEREST RATE LOCKED BASE PRICE (24 DAY) LOCKED FINAL PRICE (24 DAY) TODAY'S BASE PRICE TODAY'S FINAL PRICE\n6.625 0.040 -0.285 0.624 0.599\n7.125 -1.437 -1.762 -0.933 -0.958\nTotal Loan Amount: $850,000.00");
    expect(r.locked).toBe(true);
    expect(r.rows.map((x) => x.final)).toEqual([-0.285, -1.762]);
  });
  it("leaves an ordinary sheet on its final price", () => {
    const r = rowsFromReading({ loan_amount: 800000, rows: [{ rate: 7.125, base_price: -0.1, final_price: -0.425, locked_final_price: null, dollar_amount: -3400, principal_interest: null }] });
    expect(r.locked).toBe(false);
    expect(r.rows[0].final).toBe(-0.425);
  });
});

describe("device storage", () => {
  it("keeps a sheet per scenario", () => {
    const m = new Map();
    const s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
    saveSheet("a", { rows: [1] }, s);
    expect(loadSheet("a", s).rows).toEqual([1]);
    saveSheet("a", null, s);
    expect(loadSheet("a", s)).toBe(null);
  });
});

describe("hiding the panel", () => {
  it("is on screen until hidden, and stays hidden until shown", () => {
    const m = new Map(), s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
    expect(loadPricingHidden(s)).toBe(false);
    savePricingHidden(true, s);
    expect(loadPricingHidden(s)).toBe(true);
    savePricingHidden(false, s);
    expect(loadPricingHidden(s)).toBe(false);
  });
});
