import { describe, it, expect } from "vitest";
import { prebuiltRefiState, prebuildSkip, originalLoan, prebuiltWarnings, prebuiltSummary } from "./prebuiltRefi.js";
import { closedFile as file } from "./prebuiltRefi.fixtures.js";

const today = new Date(2026, 11, 24);
const st = (p, o) => prebuiltRefiState(p, { today, ...o });

describe("a closed file as the loan being refinanced", () => {
  it("a conventional purchase", () => {
    expect(st(file())).toMatchObject({
      isRefi: true, refiPurpose: "Rate/Term", loanPurpose: "Refi Rate/Term", refiHasStatement: false, refiClosedDate: "2026-04-24",
      refiOriginalAmount: 600000, refiOriginalTerm: 30, refiCurrentRate: 6.625, rate: 6.125, rateCustom: true, term: 30, loanType: "Conventional",
      salesPrice: 800000, refiHomeValue: 800000, refiCurrentMI: 0, refiEscrowMode: "split", refiCurEscrowTax: true, refiNewEscrowIns: true,
      closingYear: 2027, closingMonth: 1, closingDay: 23, insEffectiveDate: "2027-04-01", refiAnnualIns: 2004,
    });
  });
  it("takes the file's own loan amount, never one rebuilt from a rounded percent", () => {
    const p = file({ salesPrice: 1003333, downPct: 23.46 }, { base_loan_amount: 767950, total_loan_amount: 767950 });
    expect(st(p).refiOriginalAmount).toBe(767950);
    expect(Math.round(1003333 * (1 - 0.2346))).not.toBe(767950);
  });
  it("a cash-out refinance comes back as rate and term with no cash out", () => {
    const s = st(file({ isRefi: true, loanPurpose: "Refi Cash-Out", refiPurpose: "Cash-Out", refiHomeValue: 900000, refiCurrentBalance: 540000, salesPrice: undefined, downPct: undefined, includeEscrow: false, refiNewEscrowTax: false, refiNewEscrowIns: false,
      debts: [{ name: "Old loan", type: "Mortgage", balance: 480000, monthly: 3300, payoff: "Yes - at Escrow" }, { name: "Car", type: "Auto Loan", balance: 9000, monthly: 300, payoff: "No" }] },
    { base_loan_amount: 540000, total_loan_amount: 540000, property_value: 900000 }));
    expect(s).toMatchObject({ refiPurpose: "Rate/Term", loanPurpose: "Refi Rate/Term", refiCashOut: 0, refiOriginalAmount: 540000, salesPrice: 900000, refiCurEscrowTax: false, refiNewEscrowTax: false });
    expect(s).not.toHaveProperty("refiCurrentBalance");
    expect(s.debts.map((d) => d.name)).toEqual(["Car"]);
  });
  it("FHA pays off the note with its financed fee, and prices MIP on the base", () => {
    const p = file({ loanType: "FHA", salesPrice: 500000, downPct: 3.5, includeEscrow: false }, { mortgage_type: "FHA", base_loan_amount: 482500, total_loan_amount: 490943.75, property_value: 500000 });
    expect(st(p)).toMatchObject({ refiOriginalAmount: 490943.75, refiCurrentMI: Math.round(482500 * 0.0055 / 12), loanType: "FHA", refiCurrentLoanType: "FHA", refiNewEscrowTax: true });
  });
  it("VA has no monthly insurance; a total far over the base is not a financed fee", () => {
    const p = file({ loanType: "VA", salesPrice: 700000, downPct: 0 }, { mortgage_type: "VA", base_loan_amount: 700000, total_loan_amount: 715050 });
    expect(st(p)).toMatchObject({ refiOriginalAmount: 715050, refiCurrentMI: 0 });
    expect(originalLoan(file({}, { base_loan_amount: 600000, total_loan_amount: 680000 }), "VA").amount).toBe(600000);
    expect(originalLoan(file({}, { base_loan_amount: 600000, total_loan_amount: 610000 }), "Conventional").amount).toBe(600000);
  });
  it("a file with mortgage insurance estimates it on the old loan", () => {
    const s = st(file({ salesPrice: 600000, downPct: 5, creditScore: 720 }, { base_loan_amount: 570000, total_loan_amount: 570000 }));
    expect(s).toMatchObject({ refiCurrentMI: Math.round(570000 * 0.0059 / 12), refiCurrentMIEstimated: true });
  });
  it("a jumbo, a 15-year and a Non-QM keep their type and term", () => {
    expect(st(file({ loanType: "Jumbo", salesPrice: 2500000 }, { base_loan_amount: 1900000, total_loan_amount: 1900000 }))).toMatchObject({ loanType: "Jumbo", refiOriginalAmount: 1900000, refiCurrentMI: 0 });
    expect(st(file({ term: 15, rate: 5.99 }))).toMatchObject({ term: 15, refiOriginalTerm: 15, rate: 5.49 });
    expect(st(file({}, { mortgage_type: "NonQM" })).loanType).toBe("Non-QM");
  });
  it("home value is never zero while the file has one, and rates keep three decimals", () => {
    expect(st(file({ salesPrice: 0 }, { property_value: 810000 })).salesPrice).toBe(810000);
    expect(st(file({ rate: 6.874 }), { drop: 0.375 }).rate).toBe(6.499);
  });
  it("no funding date: a past closing date stands in, a future one never does", () => {
    expect(st(file({}, { funded_date: null, closing_date: "2026-05-01" })).refiClosedDate).toBe("2026-05-01");
    const s = st(file({}, { funded_date: null, closing_date: "2027-05-01" }));
    expect(s).not.toHaveProperty("refiClosedDate"); expect(s).not.toHaveProperty("refiHasStatement");
  });
  it("sets the ZIP's own city and its tax rate, so none is left over from the last file", () => {
    const s = st(file({ propertyZip: "94601", city: "OAKLAND" }), { lookupZip: () => ({ city: "Oakland", county: "Alameda", state: "California" }) });
    expect(s).toMatchObject({ city: "Oakland", propertyCounty: "Alameda" });
    expect(s.taxBaseRateOverride).toBeGreaterThan(1); expect(s.refiAnnualTax).toBeGreaterThan(8000);
  });
});

