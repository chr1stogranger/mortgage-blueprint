import { describe, it, expect } from "vitest";
import { ariveFacts, ariveFees, ariveCashCheck } from "./ariveCosts.js";

const buy = { isRefi: false, propertyTBD: false, loanPurpose: "Purchase Primary", salesPrice: 1000000, fixedAssessments: 1500, discountPts: 0, discountAmt: null, creditReportFee: 134, hiddenFees: [] };
const monthlyTax = (s, f) => ((s.salesPrice - (s.loanPurpose === "Purchase Primary" ? 7000 : 0)) * f.taxBaseRateOverride / 100 + f.fixedAssessments) / 12;

describe("ariveFacts", () => {
  it("a purchase's tax and insurance come out at Arive's monthly figure", () => {
    const { fields, list } = ariveFacts({ tax_monthly: 1269.47, insurance_monthly: 323.66, hoa_monthly: 272 }, buy);
    expect(monthlyTax(buy, fields)).toBeCloseTo(1269.47, 2);
    expect(fields).toMatchObject({ annualIns: 3883.92, annualInsAuto: false, taxRateLocked: false, hoa: 272 });
    expect(list.map((l) => l.key)).toEqual(["tax", "ins", "hoa"]);
  });
  it("a second home has no homeowner's exemption in the math", () => {
    const s = { ...buy, loanPurpose: "Purchase 2nd Home" };
    expect(monthlyTax(s, ariveFacts({ tax_monthly: 1269.47 }, s).fields)).toBeCloseTo(1269.47, 2);
  });
  it("with no address yet, tax and insurance stay the Blueprint's own", () => {
    for (const propertyTBD of [true, undefined]) {
      const { fields, list } = ariveFacts({ tax_monthly: 2000, insurance_monthly: 200, hoa_monthly: 300 }, { ...buy, propertyTBD });
      expect(fields).toEqual({ hoa: 300 }); expect(list).toHaveLength(1);
    }
  });
  it("a refinance keeps both by the year, and takes no seller credit or deposit", () => {
    const { fields } = ariveFacts({ tax_monthly: 1355.1, insurance_monthly: 236.64, seller_credit: 5000, earnest_money: 9000 }, { isRefi: true, loanPurpose: "Refi Rate/Term", salesPrice: 1600000 });
    expect(fields).toMatchObject({ refiAnnualTax: 16261.2, annualIns: 2839.68, refiAnnualIns: 2839.68 });
    expect(fields.sellerCredit).toBeUndefined(); expect(fields.emdFlat).toBeUndefined();
  });
  it("earnest money sets the amount, never that it was paid", () => {
    const { fields } = ariveFacts({ seller_credit: 20000, earnest_money: 13500 }, buy);
    expect(fields).toEqual({ sellerCredit: 20000, sellerCreditPct: null, emdFlat: 13500, emdLocked: false });
  });
  it("never touches a fee, and an older Ops with no costs changes nothing", () => {
    expect(ariveFacts({ discount_points: 1, credit_report_fee: 219 }, buy)).toEqual({ fields: {}, list: [] });
    expect(ariveFacts(undefined, buy)).toEqual({ fields: {}, list: [] });
  });
});

describe("ariveFees", () => {
  it("points are a percent of the loan", () => {
    const f = ariveFees({ discount_points: 1.475, credit_report_fee: 95 }, buy, 800000);
    expect(f.rows.map((r) => [r.key, r.mine, r.arive])).toEqual([["points", 0, 11800], ["credit", 134, 95]]);
    expect(f.fields).toEqual({ discountPts: 1.475, discountAmt: null, creditReportFee: 95 });
    expect(f.change).toBe(11761);
  });
  it("a fee that already matches is not asked about", () => {
    const f = ariveFees({ credit_report_fee: 134 }, buy, 800000);
    expect(f).toMatchObject({ rows: [], fields: {}, any: true, change: 0 });
    expect(ariveFees({}, buy, 800000).any).toBe(false);
  });
  it("points kept in dollars are replaced by the percent", () => {
    const f = ariveFees({ discount_points: 1 }, { ...buy, discountAmt: 500 }, 400000);
    expect(f.rows[0]).toMatchObject({ mine: 500, arive: 4000 });
    expect(f.fields.discountAmt).toBeNull();
  });
  it("a row taken off the sheet comes back, and the others stay off", () => {
    const f = ariveFees({ credit_report_fee: 219 }, { ...buy, hiddenFees: ["creditReportFee", "mersFee"] }, 400000);
    expect(f.rows[0].mine).toBe(0); expect(f.fields.hiddenFees).toEqual(["mersFee"]);
  });
});

describe("ariveCashCheck", () => {
  it("takes an unpaid deposit off ours before comparing", () => {
    expect(ariveCashCheck({ cash_to_close: 399484.69 }, { ours: 462000, emdUnpaid: 63600 })).toEqual({ arive: 399484.69, mine: 398400, apart: -1084.69, lessEmd: true });
  });
  it("says nothing on a refinance or with no figure", () => {
    expect(ariveCashCheck({ cash_to_close: 5000 }, { ours: 1, isRefi: true })).toBeNull();
    expect(ariveCashCheck({}, { ours: 1 })).toBeNull();
  });
});
