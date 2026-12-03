import { describe, it, expect } from "vitest";
import { insuranceVerdict, estimateForCoverage, insuranceTrendPct, highRiskPct, isCalifornia } from "./homeInsurance.js";
import { insuranceForZip, INS_STATE_AVG, INS_LAST_YEAR } from "../data/caHomeInsurance.js";

describe("caHomeInsurance data", () => {
  it("has the Oakland hills ZIP as CDI reports it", () => {
    const z = insuranceForZip("94611");
    expect(z.avg).toBe(3163);
    expect(z.byYear[2018]).toBe(2100);
    expect(z.per1k).toBe(2.72);
    expect(highRiskPct(z)).toBe(29);
    expect(z.nonRenewed).toBe(8.4);
    expect(INS_LAST_YEAR).toBe(2023);
    expect(INS_STATE_AVG).toBe(1674);
  });
  it("answers null for a ZIP it doesn't have", () => {
    expect(insuranceForZip("10001")).toBeNull();
    expect(insuranceForZip("")).toBeNull();
  });
});

describe("insuranceVerdict", () => {
  const easy = { risk: [50, 48, 2, 0, 0] }, mid = { risk: [20, 60, 8, 11, 1] }, hard = { risk: [9, 46, 17, 27, 2] };
  it("a Very High zone is hard even in a quiet ZIP", () => expect(insuranceVerdict(3, easy).level).toBe("hard"));
  it("a quarter of the ZIP high or extreme is hard", () => expect(insuranceVerdict(2, hard).level).toBe("hard"));
  it("a High or Moderate zone is shop early", () => {
    expect(insuranceVerdict(2, easy).level).toBe("shop");
    expect(insuranceVerdict(1, easy).level).toBe("shop");
  });
  it("a tenth of the ZIP high or extreme is shop early", () => expect(insuranceVerdict(0, mid).level).toBe("shop"));
  it("otherwise straightforward; unknown zone goes by the ZIP", () => {
    expect(insuranceVerdict(0, easy).level).toBe("easy");
    expect(insuranceVerdict(null, easy).level).toBe("easy");
  });
  it("no ZIP data and no zone: no verdict", () => expect(insuranceVerdict(null, null)).toBeNull());
});

describe("estimate and trend", () => {
  it("scales the ZIP's rate per $1,000 to the coverage", () => {
    expect(estimateForCoverage({ per1k: 2.72 }, 1310000)).toBe(3563);
    expect(estimateForCoverage({ per1k: 2.72 }, "")).toBeNull();
    expect(estimateForCoverage(null, 1e6)).toBeNull();
  });
  it("trend runs first year to last", () => {
    expect(insuranceTrendPct({ byYear: { 2018: 2100, 2023: 3163 } })).toEqual({ pct: 51, from: 2018, to: 2023 });
    expect(insuranceTrendPct({ byYear: { 2023: 3163 } })).toBeNull();
  });
  it("California by name or code", () => {
    expect(isCalifornia("California")).toBe(true);
    expect(isCalifornia("CA")).toBe(true);
    expect(isCalifornia("Oregon")).toBe(false);
  });
});
