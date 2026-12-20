import { describe, it, expect } from "vitest";
import { miRateFor, miInputsOf, financedFeesOf } from "./miRate.js";

const rate = (s, ltv, baseLoan = 582000) => miRateFor({ ...miInputsOf(s), ltv, baseLoan });
const conv = { loanType: "Conventional", creditScore: 720 };

describe("mortgage insurance off a saved scenario", () => {
 it("goes by the credit score and the down payment", () => {
  expect(582000 * rate(conv, 0.97) / 12).toBeCloseTo(421.95, 2);
  expect(rate({ ...conv, creditScore: 780 }, 0.97)).toBe(0.0058);
  expect(rate(conv, 0.90)).toBe(0.0046);
  expect(rate(conv, 0.80)).toBe(0);
 });
 it("takes a typed rate, then the loan officer's band, then the card", () => {
  const own = { ...conv, pmiChartOverrides: { 97: 0.5 } };
  expect(rate(own, 0.97)).toBeCloseTo(0.005);
  expect(rate({ ...own, pmiRateLocked: false, pmiRateOverride: 0.4 }, 0.97)).toBeCloseTo(0.004);
  expect(rate({ ...own, pmiRateLocked: false, pmiRateOverride: 0.4 }, 0.80)).toBe(0);
  expect(rate({ ...conv, pmiSource: "uwm" }, 0.97)).toBeCloseTo(0.006);
 });
 it("FHA and USDA have their own schedules; the rest have none", () => {
  expect(rate({ loanType: "FHA" }, 0.965)).toBe(0.0055);
  expect(rate({ loanType: "FHA" }, 0.90)).toBe(0.005);
  expect(rate({ loanType: "FHA" }, 0.965, 900000)).toBe(0.0075);
  expect(rate({ loanType: "USDA" }, 1)).toBe(0.0035);
  for (const t of ["VA", "Jumbo", "Non-QM", "DSCR", "HELOC", "All In One"]) expect(rate({ loanType: t }, 0.95)).toBe(0);
 });
});

describe("financed fees off a saved scenario", () => {
 it("VA follows use and down payment", () => {
  expect(financedFeesOf({ loanType: "VA" }, 100000, 0).vaFF).toBeCloseTo(2150);
  expect(financedFeesOf({ loanType: "VA", vaUsage: "Disabled" }, 100000, 0).vaFF).toBe(0);
  expect(financedFeesOf({ loanType: "VA", vaFundingFeeLocked: false, vaFundingFeeOverride: 900 }, 100000, 0).vaFF).toBe(900);
  // A typed VA fee left in a saved scenario never charges a non-VA loan.
  expect(financedFeesOf({ loanType: "Conventional", vaFundingFeeLocked: false, vaFundingFeeOverride: 900 }, 100000, 20).vaFF).toBe(0);
 });
 it("USDA and FHA", () => {
  expect(financedFeesOf({ loanType: "USDA" }, 100000, 0).usdaFee).toBe(1000);
  expect(financedFeesOf({ loanType: "FHA" }, 100000, 3.5).fhaUp).toBeCloseTo(1750);
 });
});
