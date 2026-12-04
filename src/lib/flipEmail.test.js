import { describe, it, expect } from "vitest";
import { flipSizing } from "./flip.js";
import { flipLenderEmail } from "./flipEmail.js";

describe("flipLenderEmail", () => {
  const flip = { rehab: 150000, arv: 1250000, ltcPct: 90, arvPct: 75, downReq: 15, vesting: "LLC", entity: "Oak Street Holdings LLC", exp: { flips: 4, refiHolds: 2, years: 6 }, brokerPts: 2 };
  const sizing = flipSizing({ price: 880000, flip, state: "California" });
  const text = flipLenderEmail({ flip, sizing, price: 880000, rate: 10, creditScore: 742, propType: "Single Family", address: "1418 Fruitvale Ave", coe: "01/30/2027", brokerFees: 1495, lo: { name: "Chris Granger", nmls: "952015", company: "Xpert Home Lending" } });

  it("lays out the request the way Kim's form does", () => {
    expect(text).toContain("LOAN REQUEST · FIX & FLIP PURCHASE");
    expect(text).toContain("Down Payment: 15% ($132,000)");
    expect(text).toContain("Base Loan Amount: $748,000 (85.0% LTV)");
    expect(text).toContain("Rehab Funding: 100% ($150,000 lender-funded, $0 borrower-funded)");
    expect(text).toContain("Total Loan Requested: $898,000 (87.2% LTC)");
    expect(text).toContain("ARV: $1,250,000 (71.8% LTARV, 82.4% LTCARV)");
    expect(text).toContain("Experience: 4 flips, 2 refi-holds (last 36 months), 6 years investing");
    expect(text).toContain("Vesting: LLC (Oak Street Holdings LLC)");
    expect(text).toContain("Broker comp: 2 points ($17,960) + $1,495 in fees");
    expect(text).toContain("Chris Granger · NMLS #952015 · Xpert Home Lending");
  });

  it("marks what's missing", () => {
    const t = flipLenderEmail({ flip: {}, sizing: null, price: 500000, rate: 0, creditScore: 0, propType: "", address: "", coe: "" });
    expect(t).toContain("Renovation Budget: [ ]");
    expect(t).toContain("Credit Score: [ ]");
  });

  it("writes a refinance with its payoff and cash out", () => {
    const f = { txn: "refi", rehab: 150000, arv: 1250000, origPrice: 880000, payoff: 0, acquired: "2026-11-20" };
    const s = flipSizing({ price: 900000, flip: f, state: "California" });
    const t = flipLenderEmail({ flip: f, sizing: s, price: 900000, rate: 10, creditScore: 720, propType: "Single Family", address: "x", coe: "" });
    expect(t).toContain("FIX & FLIP REFINANCE");
    expect(t).toContain("Existing Loan Payoff: $0 (owned free and clear)");
    expect(t).toContain("Original Purchase Price: $880,000 (acquired 2026-11-20)");
  });
});
