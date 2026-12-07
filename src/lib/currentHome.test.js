import { describe, it, expect } from "vitest";
import { currentHomeForTax, currentHomeRow } from "./currentHome.js";

describe("currentHomeForTax", () => {
  it("is null for a renter or with only rentals and the subject row", () => {
    expect(currentHomeForTax([], [])).toBe(null);
    expect(currentHomeForTax([{ id: 1, occupancy: "Invest." }, { id: 2, occupancy: "Primary (Subj)" }], [])).toBe(null);
  });
  it("prefers the departing home, reads tax × 12 and linked liens at their rates", () => {
    const reos = [{ id: 1, occupancy: "Primary", reoTax: 100 }, { id: 2, occupancy: "Departing", reoTax: 750, address: " 12 Oak St " }];
    const debts = [
      { type: "Mortgage", linkedReoId: "2", balance: 400000, rate: 3 },
      { type: "HELOC", linkedReoId: "2", balance: 100000, rate: 8 },
      { type: "Auto", linkedReoId: "2", balance: 20000, rate: 5 },
    ];
    expect(currentHomeRow(reos).id).toBe(2);
    const c = currentHomeForTax(reos, debts);
    expect(c.yearlyTax).toBe(9000);
    expect(c.loan).toBe(500000);
    expect(c.mortInt).toBeCloseTo(20000, 6);
    expect(c.rate).toBeCloseTo(4, 6);
    expect(c.taxKnown && c.rateKnown).toBe(true);
    expect(c.address).toBe("12 Oak St");
  });
  it("never guesses: a balance with no rate, or no tax typed, is unknown and $0", () => {
    const c = currentHomeForTax([{ id: 5, occupancy: "Primary", mortgageBalance: 300000 }], []);
    expect(c.mortInt).toBe(0);
    expect(c.rateKnown).toBe(false);
    expect(c.taxKnown).toBe(false);
    const d = currentHomeForTax([{ id: 5, occupancy: "Primary" }], [{ type: "Mortgage", linkedReoId: "5", balance: 300000, rate: 0 }]);
    expect(d.rateKnown).toBe(false);
  });
  it("free and clear is known", () => {
    expect(currentHomeForTax([{ id: 5, propUse: "Primary", reoTax: 500 }], []).rateKnown).toBe(true);
  });
});
