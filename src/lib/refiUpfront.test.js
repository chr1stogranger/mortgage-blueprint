import { describe, it, expect } from "vitest";
import { UFMIP_REFUND_PCT, monthsSinceClosing, ufmipRefund, refiUpfrontRate, refiNewLoan, refiMaxLtv, refiEligibleFrom, refiFeeRows } from "./refiUpfront.js";

const va = { loanType: "VA", currentType: "VA", purpose: "Rate/Term", vaUsage: "First Use" };
const fha = { loanType: "FHA", currentType: "FHA", purpose: "Rate/Term" };

describe("the upfront fee of a refinance", () => {
  it("is 0.5% on an IRRRL, the full fee from another program or with cash out, nothing when exempt", () => {
    expect(refiUpfrontRate(va)).toBe(0.005); expect(refiUpfrontRate({ ...va, vaUsage: "Subsequent" })).toBe(0.005);
    expect(refiUpfrontRate({ ...va, vaUsage: "Disabled" })).toBe(0);
    expect(refiUpfrontRate({ ...va, purpose: "Cash-Out" })).toBeCloseTo(0.0215, 9); expect(refiUpfrontRate({ ...va, currentType: "Conventional", vaUsage: "Subsequent" })).toBeCloseTo(0.033, 9);
    expect(refiUpfrontRate(fha)).toBe(0.0175); expect(refiUpfrontRate({ loanType: "Conventional", currentType: "VA" })).toBe(0);
  });
  it("is financed on top of what the loan pays off; a typed amount holds it inside", () => {
    expect(refiNewLoan({ ...va, need: 400000 })).toMatchObject({ program: "irrrl", base: 400000, fee: 2000, loan: 402000 });
    const t = refiNewLoan({ ...va, need: 400000, total: 402000 }); expect(t.base).toBeCloseTo(400000, 6); expect(t.loan).toBe(402000);
    expect(refiNewLoan({ ...va, need: 400000, typedVaFee: 1234 }).loan).toBe(401234);
  });
  it("FHA credits the old premium by the month, for 36 months, to a new FHA loan only", () => {
    expect(UFMIP_REFUND_PCT).toHaveLength(36); expect([UFMIP_REFUND_PCT[0], UFMIP_REFUND_PCT[11], UFMIP_REFUND_PCT[35]]).toEqual([80, 58, 10]);
    expect([monthsSinceClosing("2026-01-10", "2026-07-10"), monthsSinceClosing("2026-01-10", "2026-07-11")]).toEqual([6, 7]);
    const old = { originalAmount: 407000, closed: "2026-01-10" }; // $7,000 premium on $400,000
    expect(ufmipRefund({ ...old, newClosing: "2026-07-10" })).toBeCloseTo(4900, 2);
    expect(ufmipRefund({ ...old, newClosing: "2029-02-10" })).toBe(0); expect(ufmipRefund({ ...old, closed: "", newClosing: "2026-07-10" })).toBe(0);
    const l = refiNewLoan({ ...fha, need: 400000, ...old, newClosing: "2026-07-10" });
    expect(l.base).toBeCloseTo(395100, 2); expect(l.loan).toBeCloseTo(395100 * 1.0175, 2);
    expect(refiNewLoan({ ...fha, currentType: "Conventional", need: 400000, ...old, newClosing: "2026-07-10" }).refund).toBe(0);
  });
});

describe("80% with no insurance today", () => {
  const conv = { loanType: "Conventional", currentType: "Conventional", purpose: "Rate/Term", capAt80Of: 1000001 };
  it("stops at 80% of the value, to the dollar, when only interest and fees go past it", () => {
    expect(refiNewLoan({ ...conv, need: 803000, principal: 799000 })).toMatchObject({ loan: 800000, capShort: 3000 });
    expect(refiNewLoan({ ...conv, need: 799500, principal: 799000 })).toMatchObject({ loan: 799500, capShort: 0 });
    expect(refiNewLoan({ ...conv, need: 813000, principal: 810000 }).capShort).toBe(0); // the balance itself is over
  });
});

describe("limits, seasoning and rows", () => {
  it("an IRRRL and a streamline have no LTV limit here", () => {
    expect([refiMaxLtv(va), refiMaxLtv(fha), refiMaxLtv({ ...va, purpose: "Cash-Out" }), refiMaxLtv({ loanType: "Conventional", currentType: "Conventional", purpose: "Rate/Term" })]).toEqual([null, null, 0.8, 0.95]);
  });
  it("210 days from the first payment and six payments, whichever is later; conventional has none", () => {
    expect(refiEligibleFrom({ ...va, closed: "2026-10-20" })).toBe("2027-06-29"); // first payment December 1
    expect(refiEligibleFrom({ ...fha, closed: "2027-12-31" })).toBe("2028-08-29"); // over a leap day
    expect(refiEligibleFrom({ loanType: "Conventional", currentType: "Conventional", closed: "2026-10-20" })).toBe(""); expect(refiEligibleFrom({ ...va, closed: "" })).toBe("");
  });
  it("prints the fee out and the refund in, and nothing when there is none", () => {
    expect(refiFeeRows({ fhaUp: 7000, refiNetUpfrontFee: 7000, refiNetUpfrontRefund: 500 })).toEqual([["FHA Upfront MIP (financed)", -7000], ["Old FHA Upfront MIP Refund", 500]]);
    expect(refiFeeRows({ vaFundingFee: 2000, refiNetUpfrontFee: 2000 })[0][0]).toBe("VA Funding Fee (financed)"); expect(refiFeeRows({})).toEqual([]);
  });
});
