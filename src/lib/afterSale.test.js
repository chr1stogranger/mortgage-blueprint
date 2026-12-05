import { describe, it, expect } from "vitest";
import { oldHomePayment, afterSale, afterSaleSentence, allocateProceeds, normalizeSaleAfter, recastAllowed, saleAfterApplies } from "./afterSale.js";

const fmt = (n) => "$" + Math.round(n).toLocaleString("en-US");
// $1.5M purchase, 20% down, 6.75% for 30 years; the old home nets $666,269.
const base = {
  loan: 1200000, rate: 6.75, termYears: 30, pi: 7783.18, other: 1763, mi: 0, loanType: "Conventional",
  value: 1500000, net: 666269, oldPayment: 2900, marketRate: 6.25,
};
const after = (saleAfter, over = {}) => afterSale({ ...base, ...over, saleAfter: { when: "after", ...saleAfter } });

describe("allocateProceeds", () => {
  it("uses all, holds some back, or adds savings", () => {
    expect(allocateProceeds({ net: 666269, mode: "all" })).toEqual({ apply: 666269, keep: 0, extra: 0 });
    expect(allocateProceeds({ net: 666269, mode: "hold", amount: 66269 })).toEqual({ apply: 600000, keep: 66269, extra: 0 });
    expect(allocateProceeds({ net: 666269, mode: "extra", amount: 50000 })).toEqual({ apply: 716269, keep: 0, extra: 50000 });
  });
  it("cannot hold back more than the sale nets", () => {
    expect(allocateProceeds({ net: 100000, mode: "hold", amount: 250000 })).toEqual({ apply: 0, keep: 100000, extra: 0 });
  });
});

describe("afterSale", () => {
  it("shows nothing until the home sells after closing and nets something", () => {
    expect(afterSale({ ...base, saleAfter: { when: "before" } })).toBeNull();
    expect(after({}, { net: 0 })).toBeNull();
    expect(after({}, { loan: 0 })).toBeNull();
  });

  it("pays down the balance in the month of the sale, not the original loan", () => {
    const v = after({ months: 4, mode: "hold", amount: 66269, costs: 6500, recastFee: 250 });
    expect(Math.round(v.balance)).toBe(1195832);
    expect(v.apply).toBe(600000);
    expect(v.keep).toBe(66269);
    expect(Math.round(v.refi.loan)).toBe(602332);     // balance − 600,000 + 6,500
    expect(Math.round(v.refi.pi)).toBe(3709);
    expect(Math.round(v.recast.loan)).toBe(595832);
    expect(Math.round(v.recast.pi)).toBe(3878);        // same rate, 356 months left
    expect(v.recast.termMonths).toBe(356);
    expect(Math.round(v.closing.total)).toBe(12446);   // both homes
    expect(Math.round(v.refi.total)).toBe(5472);
    expect(v.better).toBe("refi");
    expect(v.breakeven).toBe(37);                      // $6,250 more ÷ $169 a month
  });

  it("with no months typed it uses the loan at closing", () => {
    const v = after({ mode: "all" });
    expect(v.monthsSet).toBe(false);
    expect(v.balance).toBe(1200000);
    expect(v.refi.cost).toBeNull();                    // costs not entered, never $0
    expect(v.breakeven).toBeNull();
  });

  it("follows today's rate until one is typed, and falls back to the note rate", () => {
    expect(after({}).refi.rateFrom).toBe("market");
    expect(after({ rate: 5.875 }).refi.rate).toBe(5.875);
    expect(after({ rate: 5.875 }).refi.rateFrom).toBe("typed");
    const same = after({}, { marketRate: null });
    expect(same.refi.rate).toBe(6.75);
    expect(same.refi.rateFrom).toBe("same");
  });

  it("a sale that covers the loan pays it off", () => {
    const v = after({ months: 3 }, { loan: 500000, pi: 3243, value: 900000 });
    expect(v.paidOff).toBe(true);
    expect(Math.round(v.leftover)).toBe(Math.round(666269 - v.balance));
    expect(v.refi.loan).toBe(0);
    expect(v.refi.pi).toBe(0);
    expect(v.refi.total).toBe(1763);
  });

  it("a recast is the lower payment when rates have not dropped", () => {
    const v = after({ months: 6, costs: 6500 }, { marketRate: 6.75 });
    expect(v.better).toBe("recast");
    expect(v.breakeven).toBeNull();
  });

  it("FHA, VA and USDA loans get no recast column", () => {
    expect(recastAllowed("FHA")).toBe(false);
    expect(after({}, { loanType: "FHA" }).recast).toBeNull();
    expect(recastAllowed("Jumbo")).toBe(true);
    expect(saleAfterApplies("Fix & Flip")).toBe(false);
  });

  it("conventional mortgage insurance comes off at 80% and stays on FHA", () => {
    const conv = after({ months: 2 }, { loan: 1425000, pi: 9242.5, mi: 600 });
    expect(conv.refi.ltv).toBeLessThan(0.8);
    expect(conv.refi.mi).toBe(0);
    expect(conv.recast.mi).toBe(0);
    expect(conv.miDrops).toBe(true);
    const fha = after({ months: 2 }, { loan: 1425000, pi: 9242.5, mi: 600, loanType: "FHA" });
    expect(fha.refi.mi).toBeGreaterThan(0);
  });

  it("an interest-only payment leaves the balance alone", () => {
    const v = after({ months: 12 }, { pi: 6750 });
    expect(v.balance).toBe(1200000);
  });

  it("leaves the old home out when its payment is unknown", () => {
    const v = after({}, { oldPayment: null });
    expect(v.closing.old).toBeNull();
    expect(v.closing.total).toBe(v.closing.home);
  });
});

