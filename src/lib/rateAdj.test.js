import { describe, it, expect } from "vitest";
import { clampAdj, withAdj, fmtAdj, fmtRate, adjKey, adjsFromState, reasonsFor } from "./rateAdj.js";

describe("rate adjustment", () => {
  it("snaps to 0.125 steps and caps at 1.50", () => {
    expect(clampAdj(0.5)).toBe(0.5);
    expect(clampAdj(0.13)).toBe(0.125);
    expect(clampAdj(2)).toBe(1.5);
    expect(clampAdj(-3)).toBe(-1.5);
    expect(clampAdj("x")).toBe(0);
    expect(clampAdj(undefined)).toBe(0);
  });
  it("adds to the market rate", () => {
    expect(withAdj(7.05, 0.5)).toBe(7.55);
    expect(withAdj(7.05, -0.25)).toBe(6.8);
    expect(withAdj(7.05, 0.125)).toBe(7.175);
    expect(withAdj(7.05, 0)).toBe(7.05);
  });
  it("formats with a real minus sign", () => {
    expect(fmtAdj(0.5)).toBe("+0.50%");
    expect(fmtAdj(-0.25)).toBe("−0.25%");
    expect(fmtAdj(0.125)).toBe("+0.125%");
    expect(fmtRate(7.5)).toBe("7.50%");
    expect(fmtRate(7.175)).toBe("7.175%");
  });
  it("keeps one adjustment per product", () => {
    expect(adjKey("FHA", 30)).toBe("FHA 30");
    expect(adjKey("Conventional", 15)).not.toBe(adjKey("Conventional", 30));
    const saved = adjsFromState({ rateAdjs: { "Conventional 30": { adj: 0.5, reason: "Investment property" }, "FHA 30": { adj: 0 } } });
    expect(Object.keys(saved)).toEqual(["Conventional 30"]);
    expect(saved["Conventional 30"].adj).toBe(0.5);
  });
  it("moves a first-version save onto the product it was saved on", () => {
    expect(adjsFromState({ rateAdj: 0.5, rateAdjReason: "Condo", loanType: "VA (First Use)", term: 30 }))
      .toEqual({ "VA 30": { adj: 0.5, reason: "Condo", setAt: "", by: "", nmls: "" } });
    expect(adjsFromState({ rateAdj: 0 })).toEqual({});
    expect(adjsFromState({})).toEqual({});
  });
  it("offers no investment or second-home reason on FHA, VA or USDA", () => {
    expect(reasonsFor("FHA")).not.toContain("Investment property");
    expect(reasonsFor("Conventional")).toContain("Investment property");
  });
});
