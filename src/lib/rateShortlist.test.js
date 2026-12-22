import { describe, it, expect } from "vitest";
import { computeRateLadder, compareRungs } from "./finance.js";
import { autoStars, starredRates, rateCost, cheapestWindows, buildShortlist, spanLabel, holdPos, nearestStop, HOLD_STOPS } from "./rateShortlist.js";

// The UWM sheet of 12/15/2026 with 1.900 pts of comp, as in Chris's matrix.
const loan = 800000;
const rungs = [[7.875, -1.555], [7.75, -0.871], [7.625, -1.275], [7.5, -0.866], [7.375, -0.305], [7.25, 0.38], [7.125, -0.002], [7, 0.421], [6.875, 1.036], [6.75, 1.831], [6.625, 1.475], [6.5, 1.98]].map(([rate, pts]) => ({ rate, pts }));
const tax = { taxRate: 0.333, deductPct: 0.94 }, noTax = { taxRate: 0, deductPct: 1 };
const list = (holdYears, t = tax, stars) => {
  const ladder = computeRateLadder({ loan, rungs, baseIdx: 6, holdMonths: holdYears * 12, ...t });
  return buildShortlist({ ladder, loan, tax: t, holdYears, stars });
};
const ladderOf = (rs) => computeRateLadder({ loan, rungs: rs, baseIdx: 0 }).rows;

describe("best-value stars", () => {
  it("stars the three rates Chris picked by eye", () => {
    expect(list(5).options.map((o) => o.rate)).toEqual([7.625, 7.125, 6.625]);
  });
  it("in a run of worthwhile steps, only the last is starred", () => {
    // equal cheap steps down to 6.75, then a dear one
    const rows = ladderOf([{ rate: 7.25, pts: -0.4 }, { rate: 7.125, pts: -0.2 }, { rate: 7, pts: 0 }, { rate: 6.875, pts: 0.2 }, { rate: 6.75, pts: 1.2 }]);
    expect([...autoStars(rows)]).toEqual(["6.875"]);
  });
  it("never stars a rate over 2.25 points by itself", () => {
    const rows = ladderOf([{ rate: 7.125, pts: 0 }, { rate: 6.625, pts: 1.475 }, { rate: 6.5, pts: 2.25 }, { rate: 5.625, pts: 6.138 }, { rate: 5.5, pts: 6.719 }, { rate: 5.125, pts: 8.798 }, { rate: 5.25, pts: 8.75 }]);
    const auto = autoStars(rows);
    for (const k of auto) expect(rows.find((r) => r.rate.toFixed(3) === k).pts).toBeLessThanOrEqual(2.25);
    expect(auto.has("5.625")).toBe(false); expect(auto.has("5.125")).toBe(false);
    // The loan officer can still star one.
    expect(starredRates(rows, { "5.625": true }).has("5.625")).toBe(true);
  });
  it("always offers at least one, the closest, when no step is worth it", () => {
    expect([...autoStars(ladderOf([{ rate: 7, pts: 0 }, { rate: 6.875, pts: 1 }, { rate: 6.75, pts: 1.8 }]))]).toEqual(["6.750"]);
    expect([...autoStars(ladderOf([{ rate: 7, pts: 0 }]))]).toEqual(["7.000"]);
    expect(autoStars([]).size).toBe(0);
  });
  it("the loan officer's own stars win, but never bring back a rate to skip", () => {
    const rows = computeRateLadder({ loan, rungs, baseIdx: 6, ...tax }).rows;
    expect([...starredRates(rows, { "7.125": false, "6.500": true, "7.250": true })]).toEqual(["7.625", "6.625", "6.500"]);
    expect(list(5, tax, { "7.125": false }).custom).toBe(true);
    expect(list(5).custom).toBe(false);
  });
});

describe("which is cheapest", () => {
  it("agrees with compareRungs to the cent", () => {
    const a = rungs[2], b = rungs[10];
    const v = compareRungs(a, b, { loan, ...tax }), x = rateCost(a, { loan, ...tax }), y = rateCost(b, { loan, ...tax });
    expect(y.close - x.close).toBeCloseTo(v.netCost, 6);
    expect(x.monthly - y.monthly).toBeCloseTo(v.netDelta, 6);
  });
  it("after tax par is a middle ground: never the cheapest of the three", () => {
    const s = list(5);
    expect(s.windows.map((w) => w.rate)).toEqual([7.625, 6.625]);
    expect(Math.round(s.windows[0].to)).toBe(55);
    expect(s.options[1].window).toBeNull();
    expect(s.options[1].label).toMatch(/^Middle ground/);
    expect(s.best.rate).toBe(6.625);
    expect(list(4).best.rate).toBe(7.625);
  });
  it("the lowest rate with no window is not called a middle ground", () => {
    const rs = [{ rate: 7, pts: 0 }, { rate: 6.875, pts: 4 }];
    const s = buildShortlist({ ladder: computeRateLadder({ loan, rungs: rs, baseIdx: 0 }), loan, tax: noTax, holdYears: 5, stars: { "7.000": true, "6.875": true } }); // 4 points is over the automatic cap: starred by hand
    expect(s.options.map((o) => o.label)).toEqual(["Cheapest for any length", "Takes over 30 years to come out ahead"]);
  });
  it("before tax par has a short window of its own", () => {
    expect(list(5, noTax).windows.map((w) => [w.rate, Math.round(w.from)])).toEqual([[7.625, 0], [7.125, 37], [6.625, 44]]);
  });
  it("says when a rate off the list would cost less", () => {
    expect(list(2).cheaperOff.rate).toBe(7.875);
    expect(list(5).cheaperOff).toBeNull();
  });
  it("windows match a brute-force search month by month", () => {
    const costs = rungs.map((r) => rateCost(r, { loan, ...tax })), w = cheapestWindows(costs);
    for (let m = 1; m < 360; m += 7) {
      const t = costs.map((c) => c.close + m * c.monthly), lo = t.indexOf(Math.min(...t));
      expect(w.find((x) => m >= x.from && m <= x.to).i).toBe(lo);
    }
  });
});

describe("labels and the slider's scale", () => {
  it("spans", () => { expect([55.2, 24, 8, 0].map(spanLabel)).toEqual(["4 yr 7 mo", "2 yr", "8 mo", "0 mo"]); });
  it("positions run 0 to 1 and round-trip the stops", () => {
    expect(holdPos(1)).toBe(0); expect(holdPos(30)).toBe(1);
    HOLD_STOPS.forEach((y, i) => { expect(nearestStop(y)).toBe(i); expect(holdPos(y)).toBeCloseTo(i / (HOLD_STOPS.length - 1), 9); });
  });
});
