import { describe, it, expect } from "vitest";
import { reoDti, reoNetsRent } from "./reoDti.js";

const mortgage = (over = {}) => ({ id: "m1", type: "Mortgage", monthly: 4501, linkedReoId: "1", ...over });
const home = (over = {}) => ({
  id: 1, occupancy: "Departing", propUse: "Primary", includesTI: true,
  payment: 4501, rentalIncome: 0, reoTax: 0, reoIns: 0, reoHoa: 0, ...over,
});

describe("reoNetsRent", () => {
  it("is true for an investment property, rented or not", () => {
    expect(reoNetsRent({ occupancy: "Invest.", propUse: "Investment", rentalIncome: 0 })).toBe(true);
  });
  it("is true for a departing home only once rent is typed in", () => {
    expect(reoNetsRent(home({ rentalIncome: 4500 }))).toBe(true);
    expect(reoNetsRent(home({ rentalIncome: 0 }))).toBe(false);
    expect(reoNetsRent(home({ rentalIncome: "" }))).toBe(false);
  });
  it("is false for a primary or second home even with rent on the row", () => {
    expect(reoNetsRent({ occupancy: "Primary", propUse: "Primary", rentalIncome: 2000 })).toBe(false);
    expect(reoNetsRent({ occupancy: "Second", propUse: "Second Home", rentalIncome: 2000 })).toBe(false);
  });
});

describe("reoDti", () => {
  it("a rented departing home nets 75% of rent against its linked mortgage", () => {
    // 6950 Chambers Drive: $4,500 rent, $4,501 payment, taxes and insurance in the payment.
    const out = reoDti([home({ rentalIncome: 4500 })], [mortgage()]);
    expect(out.reoInvestmentNet).toBeCloseTo(4500 * 0.75 - 4501, 6); // -1,126
    expect(out.reoPrimaryDebt).toBe(0);
    expect([...out.reoLinkedDebtIds]).toEqual(["m1"]); // not also counted as a debt
  });

  it("matches the same home filed as an investment", () => {
    const debts = [mortgage()];
    const departing = reoDti([home({ rentalIncome: 4500 })], debts);
    const invest = reoDti([home({ rentalIncome: 4500, occupancy: "Invest.", propUse: "Investment" })], debts);
    expect(departing.reoInvestmentNet).toBe(invest.reoInvestmentNet);
    expect([...departing.reoLinkedDebtIds]).toEqual([...invest.reoLinkedDebtIds]);
  });

  it("a departing home with no rent still counts its full payment", () => {
    const linked = reoDti([home()], [mortgage()]);
    expect(linked.reoInvestmentNet).toBe(0);
    expect(linked.reoPrimaryDebt).toBe(0);            // the mortgage stays in the debt list
    expect(linked.reoLinkedDebtIds.size).toBe(0);
    const unlinked = reoDti([home()], []);
    expect(unlinked.reoPrimaryDebt).toBe(4501);       // no debt row, so the REO payment counts
  });

  it("adds taxes, insurance and HOA when the payment leaves them out", () => {
    const row = home({ rentalIncome: 6000, includesTI: false, reoTax: 700, reoIns: 150, reoHoa: 50 });
    const out = reoDti([row], [mortgage({ monthly: 3000 })]);
    expect(out.reoInvestmentNet).toBeCloseTo(6000 * 0.75 - (3000 + 900), 6); // +600 income
  });

  it("skips a lien that is being paid off, and the subject property's row", () => {
    const paid = reoDti([home({ rentalIncome: 4500 })], [mortgage({ payoff: "Yes - at Escrow" })]);
    expect(paid.reoLinkedDebtIds.size).toBe(0);
    expect(paid.reoInvestmentNet).toBeCloseTo(4500 * 0.75 - 4501, 6); // falls back to the row's payment
    const subject = reoDti([{ id: 2, occupancy: "Primary (Subj)", propUse: "Primary", payment: 5000 }], []);
    expect(subject).toMatchObject({ reoInvestmentNet: 0, reoPrimaryDebt: 0 });
  });
});
