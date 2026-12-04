import { describe, it, expect } from "vitest";
import { quickStartEligible, quickStartField, quickStartLadder, QUICK_CARRY_KEYS } from "./quickStart";

const empty = { isBorrower: true, embed: null, flyer: false, presenting: false, readOnly: false, isRefi: false, zip: "", price: 0, guided: false, seen: false };

describe("quickStartEligible", () => {
  it("starts for a borrower on an empty purchase", () => { expect(quickStartEligible(empty)).toBe(true); });
  it("never for the loan officer or a visitor", () => { expect(quickStartEligible({ ...empty, isBorrower: false })).toBe(false); });
  it("never embedded, on a flyer, read-only or while presenting", () => {
    expect(quickStartEligible({ ...empty, embed: "ops" })).toBe(false);
    expect(quickStartEligible({ ...empty, flyer: true })).toBe(false);
    expect(quickStartEligible({ ...empty, readOnly: true })).toBe(false);
    expect(quickStartEligible({ ...empty, presenting: true })).toBe(false);
  });
  it("never once a ZIP or a price is in", () => {
    expect(quickStartEligible({ ...empty, zip: "94501" })).toBe(false);
    expect(quickStartEligible({ ...empty, price: 800000 })).toBe(false);
  });
  it("never on a refinance, in Guided, or after it was seen", () => {
    expect(quickStartEligible({ ...empty, isRefi: true })).toBe(false);
    expect(quickStartEligible({ ...empty, guided: true })).toBe(false);
    expect(quickStartEligible({ ...empty, seen: true })).toBe(false);
  });
});

describe("quickStartField", () => {
  const t = (...k) => new Set(k);
  it("walks ZIP, price, down", () => {
    expect(quickStartField({ zip: "", price: 0, downPct: 0, touched: t() })).toBe("zip-code");
    expect(quickStartField({ zip: "94501", price: 0, downPct: 0, touched: t("zip-code-done") })).toBe("calc-price");
    expect(quickStartField({ zip: "94501", price: 900000, downPct: 0, touched: t("zip-code-done", "calc-price-done") })).toBe("calc-down");
    expect(quickStartField({ zip: "94501", price: 900000, downPct: 20, touched: t("zip-code-done", "calc-price-done", "calc-down-done") })).toBe(null);
  });
  it("holds on a field until its step is finished", () => {
    expect(quickStartField({ zip: "94501", price: 0, downPct: 0, touched: t() })).toBe("zip-code");
    expect(quickStartField({ zip: "94501", price: 9000, downPct: 0, touched: t("zip-code-done", "calc-price-done") })).toBe("calc-price");
  });
  it("needs a down payment, except on VA", () => {
    const done = t("zip-code-done", "calc-price-done", "calc-down-done");
    expect(quickStartField({ zip: "94501", price: 900000, downPct: 0, loanType: "Conventional", touched: done })).toBe("calc-down");
    expect(quickStartField({ zip: "94501", price: 900000, downPct: 0, loanType: "VA", touched: done })).toBe(null);
  });
});

describe("quickStartLadder", () => {
  it("is three steps and says what is ready", () => {
    const l = quickStartLadder({ zip: "94501", price: 0, downPct: 0 });
    expect(l.map(s => s.id)).toEqual(["zip-code", "calc-price", "calc-down"]);
    expect(l.map(s => s.ready)).toEqual([true, false, false]);
  });
  it("carries its answers into the full walk", () => {
    expect(QUICK_CARRY_KEYS).toContain("transaction-type-done");
    expect(QUICK_CARRY_KEYS).toContain("calc-down-done");
    expect(QUICK_CARRY_KEYS).not.toContain("fico-input-done");
  });
});
