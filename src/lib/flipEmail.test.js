import { describe, it, expect } from "vitest";
import { flipSizing } from "./flip.js";
import { flipLenderEmail, flipLenderEmailHtml, flipLenderSubject } from "./flipEmail.js";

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

  it("adds the scope of work and the project summary", () => {
    const f = { ...flip, condition: "gut", sow: { contPct: 10, permits: "Yes", gc: "Yes", gcName: "Bay Builders", lines: [
      { id: "a", div: "demo", desc: "Gut to studs", labor: 10000, material: 0 },
      { id: "b", div: "finishes", desc: "Fixtures", labor: 5000, material: 15000 },
    ] } };
    const s2 = flipSizing({ price: 880000, flip: f, state: "California" });
    const t = flipLenderEmail({ flip: f, sizing: s2, price: 880000, rate: 10, creditScore: 742, propType: "Single Family", address: "1418 Fruitvale Ave, Oakland, CA", coe: "" });
    expect(t).toContain("Condition: Full gut to the studs");
    expect(t).toContain("SCOPE OF WORK");
    expect(t).toContain("2 line items: $30,000 + 10% contingency $3,000 = $33,000");
    expect(t).toContain("Renovation Budget: $33,000");
    expect(t).toContain("Permits in place: Yes");
    expect(t).toContain("Third-party GC: Yes (Bay Builders)");
    expect(t).toMatch(/Draws: 1\) Plans, permits & demo/);
  });

  it("stops at the sign-off for the send window, which adds the signature", () => {
    const t = flipLenderEmail({ flip, sizing, price: 880000, rate: 10, creditScore: 742, propType: "", address: "", coe: "", lo: { name: "Chris Granger" }, signoff: false });
    expect(t.trim().endsWith("Thank you,")).toBe(true);
    const html = flipLenderEmailHtml({ message: t, signature: "", lo: { name: "Chris Granger", nmls: "952015", company: "Xpert Home Lending" } });
    expect(html).toContain("font-weight:700;margin-top:4px;\">LOAN REQUEST · FIX &amp; FLIP PURCHASE");
    expect(html).toContain("<div>NMLS #952015</div>");
    expect(html).not.toContain("<script");
    expect(flipLenderEmailHtml({ message: "<b>x</b>", signature: "<table>sig</table>" })).toContain("&lt;b&gt;x&lt;/b&gt;");
  });

  it("names the loan, the program and the city in the subject", () => {
    expect(flipLenderSubject({ flip, sizing, address: "1418 Fruitvale Ave, Oakland, CA 94601" })).toBe("$898,000 Fix & Flip Purchase in Oakland: scenario for your terms");
  });
});