describe("oldHomePayment", () => {
  const reo = { id: 7, payment: 2400, reoTax: 300, reoIns: 100, reoHoa: 0 };
  it("is the row's payment plus what it leaves out", () => {
    expect(oldHomePayment(reo, [])).toBe(2800);
    expect(oldHomePayment({ ...reo, includesTI: true }, [])).toBe(2400);
  });
  it("uses linked liens that are still being paid", () => {
    const debts = [{ linkedReoId: "7", type: "Mortgage", monthly: 2100 }, { linkedReoId: "7", type: "HELOC", monthly: 250, payoff: "Yes - at Escrow" }];
    expect(oldHomePayment(reo, debts)).toBe(2500);
  });
  it("is unknown with no linked row", () => {
    expect(oldHomePayment(null, [])).toBeNull();
    expect(oldHomePayment({ id: 1 }, [])).toBeNull();
  });
});

describe("normalizeSaleAfter", () => {
  it("keeps blanks blank and drops junk", () => {
    const n = normalizeSaleAfter({ when: "after", months: "", mode: "sideways", amount: -5, costs: "", rate: 0 });
    expect(n).toEqual({ when: "after", months: null, mode: "all", amount: 0, rate: null, costs: null, recastFee: null });
    expect(normalizeSaleAfter(null).when).toBe("before");
    expect(normalizeSaleAfter({ months: 4.4, costs: 0 })).toMatchObject({ months: 4, costs: null });
  });
});

describe("afterSaleSentence", () => {
  const text = (v) => afterSaleSentence(v, fmt).map((p) => p.t).join("");
  it("says what goes on the loan, what is kept and which way is lower", () => {
    const s = text(after({ months: 4, mode: "hold", amount: 66269, costs: 6500, recastFee: 250 }));
    expect(s).toContain("puts $600,000 on the new loan and leaves $66,269 in the bank");
    expect(s).toContain("from $12,446 with both homes to $5,472");
    expect(s).toContain("Refinancing at 6.25% is $169 a month lower than a recast and costs $6,250 more: even in 37 months");
  });
  it("a payoff reads as paid off", () => {
    expect(text(after({}, { loan: 500000, pi: 3243 }))).toContain("pays the new loan off, with");
  });
  it("is empty with nothing to show", () => {
    expect(afterSaleSentence(null, fmt)).toEqual([]);
  });
});
