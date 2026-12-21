import { describe, it, expect } from "vitest";
import {
  pricingBand, loanClass, pricedAt, fitsPricing, sheetNow, altsForScenario, downOfSheet, followSheet,
  downColumns, anchorRates, compareDowns, clientText, misfitText,
} from "./downPricing.js";
import { getUwmPmiRate } from "./uwmPmi.js";

// William Morthel, 2026-12-21: $1,000,000 primary in Alameda County, 774,
// conventional 30-year fixed, sheet locked Dec 15, comp 1.900 points. Raw
// lender prices by down payment (the 85% and 90 / 95% sheets were read off
// small screenshots: each ties out to base price plus the sheet's adjustments).
const PRICE = 1_000_000, COMP = { mode: "pts", pts: 1.9, usd: 0, paidBy: "borrower" };
const RAW = {
  20: { loan: 800_000, product: "Conventional Elite", p: [-3.175, -1.902, -0.425] },
  15: { loan: 850_000, product: "Conforming Conv, monthly MI", p: [-3.035, -1.762, -0.285] },
  10: { loan: 900_000, product: "Conv High Balance, monthly MI", p: [-1.52, -0.347, 1.08] },
  5: { loan: 950_000, product: "Conv High Balance, monthly MI", p: [-1.52, -0.347, 1.08] },
};
const RATES = [7.625, 7.125, 6.625];
const rowsOf = (d) => RATES.map((rate, i) => ({ rate, final: RAW[d].p[i], dollar: null, pi: null }));
// A conforming limit between $850,000 and $900,000 is what the sheets show.
const LIMITS = { confLimit: 870_000, highBalLimit: 1_300_000 };
const sheet = { rows: rowsOf(20), sheetLoan: 800_000, comp: COMP, keep: 0, alts: [15, 10, 5].map((d) => ({ down: d, rows: rowsOf(d), sheetLoan: RAW[d].loan, product: RAW[d].product })) };
const mainRungs = RATES.map((rate, i) => ({ rate, pts: +(RAW[20].p[i] + 1.9).toFixed(3) }));
const ladder = () => ({ rungs: mainRungs, priced: pricedAt({ loan: 800_000, price: PRICE, limits: LIMITS }), alts: altsForScenario(sheet, { price: PRICE, limits: LIMITS }) });
const now = (loan) => pricedAt({ loan, price: PRICE, limits: LIMITS });

describe("what a sheet was priced for", () => {
  it("bands and loan classes", () => {
    expect(pricingBand(80)).toBe(pricingBand(75.01));
    expect(pricingBand(80.01)).not.toBe(pricingBand(80));
    expect(pricingBand(95)).toBe(pricingBand(90.01));
    expect(loanClass(850_000, LIMITS)).toBe("Conforming");
    expect(loanClass(900_000, LIMITS)).toBe("High Balance");
    expect(loanClass(1_400_000, LIMITS)).toBe("Jumbo");
    expect(loanClass(900_000, null)).toBe("");
  });
  it("a sheet fits its own band and class only", () => {
    const p = now(800_000);
    expect(p).toEqual({ loan: 800_000, ltv: 80, down: 20, cls: "Conforming" });
    expect(fitsPricing(p, now(790_000))).toBe(true);   // 79%: same band
    expect(fitsPricing(p, now(850_000))).toBe(false);  // 85%: MI band
    expect(fitsPricing(now(900_000), now(950_000))).toBe(false); // 90 vs 95
    expect(fitsPricing(now(860_000), now(880_000))).toBe(false); // crosses the limit
  });
  it("reads the down payment off a sheet's loan", () => {
    expect(downOfSheet(950_000, PRICE)).toBe(5);
    expect(downOfSheet(0, PRICE)).toBe(null);
  });
});

