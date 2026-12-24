import { describe, it, expect } from "vitest";
import { UFMIP_REFUND_PCT, monthsSinceClosing, ufmipRefund, refiUpfrontRate, refiNewLoan, refiMaxLtv, refiEligibleFrom, refiFeeRows, refiCashTable, refiHeld, miTier, eligibleLine, earlyFirstPayment, firstPaymentLag, firstPaymentDate, paymentsMade } from "./refiUpfront.js";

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
  const conv = { loanType: "Conventional", currentType: "Conventional", purpose: "Rate/Term", holdTierOf: 1000001 };
  it("stops at 80% of the value, to the dollar, when only interest and fees go past it", () => {
    expect(refiNewLoan({ ...conv, need: 803000, principal: 799000 })).toMatchObject({ loan: 800000, capShort: 3000 });
    expect(refiNewLoan({ ...conv, need: 799500, principal: 799000 })).toMatchObject({ loan: 799500, capShort: 0 });
    expect(refiNewLoan({ ...conv, need: 813000, principal: 810000 }).capShort).toBe(0); // the balance itself is over
  });
});

describe("the insurance step the old loan closed in", () => {
  const conv = { loanType: "Conventional", currentType: "Conventional", purpose: "Rate/Term", holdTierOf: 500000, currentMI: 140 };
  const at = (share) => 500000 * share;
  it.each([[0.85, 85], [0.9, 90], [0.95, 95], [0.97, 97]])("%s of value stays there; the rest is cash", (share, ltv) => {
    const l = refiNewLoan({ ...conv, originalAmount: at(share), principal: at(share) - 1500, need: at(share) + 1200.5 });
    expect(l).toMatchObject({ loan: at(share), capLtv: ltv, capOver: 0 }); expect(l.capShort).toBeCloseTo(1200.5, 2);
  });
  it("leaves a loan that has not passed its step, one whose balance is over it, and a cash-out", () => {
    expect(refiNewLoan({ ...conv, originalAmount: 440000, principal: 438000, need: 441000 }).capShort).toBe(0); // 88% closed, 88.2% now
    expect(refiNewLoan({ ...conv, originalAmount: 450000, principal: 450100, need: 452000 }).capShort).toBe(0);
    expect(refiNewLoan({ ...conv, purpose: "Cash-Out", originalAmount: 450000, principal: 449000, need: 452000 }).capShort).toBe(0);
    expect(refiNewLoan({ ...conv, loanType: "FHA", currentType: "FHA", originalAmount: 450000, principal: 449000, need: 452000 }).capShort).toBe(0);
  });
  it("never asks for more than 1.5% of the balance", () => {
    expect(refiNewLoan({ ...conv, originalAmount: 450000, principal: 449000, need: 450000 + 6735 }).capShort).toBe(6735);
    expect(refiNewLoan({ ...conv, originalAmount: 450000, principal: 449000, need: 450000 + 6736 })).toMatchObject({ capShort: 0, capLtv: 0, capOver: 6736, loan: 456736 });
  });
  it("a typed amount is never held", () => { expect(refiNewLoan({ ...conv, originalAmount: 450000, principal: 449000, need: 452000, total: 452000 })).toMatchObject({ loan: 452000, capShort: 0 }); });
  it("names the step", () => { expect([0.8, 0.8001, 0.873, 0.95, 0.99, 0].map(miTier)).toEqual([0.8, 0.85, 0.9, 0.95, 0, 0]); });
});

