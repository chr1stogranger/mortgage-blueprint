import { describe, it, expect } from "vitest";
import {
  progKey, bookForScenario, sameBookPull,
  pricingBand, loanClass, pricedAt, fitsPricing, sheetNow, altsForScenario, downOfSheet, followSheet,
  downColumns, anchorRates, compareDowns, clientText, clientWhy, misfitText,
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
  it("gives the email the why lines only, in a borrower's words", () => {
    const w = clientWhy({ cmp: at(7.125), price: PRICE, lockLine: "Rate sheet locked Dec 15, good through Jan 8" });
    expect(w.split("\n")[0]).toBe("At 7.125% on the $1,000,000 home:");
    expect(w).toContain("15% down: Under 20% down, monthly mortgage insurance starts");
    expect(w).toContain("so it prices as a high balance loan");
    expect(w).toContain("Rate sheet locked Dec 15, good through Jan 8.");
    expect(w).not.toMatch(/loan-to-value|LTV|principal and interest|^20% down:/m);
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

describe("the file's pricing book", () => {
  const f = { price: 1000000, loanType: "Conventional", term: 30, occ: "Primary", prop: "Single Family" };
  const book = {
    comp: { mode: "pts", pts: 1.9, paidBy: "borrower" }, keep: 0,
    sheets: [
      { id: "s20", sheetLoan: 800000, product: "ELITE", f: { ...f, cls: "Conforming" }, rows: [{ rate: 7.625, final: -3.175 }, { rate: 7.125, final: -1.902 }, { rate: 6.625, final: -0.425 }] },
      { id: "s05", sheetLoan: 950000, product: "HB MI", f: { ...f, cls: "High Balance" }, rows: [{ rate: 7.625, final: -1.52 }, { rate: 7.125, final: -0.347 }, { rate: 6.625, final: 1.08 }] },
      { id: "inv", sheetLoan: 750000, product: "INV", f: { ...f, occ: "Investment", cls: "Conforming" }, rows: [{ rate: 7.625, final: 0.5 }] },
    ],
  };
  const prog = progKey(f);
  const at = (loan, price = 1000000, p = prog) => ({ ...pricedAt({ loan, price, limits: { confLimit: 870000, highBalLimit: 1300000 } }), prog: p });

  it("gives a scenario the sheet that fits, and the rest for the same kind of loan as the other down payments", () => {
    const pull = bookForScenario(book, at(800000), null);
    expect(pull.id).toBe("s20");
    expect(pull.rungs.find((r) => r.rate === 7.125).pts).toBeCloseTo(-0.002, 3);
    expect(pull.alts.map((a) => a.loan)).toEqual([950000]);
    expect(pull.priced.prog).toBe(prog);
    const five = bookForScenario(book, at(950000), { priced: pull.priced });
    expect(five.id).toBe("s05");
    expect(five.rungs.find((r) => r.rate === 7.125).pts).toBeCloseTo(1.553, 3);
  });

  it("carries to another price in the same band and loan class, and never across them", () => {
    expect(bookForScenario(book, at(720000, 900000), null).id).toBe("s20");
    const jumboish = bookForScenario(book, at(960000, 1200000), null); // 80%, but high balance
    const L = { rungs: jumboish.rungs, priced: jumboish.priced, alts: jumboish.alts, book: true };
    expect(sheetNow(L, at(960000, 1200000)).misfit).toBe(true);
  });

  it("never shows a sheet on another kind of loan", () => {
    const inv = progKey({ ...f, occ: "Investment" });
    expect(bookForScenario(book, at(750000, 1000000, inv), null).id).toBe("inv");
    expect(bookForScenario(book, at(800000, 1000000, progKey({ ...f, term: 15 })), null)).toBe(null);
    const pull = bookForScenario(book, at(800000), null);
    const L = { rungs: pull.rungs, priced: pull.priced, alts: pull.alts, book: true };
    const condo = at(800000, 1000000, progKey({ ...f, prop: "Condo" }));
    expect(sheetNow(L, condo).misfit).toBe(true);
    expect(misfitText(pull.priced, condo, { client: true, lo: "Chris" })).toMatch(/priced for Conventional · 30-year · Primary · Single Family.*Chris will send/);
    expect(sheetNow({ rungs: pull.rungs, priced: { ...pull.priced, prog: undefined } }, condo).misfit).toBe(false); // an older ladder knows no kind
  });

  it("gives the scenario every rate on the sheet, odd ones included", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ rate: 5.5 + i * 0.125, final: 4 - i * 0.4 })).concat([{ rate: 5.999, final: 2.1 }]);
    const big = { ...book, keep: 6, offRates: false, sheets: [{ ...book.sheets[0], rows: many }] };
    expect(bookForScenario(big, at(800000), null).rungs).toHaveLength(31);
  });

  it("waits for the comp, and knows when a pull changes nothing", () => {
    expect(bookForScenario({ ...book, comp: { mode: "pts", pts: 0 } }, at(800000), null)).toBe(null);
    const pull = bookForScenario(book, at(800000), null);
    const L = { ...pull, book: true };
    expect(sameBookPull(L, bookForScenario(book, at(800000), L))).toBe(true);
    expect(sameBookPull(L, bookForScenario({ ...book, comp: { mode: "pts", pts: 2 } }, at(800000), L))).toBe(false);
    expect(sameBookPull({ ...L, book: false }, pull)).toBe(false);
  });
});

