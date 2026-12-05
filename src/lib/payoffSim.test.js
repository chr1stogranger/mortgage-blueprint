import { describe, it, expect } from "vitest";
import { amortPayment, simulatePayoff, extraSavings, spanText } from "./payoffSim.js";

const LOAN = { loan: 1000000, ratePct: 6.375, months: 360 };

describe("amortPayment", () => {
  it("matches the standard payment", () => {
    expect(amortPayment(1000000, 6.375, 360)).toBeCloseTo(6238.70, 1);
    expect(amortPayment(300000, 0, 360)).toBeCloseTo(833.33, 2);
    expect(amortPayment(0, 6, 360)).toBe(0);
  });
});

describe("simulatePayoff", () => {
  it("pays the loan off on the last scheduled payment with nothing extra", () => {
    const s = simulatePayoff(LOAN);
    expect(s.last).toBe(360);
    expect(s.payoff).toBeGreaterThan(359.9);
    expect(s.bal[360]).toBeLessThan(0.01);
    // interest over the life = payments made less the loan
    expect(s.totInt).toBeCloseTo(s.pi * 360 - 1000000, 0);
  });
  it("splits the first payment into interest and principal", () => {
    const s = simulatePayoff(LOAN);
    expect(s.intr[1]).toBeCloseTo(5312.5, 2);
    expect(s.prin[1]).toBeCloseTo(926.2, 1);
    expect(s.bal[1]).toBeCloseTo(1000000 - 926.2, 1);
  });
  it("ends early with extra principal and never overpays the last payment", () => {
    const s = simulatePayoff({ ...LOAN, extra: 1000 });
    expect(s.last).toBeLessThan(360);
    expect(s.prin[1]).toBeCloseTo(1926.2, 1);
    expect(s.prin[s.last] + s.intr[s.last]).toBeLessThanOrEqual(s.pi + 1000 + 0.01);
    expect(s.bal[s.last]).toBeLessThan(0.01);
    expect(s.prin[s.last + 1]).toBe(0);
    let paid = 0; for (let m = 1; m <= s.last; m++) paid += s.prin[m];
    expect(paid).toBeCloseTo(1000000, 0);
  });
  it("drops conventional mortgage insurance at 78% of the value, sooner with extra", () => {
    const mi = { monthly: 300, mode: "ltv", value: 1000000 };
    const base = simulatePayoff({ loan: 950000, ratePct: 6.375, months: 360, mi });
    const fast = simulatePayoff({ loan: 950000, ratePct: 6.375, months: 360, mi, extra: 1500 });
    expect(base.miLast).toBeGreaterThan(0);
    expect(base.bal[base.miLast]).toBeLessThanOrEqual(780000 + base.prin[base.miLast]);
    expect(base.mi[base.miLast + 1]).toBe(0);
    expect(fast.miLast).toBeLessThan(base.miLast);
    expect(base.totMi).toBeCloseTo(300 * base.miLast, 2);
  });
  it("keeps insurance for a set number of payments or for life", () => {
    expect(simulatePayoff({ ...LOAN, mi: { monthly: 200, mode: "months", months: 132 } }).miLast).toBe(132);
    expect(simulatePayoff({ ...LOAN, mi: { monthly: 200, mode: "life" } }).miLast).toBe(360);
    expect(simulatePayoff(LOAN).miLast).toBe(0);
  });
});

describe("extraSavings", () => {
  it("saves nothing with nothing extra", () => {
    const s = extraSavings(LOAN);
    expect(s.interestSaved).toBe(0);
    expect(s.monthsSaved).toBe(0);
  });
  it("saves more the more is added", () => {
    const a = extraSavings({ ...LOAN, extra: 500 }), b = extraSavings({ ...LOAN, extra: 5000 });
    expect(a.interestSaved).toBeGreaterThan(200000);
    expect(b.interestSaved).toBeGreaterThan(a.interestSaved);
    expect(b.monthsSaved).toBeGreaterThan(a.monthsSaved);
    expect(a.payoff + a.monthsSaved).toBeCloseTo(360, 0);
  });
});

describe("spanText", () => {
  it("reads as years and months", () => {
    expect(spanText(90)).toBe("7 yr 6 mo");
    expect(spanText(9)).toBe("9 mo");
    expect(spanText(360)).toBe("30 yr");
    expect(spanText(0)).toBe("0 mo");
  });
});