describe("the sheet shown at today's loan", () => {
  it("the client price is raw plus comp, at every down payment", () => {
    const alts = ladder().alts;
    expect(alts.map((a) => a.down)).toEqual([15, 10, 5]);
    expect(alts[0].rungs).toEqual([{ rate: 7.625, pts: -1.135 }, { rate: 7.125, pts: 0.138 }, { rate: 6.625, pts: 1.615 }]);
    expect(alts[2].rungs.find((r) => r.rate === 7.125).pts).toBe(1.553);
    expect(alts[2].cls).toBe("High Balance");
  });
  it("no comp set, no alternate sheets", () => {
    expect(altsForScenario({ ...sheet, comp: { mode: "pts", pts: 0 } }, { price: PRICE, limits: LIMITS })).toEqual([]);
  });
  it("20% down shows the matrix; 5% down shows the 5% sheet, never the 20% one", () => {
    expect(sheetNow(ladder(), now(800_000)).source).toBe("main");
    const five = sheetNow(ladder(), now(950_000));
    expect(five.source).toBe("alt");
    expect(five.ladder.rungs.find((r) => r.rate === 7.125).pts).toBe(1.553);
  });
  it("a down payment nobody priced shows nothing", () => {
    const L = { ...ladder(), alts: [] };
    const s = sheetNow(L, now(950_000));
    expect(s.misfit).toBe(true);
    expect(s.ladder.rungs).toEqual([]);
    expect(misfitText(s.priced, now(950_000), { client: true, lo: "Chris" })).toMatch(/priced at 20% down.*high balance.*Chris will send/);
    // 3% down: no sheet for 97%
    expect(sheetNow(ladder(), now(970_000)).misfit).toBe(true);
  });
  it("a hand-typed or estimated ladder is never held back", () => {
    expect(sheetNow({ rungs: mainRungs }, now(950_000)).source).toBe("main");
    expect(sheetNow({ ...ladder(), estimated: true }, now(950_000)).source).toBe("main");
  });
  it("the rate in use takes its price on the new sheet", () => {
    const L = ladder(), five = sheetNow(L, now(950_000)).ladder.rungs;
    // 7.125 at 20% down: -0.002, a $16 credit on $800,000
    expect(followSheet({ oldRungs: mainRungs, rungs: five, rate: 7.125, discountPts: 0, lenderCredit: 16, oldLoan: 800_000, loan: 950_000 }))
      .toEqual({ rate: 7.125, discountPts: 1.553, lenderCredit: 0 });
    // points typed by hand are left alone
    expect(followSheet({ oldRungs: mainRungs, rungs: five, rate: 7.125, discountPts: 0.5, lenderCredit: 0, oldLoan: 800_000, loan: 950_000 })).toBe(null);
    // same sheet, another loan: a credit follows the loan
    expect(followSheet({ oldRungs: mainRungs, rungs: mainRungs, rate: 7.625, discountPts: 0, lenderCredit: 10200, oldLoan: 800_000, loan: 790_000 }).lenderCredit).toBe(10072);
  });
});

describe("side by side", () => {
  const cols = downColumns(ladder());
  const miRate = (c) => getUwmPmiRate({ ltv: c.ltv / 100, fico: 774, borrowers: 1, termYears: 30, occupancy: "primary" });
  const at = (anchor) => compareDowns({ cols, anchor, term: 30, miRate, limits: LIMITS });

  it("columns run from the most down, and every rate is on all four", () => {
    expect(cols.map((c) => c.down)).toEqual([20, 15, 10, 5]);
    expect(anchorRates(cols)).toEqual(RATES);
  });
  it("dollars use each down payment's own loan", () => {
    expect(at(7.625).rows.map((r) => r.usd)).toEqual([-10200, -9647.5, 3420, 3610]);
    expect(at(7.125).rows.map((r) => r.usd)).toEqual([-16, 1173, 13977, 14753.5]);
    expect(at(6.625).rows.map((r) => r.usd)).toEqual([11800, 13727.5, 26820, 28310]);
  });
  it("payment and mortgage insurance at 7.125%", () => {
    const r = at(7.125).rows;
    expect(r.map((x) => x.pi)).toEqual([5389.75, 5726.61, 6063.47, 6400.33]);
    expect(r.map((x) => x.mi)).toEqual([0, 70.83, 112.5, 150.42]);
    expect(r.map((x) => x.total)).toEqual([5389.75, 5797.44, 6175.97, 6550.75]);
    expect(r.map((x) => x.miPct)).toEqual([0, 0.1, 0.15, 0.19]);
    expect(r[3].dTotal).toBe(1161);
  });
  it("says why: MI starts at 15%, the cliff at 10% is the loan limit, 5% prices like 10%", () => {
    const r = at(7.125).rows;
    expect(r[1].why).toMatch(/mortgage insurance starts: \$71 a month/);
    expect(r[1].why).toMatch(/0\.140 points up from 20% down/);
    expect(r[2].why).toMatch(/passes the conforming limit \(\$870,000\).*high balance.*1\.415 points more than at 15% down/);
    expect(r[3].why).toMatch(/prices the same as 10% down/);
  });
  it("cash to close comes from the Blueprint, per column", () => {
    const cashAt = ({ loan, pts }) => PRICE - loan + 20_000 + (loan * pts) / 100;
    const r = compareDowns({ cols, anchor: 7.125, miRate, cashAt, limits: LIMITS }).rows;
    expect(r[0].cash).toBe(219_984);
    expect(r[3].dCash).toBe(Math.round(84_753.5 - 219_984));
  });
  it("the text for the client", () => {
    const t = clientText({ cmp: at(7.125), first: "William", price: PRICE, lockLine: "Rate sheet locked Dec 15, good through Jan 8", limits: LIMITS });
    expect(t).toMatch(/^Hi William, here is what a smaller down payment does at 7\.125% on the \$1,000,000 home:/);
    expect(t).toMatch(/20% down \(\$800,000 loan\): no points, \$5,390 a month principal and interest, no mortgage insurance\./);
    expect(t).toMatch(/5% down \(\$950,000 loan\): \$14,754 in points, \$6,551 a month \(\$6,400 principal and interest \+ \$150 mortgage insurance\)\./);
    expect(t).toMatch(/The jump at 10% down is the loan size/);
    expect(t).toMatch(/locked Dec 15, good through Jan 8\.$/);
    expect(t).not.toMatch(/1\.9|comp/i);
  });
});
