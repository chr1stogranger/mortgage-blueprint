// src/lib/flipScope.test.js — the scope of work, the draws, interest on money drawn.
import { describe, it, expect } from "vitest";
import { normalizeSow, sowTotals, flipDraws, drawnInterest, SOW_DIVISIONS } from "./flipScope.js";
import { normalizeFlip, flipSizing, flipExit, flipInterest, flipSchedule } from "./flip.js";

const L = (div, desc, labor, material, extra = {}) => ({ id: `${div}-${desc}`, div, desc, labor, material, ...extra });
// A $100K kitchen-and-baths job, Kiavi-style: line items by trade.
const job = {
  contPct: 10,
  lines: [
    L("plans", "Permits and drawings", 4000, 0),
    L("demo", "Gut kitchen and two baths, haul-off", 6000, 0),
    L("plumbing", "Re-pipe kitchen and baths, PEX", 9000, 3000),
    L("electrical", "200A panel, kitchen circuits", 7000, 3000),
    L("drywall", "Hang and finish 1,200 sq ft", 5000, 2000),
    L("cabinets", "Kitchen cabinets and quartz counters", 8000, 32000),
    L("tile", "Two bath surrounds and floors", 9000, 7000),
    L("paint", "Interior paint, walls and trim", 4000, 1000),
  ],
};

describe("sowTotals", () => {
  const t = sowTotals(job);
  it("adds the lines, then contingency on top", () => {
    expect(t.lines).toBe(100000);
    expect(t.labor).toBe(52000);
    expect(t.material).toBe(48000);
    expect(t.contingency).toBe(10000);
    expect(t.total).toBe(110000);
    expect(t.count).toBe(8);
  });
  it("groups by trade in build order", () => {
    expect(t.byDiv.map((d) => d.key)).toEqual(["plans", "demo", "plumbing", "electrical", "drywall", "tile", "cabinets", "paint"]);
  });
  it("counts permits as soft costs, under the 10% cap here, and finds nothing to send back", () => {
    expect(t.soft).toBe(4000);
    expect(t.flags).toEqual([]);
  });
  it("flags a lump sum, a blank description and a contingency over 10%", () => {
    const x = sowTotals({ contPct: 15, lines: [L("finishes", "Kitchen remodel", 25000, 0), L("paint", "", 3000, 0), L("flooring", "LVP 900 sq ft", 6000, 3000)] });
    const keys = x.flags.map((f) => f.key);
    expect(keys).toContain("cont");
    expect(keys).toContain("desc");
    expect(keys.some((k) => k.startsWith("lump-"))).toBe(true);
  });
  it("asks for a plans line when square footage is added", () => {
    const x = sowTotals({ addSqft: "Yes", lines: [L("framing", "Rear addition framing", 20000, 15000)] });
    expect(x.flags.map((f) => f.key)).toContain("plans");
  });
  it("names the feasibility review at $150K and up", () => {
    const big = sowTotals({ contPct: 0, lines: [L("framing", "a", 75000, 0), L("roof", "b", 75000, 0)] });
    expect(big.flags.map((f) => f.key)).toContain("feas");
  });
  it("is empty with no priced line", () => {
    const e = sowTotals({ lines: [L("demo", "Demo", null, null)] });
    expect(e.count).toBe(0);
    expect(e.total).toBe(0);
    expect(e.flags).toEqual([]);
  });
  it("keeps every division label unique", () => {
    expect(new Set(SOW_DIVISIONS.map((d) => d.label)).size).toBe(SOW_DIVISIONS.length);
  });
});

