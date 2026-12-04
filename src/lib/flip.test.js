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
import { normalizeSow } from "./flipScope.js";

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
    const x = flipExit({ sizing: s, flip: { ...cerritos, agentPct: 5, closePct: 1 }, monthlyInterest: i.monthly, cashToClose: s.down + ppClosing });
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
    expect(normalizeFlip(null)).toEqual({ ...FLIP_DEFAULTS, rehabFromSow: false, sow: normalizeSow(null) });
    const f = normalizeFlip({ rehab: "-5", arv: "abc", months: 400, ltcPct: 150, sellPct: 6 });
    expect(f.rehab).toBeNull();
    expect(f.arv).toBeNull();
    expect(f.months).toBe(12);
    expect(f.ltcPct).toBe(80);
    // A single selling cost saved before the split carries over whole.
    expect(f.agentPct).toBe(6);
    expect(f.closePct).toBe(0);
    expect(normalizeFlip({ sellPct: 7 }).agentPct).toBe(7);
    expect(normalizeFlip({}).agentPct).toBe(5);
    expect(normalizeFlip({}).closePct).toBe(1.5);
  });
  it("knows its loan type", () => {
    expect(isFlip("Fix & Flip")).toBe(true);
    expect(isFlip("DSCR")).toBe(false);
  });
});

// Kim Silverman's intake form (2026-12-04): the investor picks a down payment
// and how much of the rehab the lender funds; the limits check the request.
describe("the investor's request", () => {
  const deal = { rehab: 150000, arv: 1250000, ltcPct: 90, arvPct: 75 };

  it("builds the loan from 15% down and 100% of the rehab", () => {
    const s = flipSizing({ price: 880000, flip: { ...deal, downReq: 15 }, state: "California" });
    expect(s.base).toBe(748000);
    expect(s.down).toBe(132000);
    expect(s.loan).toBe(898000);
    expect((s.ltv * 100).toFixed(1)).toBe("85.0");
    expect((s.ltc * 100).toFixed(1)).toBe("87.2");
    expect((s.arvLtv * 100).toFixed(1)).toBe("71.8");
    expect((s.ltcArv * 100).toFixed(1)).toBe("82.4");
    expect(Math.round(s.minArv)).toBe(1197333);
    expect(s.max).toBe(927000);
    expect(s.room).toBe(29000);
    expect(s.overMax).toBe(false);
  });

  it("flags 10% down as over the max and cuts it back", () => {
    const s = flipSizing({ price: 880000, flip: { ...deal, downReq: 10 }, state: "California" });
    expect(s.request).toBe(942000);
    expect(s.overMax).toBe(true);
    expect(s.short).toBe(15000);
    expect(s.loan).toBe(927000);
    expect(s.down).toBe(103000);
  });

  it("leaves the rehab the lender doesn't fund to the investor", () => {
    const s = flipSizing({ price: 880000, flip: { ...deal, downReq: 20, rehabFundPct: 80 }, state: "California" });
    expect(s.lenderRehab).toBe(120000);
    expect(s.borrowerRehab).toBe(30000);
    expect(s.loan).toBe(824000);
    const c = flipCash({ sizing: s, flip: { ...deal, rehabFundPct: 80 }, monthlyInterest: 0, cashToClose: 190000 });
    expect(c.ownRehab).toBe(30000);
    expect(c.total).toBe(190000 + 15000 + 30000);
  });

  it("holds an interest reserve back: brought at closing, those months need no reserve", () => {
    const s = flipSizing({ price: 880000, flip: { ...deal, downReq: 15, irMonths: 6 }, state: "California", rate: 10 });
    const monthly = 898000 * 0.1 / 12;
    expect(s.irHeld).toBeCloseTo(monthly * 6, 6);
    expect(s.cashAdj).toBeCloseTo(monthly * 6, 6);
    const c = flipCash({ sizing: s, flip: { ...deal, irMonths: 6 }, monthlyInterest: monthly, cashToClose: 0 });
    expect(c.reserve).toBe(0);
  });
});

describe("refinance after an all-cash purchase", () => {
  // Bought for $880K cash, as-is now $900K, $150K of rehab left, $1.25M ARV.
  const refi = { txn: "refi", rehab: 150000, arv: 1250000, origPrice: 880000, payoff: 0, ltcPct: 90, arvPct: 75 };

  it("returns the most the limits allow as cash out", () => {
    const s = flipSizing({ price: 900000, flip: refi, state: "California" });
    // 75% of the $900K as-is + $150K = $825K binds (90% of $1.03M cost = $927K).
    expect(s.binding).toBe("asis");
    expect(s.loan).toBe(825000);
    expect(s.base).toBe(675000);
    expect(s.cashOut).toBe(675000);
    expect(s.down).toBe(0);
    expect(s.cashAdj).toBe(-675000);
  });

  it("pays off a lien and takes the cash out asked for", () => {
    const s = flipSizing({ price: 900000, flip: { ...refi, payoff: 400000, cashOut: 100000 }, state: "California" });
    expect(s.base).toBe(500000);
    expect(s.loan).toBe(650000);
    expect(s.cashOut).toBe(100000);
    expect(s.overMax).toBe(false);
  });

  it("counts the cash already in the house when it sells", () => {
    const f = { ...refi, cashOut: 600000, agentPct: 5, closePct: 1, holdMonths: 6 };
    const s = flipSizing({ price: 900000, flip: f, state: "California" });
    const x = flipExit({ sizing: s, flip: f, monthlyInterest: 0, cashToClose: -600000 + 20000 });
    // In: $880K paid, $600K back, $20K costs = $300K.
    expect(x.cashIn).toBe(300000);
    expect(x.profit).toBe(1250000 - 75000 - 750000 - 300000);
  });
});
