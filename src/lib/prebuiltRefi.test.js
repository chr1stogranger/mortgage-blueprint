import { describe, it, expect } from "vitest";
import { prebuiltRefiState, prebuildSkip, originalLoan, prebuiltWarnings, prebuiltSummary, illustrationLine, armOf, armLine, normalizePrebuilt, closedHomeFigures, editSignature, firstPaymentOf, closedSource } from "./prebuiltRefi.js";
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

describe("what the prebuilt refinance says about itself", () => {
  const pre = { on: true, from: 6.625, rate: 6.125, drop: 0.5 };
  it("one line while nobody has priced it, none after", () => {
    expect(illustrationLine(pre, 6.625)).toBe("Prebuilt illustration: 0.5% below this client's current rate of 6.625%. Not today's rate. Re-price before sending.");
    expect(illustrationLine({ ...pre, on: false }, 6.625)).toBe(""); expect(illustrationLine(null, 6.625)).toBe("");
  });
  it("reads an ARM off the product, and only an ARM", () => {
    expect([armOf("7/6 SOFR ARM"), armOf("30 Year Fixed"), armOf(""), armOf("Adjustable Rate")]).toEqual([{ years: 7, every: 6 }, null, null, { years: 0, every: 0 }]);
    expect(armLine({ arm: 1, armYears: 7, armEvery: 6 }, "2026-04-24")).toBe("The current loan is a 7/6 ARM with a fixed period ending April 24, 2033. This compares against today's fixed-period rate only.");
    expect(armLine({ arm: 1 }, "2026-04-24")).not.toMatch(/ending/); expect(armLine(null, "")).toBe("");
  });
  it("the mark holds numbers and true or false, whatever is put in it", () => {
    expect(normalizePrebuilt({ on: true, rate: "6.125", name: "Someone", arm: 1, was: 2, x: {} })).toEqual({ on: true, rate: 6.125, arm: 1, was: 2 });
    expect([normalizePrebuilt(null), normalizePrebuilt("x"), normalizePrebuilt([1])]).toEqual([null, null, null]);
  });
  it("an As closed scenario still on California's defaults in another state gives them up", () => {
    const s = { isRefi: false, propertyState: "Texas", salesPrice: 500000, taxBaseRateOverride: 1.8, fixedAssessments: 1500, fixedAssessmentsAuto: true, taxExemptionOverride: 7000, taxExemptionLocked: true, annualIns: 2400, hoa: 90, includeEscrow: true, escrowInsWaived: true };
    expect(closedHomeFigures(s, { yearlyTax: 493000 * 0.018 + 1500 })).toMatchObject({ annualTax: 9000, annualIns: 2400, hoa: 90, taxIn: true, insIn: false, caDefaults: true });
    expect(closedHomeFigures({ ...s, fixedAssessments: 0, fixedAssessmentsAuto: false }, { yearlyTax: 8874 })).toMatchObject({ annualTax: 8874 });
    expect(closedHomeFigures({ ...s, propertyState: "California" }, { yearlyTax: 10374 }).caDefaults).toBeUndefined();
    expect(closedHomeFigures({}, {})).toEqual({});
  });
  it("the old flat $1,500 on a refinance is no figure; a person's or a statement's is kept", () => {
    const s = { isRefi: true, annualInsAuto: true, annualIns: 1500, refiAnnualIns: 1500, salesPrice: 3500000 }, h = closedHomeFigures(s);
    expect(h.annualIns).toBeUndefined(); expect(h.insDefault).toBe(true);
    expect(prebuiltRefiState(file({ salesPrice: 3500000 }), { today, closed: h }).refiAnnualIns).toBe(8748);
    for (const o of [{ annualInsAuto: false }, { annualIns: 2150, refiAnnualIns: 2150 }, { feesFrom: { at: "x" } }, { isRefi: false }]) expect(closedHomeFigures({ ...s, ...o }).annualIns).toBe(o.annualIns || 1500);
  });
  it("the statement's note and closing day beat the file's, while the statement is in use", () => {
    const s = { isRefi: true, refiNewLoanAmtOverride: 607000, rate: 6.625, closingYear: 2026, closingMonth: 5, closingDay: 1, settled: { isRefi: true, loan: 607000, due: 0, date: "2026-05-01", rate: 6.625 } };
    const st = prebuiltRefiState(file(), { today, closed: closedHomeFigures(s) }); expect(st).toMatchObject({ refiOriginalAmount: 607000, refiClosedDate: "2026-05-01" });
    expect(closedHomeFigures({ ...s, refiNewLoanAmtOverride: 590000 }).original).toBeUndefined(); expect(closedHomeFigures({ ...s, settled: null }).original).toBeUndefined();
  });
  const statement = (o = {}, s = {}) => ({ isRefi: true, refiNewLoanAmtOverride: 607000, rate: 6.625, closingYear: 2026, closingMonth: 5, closingDay: 4, ...s, settled: { isRefi: true, loan: 607000, due: 0, date: "2026-05-04", rate: 6.625, ...o } });
  const refiOf = (s, f = file()) => prebuiltRefiState(f, { today, illustration: true, closed: s && closedHomeFigures(s) });
  it("counts the first payment the statement's way, and says which", () => {
    expect(firstPaymentOf(refiOf(statement({ interest: -300 })))).toEqual({ firstPayment: "2026-06-01", firstPaymentFrom: "interest credit" });
    expect(firstPaymentOf(refiOf(statement({ interest: 0 })))).toEqual({ firstPayment: "2026-06-01", firstPaymentFrom: "interest credit" });
    for (const s of [statement({ interest: 2900 }), statement(), { ...statement({ interest: -300 }), refiNewLoanAmtOverride: 590000 }]) expect(firstPaymentOf(refiOf(s)).firstPaymentFrom).toBe("standard");
    expect(firstPaymentOf(refiOf(null))).toEqual({ firstPayment: "2026-06-01", firstPaymentFrom: "standard" }); // the file closed in April
    expect(firstPaymentOf({})).toEqual({ firstPayment: null, firstPaymentFrom: null });
    const s = refiOf(statement({ interest: -300 })); expect(firstPaymentOf({ ...s, refiClosedDate: "2026-06-04" }).firstPayment).toBe("2026-08-01");
  });
  it("says where the closing date came from", () => {
    const st = refiOf(statement()), fi = refiOf(null);
    expect(closedSource(st.refiPrebuilt, st.refiClosedDate)).toBe("from the closing statement"); expect(closedSource(fi.refiPrebuilt, fi.refiClosedDate)).toBe("from the Arive file");
    expect(closedSource(st.refiPrebuilt, "2026-05-09")).toBe("changed by hand"); expect(closedSource(null, "2026-05-09")).toBe("from the property profile");
    expect(closedSource({ on: true, rate: 6.125 }, "2026-05-09")).toBe("from the Arive file");
  });
  it("carries who lives there from As closed, else from the file", () => {
    const of = (pf, loan, closed) => prebuiltRefiState(file(pf, loan), { today, closed }).loanPurpose;
    expect(of({}, {})).toBe("Refi Rate/Term");
    expect([of({ loanPurpose: "Purchase 2nd Home" }), of({ loanPurpose: "Purchase Investment" })]).toEqual(["Refi 2nd Home", "Refi Investment"]);
    const refi = { isRefi: true, loanPurpose: "Refi Rate/Term", refiHomeValue: 800000 }; // the purpose alone does not say
    expect([of(refi, { occupancy: "second home" }), of(refi, { occupancy: "investment property" }), of(refi, { occupancy: null })]).toEqual(["Refi 2nd Home", "Refi Investment", "Refi Rate/Term"]);
    expect(of({}, {}, closedHomeFigures({ loanPurpose: "Purchase Investment" }))).toBe("Refi Investment");
    expect(of(refi, { occupancy: "second home" }, closedHomeFigures({ isRefi: true, loanPurpose: "Refi Rate/Term" }))).toBe("Refi 2nd Home");
  });
  it("keeps the county As closed has when the ZIP is not known, in the same state only", () => {
    const of = (closed, opts = {}) => prebuiltRefiState(file(), { today, closed: closedHomeFigures(closed), ...opts }).propertyCounty;
    expect(of({ propertyCounty: "Alameda", propertyState: "California" })).toBe("Alameda");
    expect(of({ propertyCounty: "Travis", propertyState: "Texas" })).toBeFalsy(); expect(of({})).toBeFalsy();
  });
  it("an edit changes the signature, the app's own additions do not", () => {
    const a = { rate: 6.125, customFees: [{ a: 1, b: 2 }] };
    expect(editSignature({ ...a, somethingNew: 1, customFees: [{ b: 2, a: 1 }] })).toBe(editSignature(a)); expect(editSignature({ ...a, rate: 6 })).not.toBe(editSignature(a));
  });
});