describe("flipDraws", () => {
  it("pays one draw per phase with work, contingency spread by size", () => {
    const d = flipDraws({ sow: job, rehab: 110000, fundPct: 100, rehabMonths: 5 });
    expect(d.map((x) => x.label)).toEqual(["Plans, permits & demo", "Structure & rough-ins", "Insulation & drywall", "Finishes"]);
    // Direct: 10K, 22K, 7K, 61K = 100K; contingency 10K spread 10% each.
    expect(d.map((x) => Math.round(x.amount))).toEqual([11000, 24200, 7700, 67100]);
    expect(d.reduce((a, x) => a + x.amount, 0)).toBeCloseTo(110000, 6);
    expect(d.map((x) => x.month)).toEqual([1, 3, 4, 5]);
  });
  it("pays the lender's share only", () => {
    const d = flipDraws({ sow: job, rehab: 110000, fundPct: 80, rehabMonths: 4 });
    expect(d.reduce((a, x) => a + x.amount, 0)).toBeCloseTo(88000, 6);
  });
  it("moves a line to the draw picked by hand", () => {
    const sow = { ...job, lines: job.lines.map((l) => (l.div === "paint" ? { ...l, phase: 5 } : l)) };
    const d = flipDraws({ sow, rehab: 110000, rehabMonths: 5 });
    expect(d[d.length - 1].label).toBe("Exterior & final");
  });
  it("splits a bare budget into equal draws", () => {
    const d = flipDraws({ sow: null, rehab: 120000, fundPct: 100, rehabMonths: 6, count: 3 });
    expect(d.map((x) => x.amount)).toEqual([40000, 40000, 40000]);
    expect(d.map((x) => x.month)).toEqual([2, 4, 6]);
  });
  it("has no draws without a budget", () => {
    expect(flipDraws({ sow: null, rehab: 0 })).toEqual([]);
  });
});

describe("drawnInterest", () => {
  it("charges the advance from closing and each draw from its month", () => {
    const r = drawnInterest({ base: 120000, draws: [{ month: 2, amount: 60000 }], rate: 12, months: 3 });
    // 1,200 + 1,800 + 1,800
    expect(r.carried).toBeCloseTo(4800, 6);
    expect(r.first).toBeCloseTo(1200, 6);
  });
});

describe("the scope of work in the deal", () => {
  const flip = { arv: 600000, months: 12, sow: job, interestOn: "drawn", drawFee: 175, holdMonths: 8 };
  it("makes the line items the renovation budget", () => {
    const f = normalizeFlip({ ...flip, rehab: 50000 });
    expect(f.rehab).toBe(110000);
    expect(f.rehabFromSow).toBe(true);
    expect(normalizeFlip({ rehab: 50000 }).rehab).toBe(50000);
  });
  it("charges less interest on money drawn, and counts the inspections", () => {
    const s = flipSizing({ price: 400000, flip, state: "California" });
    const i = flipInterest({ loan: s.loan, rate: 12, months: 1 });
    const drawn = flipExit({ sizing: s, flip, monthlyInterest: i.monthly, cashToClose: s.down });
    const full = flipExit({ sizing: s, flip: { ...flip, interestOn: "full" }, monthlyInterest: i.monthly, cashToClose: s.down });
    expect(drawn.drawn).toBe(true);
    expect(drawn.interest).toBeLessThan(full.interest);
    expect(full.interest).toBeCloseTo(i.monthly * 8, 6);
    expect(drawn.drawFees).toBe(175 * flipSchedule({ sizing: s, flip }).length);
    expect(drawn.profit - full.profit).toBeCloseTo(full.interest - drawn.interest, 6);
  });
  it("keeps the old scenario's numbers when there is no scope of work", () => {
    const old = { rehab: 250000, arv: 2200000, months: 12 };
    const s = flipSizing({ price: 1300000, flip: old, state: "California" });
    const i = flipInterest({ loan: s.loan, rate: 10.99, months: 12 });
    const x = flipExit({ sizing: s, flip: old, monthlyInterest: i.monthly, cashToClose: s.down });
    expect(x.drawFees).toBe(0);
    expect(x.interest).toBeCloseTo(i.carried, 6);
  });
  it("saves a clean scope of work", () => {
    const n = normalizeSow({ contPct: "abc", lines: [{ div: "nope", labor: -5, phase: 9 }], permits: "Maybe" });
    expect(n.contPct).toBe(10);
    expect(n.lines[0]).toMatchObject({ div: "other", labor: null, phase: null });
    expect(n.permits).toBe("");
  });
});