describe("what is skipped and what is flagged", () => {
  it("skips HELOCs, seconds and reverse mortgages, and never a second home", () => {
    const of = (mortgage_type, o = {}) => prebuildSkip(file(o, { mortgage_type }));
    expect([of("HELOC"), of("HOME_EQUITY"), of("SecondMortgage"), of("HECM")]).toEqual(["HELOC", "HELOC", "Second mortgage", "Reverse mortgage"]);
    expect([of("Conventional", { loanPurpose: "Purchase 2nd Home" }), of("VA"), of("NonQM")]).toEqual(["", "", ""]);
  });
  it("names each thing to look at", () => {
    const ok = { originalAmount: 600000, closedDate: "2026-04-24", currentRate: 6.625, estBalance: 597000, newRate: 6.125, monthlySavings: 180, breakevenMonths: 40, homeValue: 800000, ltv: 75, loanType: "Conventional" };
    const w = (s, p = file()) => prebuiltWarnings(p, { ...ok, ...s }, { today });
    expect(w({})).toEqual([]);
    expect(w({ newRate: 6.625 })).toContain("new rate is not below the current rate");
    expect(w({ estBalance: 0 })).toContain("estimated balance is zero");
    expect(w({ estBalance: 600001 })).toContain("estimated balance is over the original amount");
    expect(w({ closedDate: "2027-01-02" })).toContain("closed date is in the future");
    expect(w({ closedDate: "", homeValue: 0, ltv: 101, monthlySavings: null, breakevenMonths: null })).toEqual(["closed date missing", "home value missing", "LTV is over 100%", "no monthly savings", "no breakeven"]);
    expect(w({}, file({ loanType: undefined }))).toContain("loan type unknown");
  });
  it("the summary has no name in it, and says null where a payment is unknown", () => {
    const s = prebuiltSummary({ borrowerName: "Sample Person", borrowerEmail: "s@example.com" }, { refiGap: "payment", refiPiMiSavings: 5 });
    expect(JSON.stringify(s)).not.toMatch(/Sample|example/);
    expect([s.monthlySavings, s.breakevenMonths]).toEqual([null, null]);
  });
});