/* ── The escrow add-on (Chris 2026-12-23, a NewRez Smart Edge
   file): 0.125 points worse when the borrower pays tax and insurance
   themselves; the hit goes away when both are in the payment. ── */
import { escrowAdj, escrowShift } from "./lenderPricing.js";
import { escrowReprice, escrowPtsNow, ladderEscrow } from "./downPricing.js";

describe("escrow add-on", () => {
  const f = { price: 2250000, loanType: "Asset Qualifier", term: 30, occ: "Purchase Primary", prop: "Single Family", cls: "Jumbo" };
  const rows = [{ rate: 7.375, final: 0.599, dollar: null, pi: 6906 }, { rate: 7.625, final: -0.183, dollar: null, pi: 7077 }, { rate: 7.5, final: 0.217, dollar: null, pi: 6992 }];
  const book = (escrow) => ({ comp: { mode: "pts", pts: 0, usd: 0, paidBy: "lender" }, sheets: [{ id: "a", rows, sheetLoan: 1000000, f, ...(escrow ? { escrow } : {}) }] });
  const now = (escrowed) => ({ loan: 1000000, ltv: 44.44, down: 55.56, cls: "Jumbo", prog: progKey(f), escrowed });
  const at = (pull, rate) => pull.rungs.find((r) => r.rate === rate).pts;

  it("reads a saved add-on, and nothing from a sheet without one", () => {
    expect(escrowAdj({ pts: 0.125 })).toEqual({ pts: 0.125, basis: "waived" });
    expect(escrowAdj({ pts: 0.125, basis: "escrowed" }).basis).toBe("escrowed");
    expect(escrowAdj({ pts: 0 })).toBe(null);
    expect(escrowAdj(null)).toBe(null);
    expect(escrowShift(null, true)).toBe(0);
    expect(escrowShift({ pts: 0.125, basis: "waived" }, undefined)).toBe(0);
  });

  it("a sheet priced without escrows: the hit comes off when both are in the payment", () => {
    const b = book({ pts: 0.125, basis: "waived" });
    expect(at(bookForScenario(b, now(false), null), 7.375)).toBe(0.599);
    expect(at(bookForScenario(b, now(true), null), 7.375)).toBe(0.474);
    expect(at(bookForScenario(b, now(true), null), 7.625)).toBe(-0.308);
    expect(bookForScenario(b, now(true), null).escrow).toEqual({ pts: 0.125, escrowed: true });
  });

  it("a sheet priced with escrows: the hit goes on when they are waived", () => {
    const b = book({ pts: 0.125, basis: "escrowed" });
    expect(at(bookForScenario(b, now(true), null), 7.375)).toBe(0.599);
    expect(at(bookForScenario(b, now(false), null), 7.375)).toBe(0.724);
  });

  it("a sheet with no add-on prices the same either way and marks nothing", () => {
    const a = bookForScenario(book(null), now(true), null), c = bookForScenario(book(null), now(false), null);
    expect(a.rungs).toEqual(c.rungs);
    expect(a.escrow).toBe(null);
  });

  it("the client's own switch lands on the pricing book's figures, both ways", () => {
    const b = book({ pts: 0.125, basis: "waived" });
    const off = bookForScenario(b, now(false), null), on = bookForScenario(b, now(true), null);
    const L = { rungs: off.rungs, priced: off.priced, alts: off.alts, escrow: off.escrow, book: true };
    const moved = escrowReprice(L, true);
    expect(moved.rungs).toEqual(on.rungs);
    expect(moved.escrow).toEqual(on.escrow);
    expect(sameBookPull({ ...moved, product: "" }, on)).toBe(true);
    expect(escrowReprice(moved, true)).toBe(null);
    expect(escrowReprice(moved, false).rungs).toEqual(off.rungs);
    expect(escrowReprice({ rungs: off.rungs }, true)).toBe(null);
  });

  it("a new escrow answer is a new pull", () => {
    const b = book({ pts: 0.125, basis: "waived" });
    const off = bookForScenario(b, now(false), null);
    const L = { ...off, book: true };
    expect(sameBookPull(L, off)).toBe(true);
    expect(sameBookPull(L, bookForScenario(b, now(true), null))).toBe(false);
  });

  it("says what the add-on is at today's loan", () => {
    const off = bookForScenario(book({ pts: 0.125, basis: "waived" }), now(false), null);
    expect(escrowPtsNow({ ...off, book: true }, now(false))).toBe(0.125);
    expect(escrowPtsNow({ rungs: off.rungs, priced: off.priced }, now(false))).toBe(0);
    expect(ladderEscrow({ escrow: { pts: 0.125, escrowed: 1 } })).toEqual({ pts: 0.125, escrowed: true });
  });
});
