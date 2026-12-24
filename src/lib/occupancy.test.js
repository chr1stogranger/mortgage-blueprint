import { describe, it, expect } from "vitest";
import { occupancyIn, refiOccupancyOf, refiPurposeFor, isInvestmentPurpose, purchasePurposeOf } from "./occupancy.js";
import { subjectReoRow } from "./subjectLiens.js";
import { pmiCardRateFor } from "./miRate.js";

describe("who lives in the home", () => {
  it("reads a file's own words", () => {
    expect(["Purchase 2nd Home", "second home", "SecondHome", "Refi 2nd Home"].map(occupancyIn)).toEqual(Array(4).fill("second"));
    expect(["Purchase Investment", "investment property", "Non-Owner Occupied"].map(occupancyIn)).toEqual(Array(3).fill("investment"));
    expect(["Purchase Primary", "Refi Rate/Term", "", null].map(occupancyIn)).toEqual(Array(4).fill(""));
  });
  it("goes to a refinance and back to a purchase", () => {
    for (const o of ["primary", "second", "investment"]) expect(refiOccupancyOf(refiPurposeFor(o))).toBe(o);
    expect(["Refi 2nd Home", "Refi Investment", "Refi Rate/Term"].map(purchasePurposeOf)).toEqual(["Purchase 2nd Home", "Purchase Investment", "Refi Rate/Term"]);
    expect(["Purchase Investment", "Refi Investment", "Refi 2nd Home", "Purchase Primary"].map(isInvestmentPurpose)).toEqual([true, true, false, false]);
    const row = (loanPurpose) => subjectReoRow({ id: 1, address: "1 Main St", value: 500000, propType: "Condo", loanPurpose, balance: 1, payment: 1 });
    expect([row("Refi 2nd Home"), row("Refi Investment")]).toEqual([row("Purchase 2nd Home"), row("Purchase Investment")]);
  });
  it("prices UWM's mortgage insurance by it, and leaves purchases as they were", () => {
    const at = (loanPurpose) => pmiCardRateFor(0.85, { source: "uwm", creditScore: 740, borrowers: 1, term: 30, loanPurpose });
    expect(at("Refi 2nd Home")).toBeGreaterThan(at("Refi Rate/Term")); expect(at("Refi Investment")).toBe(at("Purchase Investment"));
    expect(at("Purchase 2nd Home")).toBe(at("Purchase Primary"));
  });
});