describe("the closing table every screen shares", () => {
  const calc = { refiNetNewLoan: 407000, fhaUp: 7000, refiNetUpfrontFee: 7000, refiNetUpfrontRefund: 500, refiNetPayoff: 400500, refiNetClosingCosts: 9000, refiNetPrepaids: 4000, refiNetDebts: 1200, refiNetCredits: 800 };
  calc.refiEstCashOut = 407000 - 7000 + 500 - 400500 - 9000 - 4000 - 1200 + 800;
  const sum = (t) => t.rows.reduce((a, [, v]) => a + v, 0);
  it("rows add up to the engine's figure, the financed fee and refund included", () => {
    const t = refiCashTable(calc); expect(t.received).toBeNull(); expect(sum(t)).toBe(t.total); expect(t.total).toBe(calc.refiEstCashOut);
  });
  it("names what is brought in to stay at the insurance step, beside the rows and never in them", () => {
    const t = refiCashTable({ ...calc, refiCapShort: 2884, refiCapLtv: 90 });
    expect(t.held).toEqual({ amount: 2884, label: "Brought in to keep the loan at 90% LTV" }); expect(t.rows).toEqual(refiCashTable(calc).rows); expect(sum(t)).toBe(t.total);
    expect(refiHeld({ refiCapShort: 900, refiCapLtv: 80 }).label).toBe("Brought in to stay at 80% and avoid mortgage insurance");
    expect([refiHeld(calc), refiHeld({ refiCapShort: 900, refiCapLtv: 80, settledOn: true })]).toEqual([null, null]);
  });
  it("on a statement, money escrow holds is outside the rows and the total", () => {
    const t = refiCashTable({ ...calc, settledOn: true, fundsIn: 300 }); expect(t.received).toBe(300); expect(sum(t)).toBe(t.total); expect(t.total + 300).toBe(calc.refiEstCashOut);
  });
  it("says the earliest closing day only while it is ahead", () => {
    expect(eligibleLine({ refiEligibleFrom: "2027-06-29" }, new Date(2026, 11, 24))).toBe("Earliest closing June 29, 2027: FHA and VA need 210 days and six payments.");
    expect([eligibleLine({ refiEligibleFrom: "2026-06-29" }, new Date(2026, 11, 24)), eligibleLine({ refiEligibleFrom: "" })]).toEqual(["", ""]);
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

describe("a closed loan's first payment", () => {
  const first = (closed, interest) => { const d = firstPaymentDate(closed, earlyFirstPayment(closed, interest)); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  it("is the 1st of the second month, or of the next one when the interest came back", () => {
    expect(first("2026-03-03", -210.5)).toBe("2026-4-1"); // a credit
    expect(first("2026-03-20", 940)).toBe("2026-5-1");
    expect(first("2026-03-01", 2600)).toBe("2026-5-1");
    expect(first("2026-03-01", 0)).toBe("2026-4-1"); expect(first("2026-03-05", 0)).toBe("2026-4-1");
    expect(first("2026-03-06", 0)).toBe("2026-5-1");
    for (const silent of [null, undefined, "", "0"]) expect(first("2026-03-01", silent)).toBe("2026-5-1");
  });
  it("goes over a year's end and a leap day", () => {
    expect(first("2026-12-02", -90)).toBe("2027-1-1"); expect(first("2026-12-02", 90)).toBe("2027-2-1"); expect(first("2026-11-30", 90)).toBe("2027-1-1");
    expect(first("2028-02-01", 0)).toBe("2028-3-1"); expect(first("2028-01-31", 100)).toBe("2028-3-1"); expect(first("2028-02-29", 100)).toBe("2028-4-1");
  });
  it("a credit on a closing late in the month is money that went out the month after", () => {
    expect(first("2026-03-29", -120)).toBe("2026-5-1");
  });
  it("the usual month is back once the closing date is another month's", () => {
    const early = earlyFirstPayment("2026-03-03", -210.5); expect(early).toBe(20260401);
    expect([firstPaymentLag("2026-03-03", early), firstPaymentLag("2026-04-03", early), firstPaymentLag("2026-03-03"), firstPaymentLag("", early)]).toEqual([0, 1, 1, 1]);
  });
  it("counts the payments due so far", () => {
    const at = (d, early) => paymentsMade("2026-03-03", early, new Date(2026, ...d));
    expect([at([2, 31]), at([3, 30]), at([4, 1]), at([5, 1])]).toEqual([0, 0, 1, 2]);
    expect([at([2, 31], 20260401), at([3, 1], 20260401), at([5, 1], 20260401)]).toEqual([0, 1, 3]);
  });
  it("moves the first day an FHA or VA refinance can close", () => {
    const va = { loanType: "VA", currentType: "VA", closed: "2026-10-02" };
    expect(refiEligibleFrom({ ...va, early: 20261101 }) < refiEligibleFrom(va)).toBe(true);
  });
});

describe("the LTV limit follows who lives there", () => {
  const max = (loanPurpose, purpose = "Rate/Term", units = 1, loanType = "Conventional") => refiMaxLtv({ loanType, currentType: loanType, purpose, loanPurpose, units });
  it("second home 90 / 75, investment 75 / 75 (70 on 2 to 4 units), primary as before", () => {
    expect([max("Refi 2nd Home"), max("Refi 2nd Home", "Cash-Out"), max("Refi Investment"), max("Refi Investment", "Cash-Out"), max("Refi Investment", "Cash-Out", 3)]).toEqual([0.9, 0.75, 0.75, 0.75, 0.7]);
    expect([max("Refi Rate/Term"), max(undefined), max("Refi Cash-Out", "Cash-Out"), max("Purchase Investment")]).toEqual([0.95, 0.95, 0.8, 0.95]);
    expect(max("Refi Investment", "Rate/Term", 1, "VA")).toBeNull();
  });
});
