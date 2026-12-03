// src/lib/flip.test.js
//
// Pins the Fix & Flip math. The first case is Park Place's preliminary term
// sheet for 45 Cerritos Ave, San Francisco (Sept 23, 2024), every line to the
// cent. Expected values come from the term sheet, not from running the code.

import { describe, it, expect } from "vitest";
import {
  flipSizing, flipInterest, flipCash, flipExit, flipPillar, normalizeFlip,
  defaultArvPct, isFlip, FLIP_DEFAULTS,
} from "./flip.js";

const fmt = (v) => `$${Math.round(v).toLocaleString("en-US")}`;
// 45 Cerritos: $1.3M purchase, $250K rehab, $2.2M ARV, 10.99% for 12 months.
const cerritos = { rehab: 250000, arv: 2200000, months: 12 };
// Park Place's costs: 1.25% origination, $1,495 + $535 fees, $378.54 per diem.
const ppClosing = 1240000 * 0.0125 + 1495 + 535 + 378.54;

describe("45 Cerritos (Park Place term sheet)", () => {
  const s = flipSizing({ price: 1300000, flip: cerritos, state: "California" });

  it("sizes the loan at 80% of cost, under 70% of ARV and the as-is limit", () => {
    expect(s.cost).toBe(1550000);
    expect(s.loan).toBe(1240000);
    expect(s.binding).toBe("ltc");
    expect(s.tests.find((t) => t.key === "arv").max).toBe(1540000);
    expect(s.tests.find((t) => t.key === "asis").max).toBe(1420000);
  });

  it("splits it into $990K at closing and $250K in draws", () => {
    expect(s.holdback).toBe(250000);
    expect(s.advance).toBe(990000);
    expect(s.down).toBe(310000);
  });

  it("matches the term sheet's ratios", () => {
    expect((s.asIsLtv * 100).toFixed(2)).toBe("76.15");
    expect((s.ltc * 100).toFixed(2)).toBe("80.00");
    expect((s.arvLtv * 100).toFixed(2)).toBe("56.36");
  });

  it("asks for $421,046.54 in assets", () => {
    const i = flipInterest({ loan: s.loan, rate: 10.99, months: 12 });
    expect(ppClosing).toBeCloseTo(17908.54, 2);
    const c = flipCash({ sizing: s, flip: cerritos, monthlyInterest: i.monthly, cashToClose: s.down + ppClosing });
    expect(c.reserve).toBeCloseTo(68138, 2);
    expect(c.contingency).toBe(25000);
    expect(c.total).toBeCloseTo(421046.54, 2);
  });

  it("sells at the ARV for a $363,815 profit (6% to sell)", () => {
    const i = flipInterest({ loan: s.loan, rate: 10.99, months: 12 });
    expect(i.carried).toBeCloseTo(136276, 0);
    const x = flipExit({ sizing: s, flip: cerritos, interestCarried: i.carried, cashToClose: s.down + ppClosing });
    expect(x.sellCosts).toBe(132000);
    expect(Math.round(x.profit)).toBe(363815);
  });
});

describe("flipSizing", () => {
  it("has no sizing until there is a price, rehab and ARV", () => {
    expect(flipSizing({ price: 500000, flip: {}, state: "California" })).toBeNull();
    expect(flipSizing({ price: 500000, flip: { rehab: 100000 }, state: "California" })).toBeNull();
    expect(flipSizing({ price: 0, flip: { rehab: 100000, arv: 800000 }, state: "California" })).toBeNull();
  });

  it("lets the ARV bind on a thin deal: $400K + $100K, $600K ARV", () => {
    // 80% of $500K = $400K; 70% of $600K = $420K; 90% × $400K + $100K = $460K.
    const s = flipSizing({ price: 400000, flip: { rehab: 100000, arv: 600000 }, state: "Texas" });
    expect(s.loan).toBe(400000);
    expect(s.binding).toBe("ltc");
    // A $520K ARV: 70% = $364K binds.
    const t = flipSizing({ price: 400000, flip: { rehab: 100000, arv: 520000 }, state: "Texas" });
    expect(t.loan).toBe(364000);
    expect(t.binding).toBe("arv");
    expect(t.advance).toBe(264000);
    expect(t.down).toBe(136000);
  });

  it("caps the ARV at 65% where foreclosure goes through the courts", () => {
    expect(defaultArvPct("New York")).toBe(65);
    expect(defaultArvPct("California")).toBe(70);
    const s = flipSizing({ price: 400000, flip: { rehab: 100000, arv: 520000 }, state: "Florida" });
    expect(s.loan).toBe(338000);
    expect(s.judicial).toBe(true);
  });

  it("uses the as-is value when it is under the price", () => {
    // 90% of a $350K as-is value + $100K rehab = $415K.
    const s = flipSizing({ price: 400000, flip: { rehab: 100000, arv: 900000, asIs: 350000, ltcPct: 90 }, state: "Texas" });
    expect(s.binding).toBe("asis");
    expect(s.loan).toBe(415000);
    expect(s.advance).toBe(315000);
  });

  it("takes a smaller loan when asked, and flags one over the max", () => {
    const s = flipSizing({ price: 1300000, flip: { ...cerritos, loanReq: 1100000 }, state: "California" });
    expect(s.loan).toBe(1100000);
    expect(s.advance).toBe(850000);
    expect(s.overMax).toBe(false);
    const t = flipSizing({ price: 1300000, flip: { ...cerritos, loanReq: 1300000 }, state: "California" });
    expect(t.loan).toBe(1240000);
    expect(t.overMax).toBe(true);
  });
});

describe("flipPillar", () => {
  it("waits for the deal, then passes inside the limits", () => {
    expect(flipPillar(null, { fmt }).ok).toBeNull();
    const s = flipSizing({ price: 1300000, flip: cerritos, state: "California" });
    const p = flipPillar(s, { fmt });
    expect(p.ok).toBe(true);
    expect(p.sub).toBe("80% LTC · 56% ARV");
  });
  it("fails a request over the max", () => {
    const s = flipSizing({ price: 1300000, flip: { ...cerritos, loanReq: 1300000 }, state: "California" });
    expect(flipPillar(s, { fmt }).ok).toBe(false);
  });
});

describe("normalizeFlip", () => {
  it("fills the defaults and drops nonsense", () => {
    expect(normalizeFlip(null)).toEqual({ ...FLIP_DEFAULTS });
    const f = normalizeFlip({ rehab: "-5", arv: "abc", months: 400, ltcPct: 150, sellPct: "" });
    expect(f.rehab).toBeNull();
    expect(f.arv).toBeNull();
    expect(f.months).toBe(12);
    expect(f.ltcPct).toBe(80);
    expect(f.sellPct).toBe(6);
  });
  it("knows its loan type", () => {
    expect(isFlip("Fix & Flip")).toBe(true);
    expect(isFlip("DSCR")).toBe(false);
  });
});
