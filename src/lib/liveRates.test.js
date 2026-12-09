import { describe, it, expect } from "vitest";
import { liveRateFor, publishedRateFor, rateSpreadFor, NON_QM } from "./liveRates.js";

const rates = { "30yr_fixed": 7.35, "15yr_fixed": 6.95, "30yr_fha": 6.96, "30yr_jumbo": 7.71, estimated: [] };

describe("Non-QM follows the conventional rate plus 0.75%", () => {
  it("adds 0.75 to today's 30-year rate", () => {
    expect(rateSpreadFor(NON_QM)).toBe(0.75);
    expect(liveRateFor(rates, NON_QM, 30)).toBe(8.1);
    expect(publishedRateFor(rates, NON_QM, 30)).toBe(7.35);
  });
  it("uses the 15-year rate on a 15-year term", () => {
    expect(liveRateFor(rates, NON_QM, 15)).toBe(7.7);
  });
  it("leaves every other product on its own published rate", () => {
    expect(liveRateFor(rates, "Conventional", 30)).toBe(7.35);
    expect(liveRateFor(rates, "FHA", 30)).toBe(6.96);
    expect(liveRateFor(rates, "Jumbo", 30)).toBe(7.71);
    expect(liveRateFor(rates, "DSCR", 30)).toBe(null);
    expect(rateSpreadFor("Conventional")).toBe(0);
  });
  it("never builds a rate on an estimated series", () => {
    expect(liveRateFor({ ...rates, estimated: ["15yr_fixed"] }, NON_QM, 15)).toBe(null);
    expect(liveRateFor(null, NON_QM, 30)).toBe(null);
  });
});
