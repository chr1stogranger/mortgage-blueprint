import { describe, it, expect } from "vitest";
import { appreciationPct, equitySeries, crossoverYear, milestoneYears, startLabel, niceTicks, niceRange, fmtAxis, curvePath, bandPath } from "./equityChart.js";

describe("equityChart", () => {
  it("keeps 0% appreciation and falls back to 3 only when missing", () => {
    expect(appreciationPct(0)).toBe(0);
    expect(appreciationPct(4.5)).toBe(4.5);
    expect(appreciationPct(undefined)).toBe(3);
    expect(appreciationPct("")).toBe(3);
    expect(appreciationPct(NaN)).toBe(3);
  });

  it("starts at today and splits equity into its sources", () => {
    const yearly = [{ year: 1, int: 30000, prin: 10000, bal: 390000 }, { year: 2, int: 29000, prin: 11000, bal: 379000 }];
    const rows = equitySeries({ yearly, price: 500000, loan: 400000, appPct: 0, downPayment: 100000 });
    expect(rows.map((r) => r.year)).toEqual([0, 1, 2]);
    expect(rows[0]).toMatchObject({ homeVal: 500000, bal: 400000, equity: 100000, prinPaid: 0, appreciation: 0 });
    expect(rows[2]).toMatchObject({ equity: 121000, prinPaid: 21000, appreciation: 0, dp: 100000 });
    const up = equitySeries({ yearly, price: 500000, loan: 400000, appPct: 10, downPayment: 100000 });
    expect(up[1].homeVal).toBeCloseTo(550000);
    expect(up[1].equity).toBeCloseTo(160000);
    expect(up[1].start + up[1].prinPaid + up[1].appreciation).toBeCloseTo(up[1].equity);
    // A financed FHA fee: the parts still add up, and the first one says why it is under the down payment.
    const fha = equitySeries({ yearly, price: 500000, loan: 407000, appPct: 3, downPayment: 100000 });
    expect(fha[2].start + fha[2].prinPaid + fha[2].appreciation).toBeCloseTo(fha[2].equity);
    expect(startLabel(fha[0].start, 100000)).toBe("Down payment, less financed fee");
    expect(startLabel(100000, 100000)).toBe("Down payment");
    expect(startLabel(250000, 0)).toBe("Equity at closing");
  });

  it("keeps one row per year when the schedule repeats the payoff year", () => {
    const yearly = [{ year: 1, int: 5, prin: 50, bal: 50 }, { year: 2, int: 2, prin: 50, bal: 0 }, { year: 2, int: 0, prin: 0, bal: 0 }, { year: 3, int: 0, prin: 0, bal: 0 }];
    const rows = equitySeries({ yearly, price: 200, loan: 100, appPct: 0, downPayment: 100 });
    expect(rows.map((r) => r.year)).toEqual([0, 1, 2, 3]);
    expect(rows[2]).toMatchObject({ int: 2, prin: 50, bal: 0 });
  });

  it("finds the year principal passes interest", () => {
    const r = (year, int, prin) => ({ year, int, prin });
    expect(crossoverYear([r(0, 0, 0), r(1, 9, 1), r(2, 6, 4), r(3, 4, 6)])).toBe(3);
    expect(crossoverYear([r(0, 0, 0), r(1, 2, 8), r(2, 1, 9)])).toBeNull();
    expect(crossoverYear([r(0, 0, 0), r(1, 9, 1), r(2, 8, 2)])).toBeNull();
  });

  it("offers 5, 10 and the last year, without repeats", () => {
    expect(milestoneYears(30)).toEqual([5, 10, 30]);
    expect(milestoneYears(10)).toEqual([5, 10]);
    expect(milestoneYears(7)).toEqual([5, 7]);
    expect(milestoneYears(3)).toEqual([3]);
  });

  it("picks round axis steps that cover the top value", () => {
    expect(niceTicks(1213000).ticks).toEqual([0, 500000, 1000000, 1500000]);
    expect(niceTicks(40000, 3).ticks).toEqual([0, 20000, 40000]);
    expect(niceTicks(0).ticks).toEqual([0]);
    expect(fmtAxis(1500000)).toBe("$1.5M");
    expect(fmtAxis(2000000)).toBe("$2M");
    expect(fmtAxis(250000)).toBe("$250k");
    expect(fmtAxis(0)).toBe("$0");
  });

  it("covers a range that dips under zero, with zero on a tick", () => {
    expect(niceRange(-180000, 900000).ticks).toEqual([-500000, 0, 500000, 1000000]);
    expect(niceRange(100, 4000).lo).toBe(0);
    expect(niceRange(0, 0).ticks).toEqual([0]);
    expect(fmtAxis(-250000)).toBe("-$250k");
  });

  it("draws a curve through every point without overshooting a falling line", () => {
    const pts = [[0, 10], [10, 10], [20, 40], [30, 90]];
    const d = curvePath(pts);
    expect(d.startsWith("M0,10")).toBe(true);
    expect(d.endsWith("30,90")).toBe(true);
    const ys = d.match(/-?\d+(\.\d+)?,(-?\d+(\.\d+)?)/g).map((s) => Number(s.split(",")[1]));
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(10);
    expect(Math.max(...ys)).toBeLessThanOrEqual(90);
    expect(bandPath(pts, pts.map(([x]) => [x, 100])).endsWith("Z")).toBe(true);
    expect(curvePath([])).toBe("");
  });
});

describe("a second that stays behind a refinance", () => {
  it("is owed on top of the new loan and comes off the equity, level", () => {
    const rows = equitySeries({ yearly: [{ year: 1, int: 100, prin: 5000, bal: 395000 }], price: 700000, loan: 400000, appPct: 0, downPayment: 0, liens: 50000 });
    expect(rows.map((r) => [r.bal, r.equity])).toEqual([[450000, 250000], [445000, 255000]]);
    expect(rows[1].start + rows[1].prinPaid + rows[1].appreciation).toBe(rows[1].equity);
  });
});
