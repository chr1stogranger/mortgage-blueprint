import { describe, it, expect } from "vitest";
import { normalizeArivePrefill, withAriveLoan, withCurrentMortgage, dashZip, summarizePrefill, toBorrowerSlot, safeName } from "./arivePrefill.js";

describe("safeName", () => {
  it("strips account-number fragments", () => {
    expect(safeName("Chase ****1234")).toBe("Chase");
    expect(safeName("Navient 449102837465")).toBe("Navient");
    expect(safeName("Bank of America")).toBe("Bank of America");
  });
});

describe("toBorrowerSlot", () => {
  const names = { 1: "Dana Reyes", 2: "Sam Reyes" };
  it("passes numbers through", () => {
    expect(toBorrowerSlot(1, names)).toBe(1);
    expect(toBorrowerSlot(2, names)).toBe(2);
    expect(toBorrowerSlot(5, names)).toBe(2);
  });
  it("understands labels", () => {
    expect(toBorrowerSlot("Co-Borrower", names)).toBe(2);
    expect(toBorrowerSlot("Borrower 2", names)).toBe(2);
    expect(toBorrowerSlot("Borrower 1", names)).toBe(1);
  });
  it("resolves the legacy name-as-borrower payload", () => {
    expect(toBorrowerSlot("Sam Reyes", names)).toBe(2);
    expect(toBorrowerSlot("Dana Reyes", names)).toBe(1);
  });
  it("defaults to slot 1", () => {
    expect(toBorrowerSlot("", names)).toBe(1);
    expect(toBorrowerSlot(undefined, {})).toBe(1);
  });
});

describe("normalizeArivePrefill", () => {
  it("is a no-op for a payload with no financials (old Ops)", () => {
    const pf = { salesPrice: 800000, downPct: 20, loanType: "Conventional" };
    expect(normalizeArivePrefill(pf)).toEqual(pf);
  });

  it("handles null/undefined", () => {
    expect(normalizeArivePrefill(undefined)).toEqual({});
    expect(normalizeArivePrefill(null)).toEqual({});
  });

  it("coerces the legacy string borrower on income rows to a number", () => {
    const out = normalizeArivePrefill({
      incomes: [{ id: 1, borrower: "Dana Reyes", source: "Arive", payType: "Salary", amount: 120000, frequency: "Annual" }],
    });
    expect(out.incomes[0].borrower).toBe(1);
    expect(typeof out.incomes[0].borrower).toBe("number");
  });

  it("keeps numBorrowers in step with the income rows", () => {
    const out = normalizeArivePrefill({
      incomes: [
        { borrower: 1, amount: 9000, frequency: "Monthly" },
        { borrower: 2, amount: 5000, frequency: "Monthly" },
      ],
      borrowerNames: { 1: "Dana Reyes", 2: "Sam Reyes" },
    });
    expect(out.numBorrowers).toBe(2);
    expect(out.borrowerNames).toEqual({ 1: "Dana Reyes", 2: "Sam Reyes" });
  });

  it("drops a stale 2-borrower roster when only borrower 1 has income", () => {
    const out = normalizeArivePrefill({
      incomes: [{ borrower: 1, amount: 9000, frequency: "Monthly" }],
      numBorrowers: 1,
      borrowerNames: { 1: "Dana Reyes" },
    });
    expect(out.numBorrowers).toBeUndefined();
    expect(out.borrowerNames).toBeUndefined();
  });

  it("mirrors refiHomeValue into salesPrice — the refi UI's Home Value field", () => {
    const out = normalizeArivePrefill({ isRefi: true, refiHomeValue: 6000000, refiCurrentBalance: 1550021 });
    expect(out.salesPrice).toBe(6000000);
    expect(out.refiHomeValue).toBe(6000000);
  });

  it("never overwrites a salesPrice the payload already carries", () => {
    const out = normalizeArivePrefill({ isRefi: true, refiHomeValue: 6000000, salesPrice: 5000000 });
    expect(out.salesPrice).toBe(5000000);
  });

  it("leaves salesPrice alone on a purchase payload", () => {
    const out = normalizeArivePrefill({ salesPrice: 800000, refiHomeValue: 6000000 });
    expect(out.salesPrice).toBe(800000);
  });

  it("mirrors propertyAddress into addressInput — the box renders addressInput first", () => {
    const out = normalizeArivePrefill({ propertyAddress: "700 Paru Street, Alameda, CA, 94501", propertyTBD: false });
    expect(out.addressInput).toBe("700 Paru Street, Alameda, CA, 94501");
  });

  it("leaves a TBD payload with no address alone", () => {
    const out = normalizeArivePrefill({ propertyZip: "94501", addressMode: "zip" });
    expect(out.addressInput).toBeUndefined();
    expect(out.propertyAddress).toBeUndefined();
  });

  it("blanks asset last4 and scrubs digits from names", () => {
    const out = normalizeArivePrefill({
      assets: [{ bank: "Chase ****1234", last4: "1234", type: "Checking", value: 42000, owner: "Borrower" }],
      debts: [{ name: "Navient 449102837465", type: "Student Loan", monthly: 320, balance: 28400, borrower: "Borrower 2" }],
    });
    expect(out.assets[0]).toEqual({
      id: out.assets[0].id, bank: "Chase", last4: "", owner: "Borrower",
      type: "Checking", value: 42000, forClosing: 0,
    });
    expect(out.debts[0].name).toBe("Navient");
    const json = JSON.stringify(out);
    expect(json).not.toContain("1234");
    expect(json).not.toContain("449102837465");
  });

  it("clamps unknown enum values to safe defaults", () => {
    const out = normalizeArivePrefill({
      incomes: [{ borrower: 1, payType: "NONSENSE", frequency: "NONSENSE", amount: 100 }],
      assets: [{ bank: "X", type: "NONSENSE", value: 1 }],
      debts: [{ name: "Y", type: "NONSENSE", borrower: "NONSENSE", payoff: "NONSENSE", monthly: 1 }],
    });
    expect(out.incomes[0].payType).toBe("Salary");
    expect(out.incomes[0].frequency).toBe("Monthly");
    expect(out.assets[0].type).toBe("Other");
    expect(out.debts[0].type).toBe("Revolving");
    expect(out.debts[0].borrower).toBe("Joint");
    expect(out.debts[0].payoff).toBe("No");
  });

  it("ignores non-object rows without throwing", () => {
    const out = normalizeArivePrefill({ incomes: [null, "junk", { borrower: 1, amount: 5 }], assets: [null], debts: [undefined] });
    expect(out.incomes).toHaveLength(1);
    expect(out.assets).toEqual([]);
    expect(out.debts).toEqual([]);
  });

  it("keeps clean setup-question answers from Ops", () => {
    const out = normalizeArivePrefill({
      firstTimeBuyer: false, ownsProperties: true, married: "MFJ",
      includeEscrow: true, escrowInsWaived: false, showInvestor: true,
    });
    expect(out).toMatchObject({
      firstTimeBuyer: false, ownsProperties: true, married: "MFJ",
      includeEscrow: true, escrowInsWaived: false, showInvestor: true,
    });
  });

  it("drops answers that aren't clean, so the question stays open", () => {
    const out = normalizeArivePrefill({ firstTimeBuyer: "maybe", ownsProperties: "false", married: "Married", includeEscrow: 1 });
    expect("firstTimeBuyer" in out).toBe(false);
    expect(out.ownsProperties).toBe(false);
    expect("married" in out).toBe(false);
    expect("includeEscrow" in out).toBe(false);
  });

  it("never answers first-time buyer on a refi file", () => {
    expect("firstTimeBuyer" in normalizeArivePrefill({ isRefi: true, firstTimeBuyer: true })).toBe(false);
  });
});

describe("summarizePrefill", () => {
  it("totals income by frequency, assets, and non-paid-off debts", () => {
    const s = summarizePrefill(normalizeArivePrefill({
      incomes: [
        { borrower: 1, amount: 120000, frequency: "Annual" },
        { borrower: 2, amount: 5000, frequency: "Monthly" },
      ],
      assets: [{ bank: "Chase", type: "Checking", value: 42000 }, { bank: "Fidelity", type: "Retirement", value: 88000 }],
      debts: [
        { name: "Toyota", type: "Auto Loan", monthly: 480, payoff: "No" },
        { name: "Amex", type: "Revolving", monthly: 150, payoff: "Yes - at Escrow" },
      ],
      borrowerNames: { 1: "Dana", 2: "Sam" },
    }));
    expect(s).toEqual({
      monthlyIncome: 15000, incomeCount: 2,
      assetsTotal: 130000, assetsCount: 2,
      monthlyDebts: 480, debtsCount: 2,
      borrowers: 2,
    });
  });

  it("is all zeros for an empty prefill", () => {
    expect(summarizePrefill({})).toEqual({
      monthlyIncome: 0, incomeCount: 0, assetsTotal: 0,
      assetsCount: 0, monthlyDebts: 0, debtsCount: 0, borrowers: 1,
    });
  });
});

describe("withAriveLoan: the scenario is the loan Arive has", () => {
  const today = new Date(2026, 11, 1);
  const buy = { isRefi: false, salesPrice: 1300000, downPct: 38.46, rate: 6.125, loanType: "Conventional" };
  const go = (pf, loan) => withAriveLoan(pf, loan, { today });
  it("keeps the note rate and the loan to the dollar", () => {
    const out = go(buy, { base_loan_amount: 800000 });
    expect(out.rateCustom).toBe(true);
    expect(out.salesPrice * (1 - out.downPct / 100)).toBeCloseTo(800000, 4);
    expect(go({ ...buy, salesPrice: 225000 }, { base_loan_amount: 180000 }).downPct).toBeCloseTo(20, 9);
    expect(go(buy, { base_loan_amount: 1300000 }).downPct).toBe(0); // 100% financing
    expect(go({ ...buy, rate: undefined }, {}).rateCustom).toBeUndefined();
    expect(go(buy, null).downPct).toBe(38.46);
  });
  it("takes the funded date, else the closing date, but not a lead's old target", () => {
    expect(go(buy, { funded_date: "2026-10-09", closing_date: "2026-10-08", status: "LOAN_FUNDED" })).toMatchObject({ closingYear: 2026, closingMonth: 10, closingDay: 9 });
    expect(go(buy, { closing_date: "2027-01-15", status: "PREAPPROVED" })).toMatchObject({ closingYear: 2027, closingMonth: 1, closingDay: 15 });
    expect("closingDay" in go(buy, { funded_date: "2026-10-09", status: "PREAPPROVED" })).toBe(false);
    expect("closingDay" in go(buy, {})).toBe(false);
  });
  it("a refinance's amount is the new loan, never the old one's balance", () => {
    const refi = { isRefi: true, salesPrice: 900000, refiCurrentBalance: 410000, rate: 6 };
    const out = go(refi, { base_loan_amount: 410000 });
    expect(out.refiNewLoanAmtOverride).toBe(410000);
    expect("refiCurrentBalance" in out).toBe(false);
    expect(go(refi, { base_loan_amount: 410000, current_balance: 398000 }).refiCurrentBalance).toBe(398000);
    // FHA, VA and USDA: the whole loan, financed fee included; never a total far over the base.
    expect(go({ ...refi, loanType: "FHA" }, { base_loan_amount: 400000, total_loan_amount: 407000 }).refiNewLoanAmtOverride).toBe(407000);
    expect(go({ ...refi, loanType: "FHA" }, { base_loan_amount: 400000, total_loan_amount: 450000 }).refiNewLoanAmtOverride).toBe(400000);
  });
  it("a refinance's insurance follows the home's value, the rule purchases use, unless the file gives a premium", () => {
    const refi = { isRefi: true, rate: 6, refiHomeValue: 3500000 };
    expect(go(refi, { base_loan_amount: 900000 })).toMatchObject({ annualIns: 8748, refiAnnualIns: 8748 });
    expect(go({ ...refi, propType: "Condo" }, {}).annualIns).toBe(900); // a walls-in policy, whatever the value
    expect(go({ ...refi, annualIns: 4100 }, {})).toMatchObject({ annualIns: 4100, refiAnnualIns: 4100 });
    expect("annualIns" in go({ isRefi: true, rate: 6 }, {})).toBe(false); expect("annualIns" in go(buy, { base_loan_amount: 800000 })).toBe(false);
  });
  it("a refinance carries who lives there; cash-out stays cash-out", () => {
    const refi = (loanPurpose, refiPurpose, occupancy) => { const o = go({ isRefi: true, rate: 6, loanPurpose, refiPurpose }, { occupancy }); return [o.loanPurpose, o.refiPurpose]; };
    expect(refi("Refi Cash-Out", "Cash-Out", "InvestmentProperty")).toEqual(["Refi Investment", "Cash-Out"]);
    expect(refi("Refi Cash-Out", undefined, "Second Home")).toEqual(["Refi 2nd Home", "Cash-Out"]);
    expect(refi("Refi Rate/Term", "Rate/Term", "SecondHome")).toEqual(["Refi 2nd Home", "Rate/Term"]);
    expect(refi("Refi Cash-Out", "Cash-Out", "PrimaryResidence")).toEqual(["Refi Cash-Out", "Cash-Out"]);
    expect(refi("Refi Rate/Term", "Rate/Term", undefined)).toEqual(["Refi Rate/Term", "Rate/Term"]);
    expect(go({ ...buy, loanPurpose: "Purchase 2nd Home" }, { occupancy: "Second Home" }).loanPurpose).toBe("Purchase 2nd Home");
  });
  it("a Non-QM file is Non-QM", () => {
    expect(go(buy, { mortgage_type: "NonQM" }).loanType).toBe("Non-QM");
    expect(go(buy, { mortgage_type: "Conventional" }).loanType).toBe("Conventional");
  });
  it("puts the dash back in a ZIP+4", () => {
    expect(normalizeArivePrefill({ propertyAddress: "9 Sample St, Anytown, CA, 900001234" })).toMatchObject({ propertyAddress: "9 Sample St, Anytown, CA, 90000-1234", addressInput: "9 Sample St, Anytown, CA, 90000-1234" });
    expect(dashZip("9 Sample St, Anytown, CA, 90000")).toBe("9 Sample St, Anytown, CA, 90000");
  });
});

describe("withCurrentMortgage: a new refinance lists the loan it replaces", () => {
  const refi = { isRefi: true, refiCurrentBalance: 300000, refiCurrentPayment: 2100, refiCurrentRate: 7, debts: [{ id: 1, type: "Installment" }] };
  it("adds one row, marked paid at escrow, once", () => {
    const out = withCurrentMortgage(refi, 9);
    expect(out.debts).toHaveLength(2);
    expect(out.debts[1]).toMatchObject({ id: 9, name: "Current Mortgage", type: "Mortgage", balance: 300000, monthly: 2100, rate: 7, payoff: "Yes - at Escrow", subjectLien: "first" });
    expect(withCurrentMortgage(out)).toBe(out);
  });
  it("adds nothing on a purchase or with no balance known", () => {
    [{ ...refi, isRefi: false }, { isRefi: true, debts: [] }, { isRefi: true }].forEach((s) => expect(withCurrentMortgage(s)).toBe(s));
  });
});

import { householdCoEmail } from "./arivePrefill.js";
describe("householdCoEmail", () => {
  const file = { borrower: { email: "lee@home.example" }, coborrower: { email: "Sam@home.example" } };
  it("a new client under the primary gets the file's co-borrower", () => {
    expect(householdCoEmail("lee@home.example", "", file)).toBe("Sam@home.example");
  });
  it("a client found under the co-borrower gets the file's primary, never its own email", () => {
    expect(householdCoEmail("sam@home.example", "", file)).toBe("lee@home.example");
  });
  it("a co-borrower already on the client wins, unless it is the client's own email", () => {
    expect(householdCoEmail("sam@home.example", "kin@home.example", file)).toBe("kin@home.example");
    expect(householdCoEmail("sam@home.example", "SAM@home.example", file)).toBe("lee@home.example");
  });
  it("is blank when the file has nobody else", () => {
    expect(householdCoEmail("lee@home.example", "", { borrower: { email: "lee@home.example" } })).toBe("");
    expect(householdCoEmail("", "", {})).toBe("");
  });
});

import { householdTeam } from "./arivePrefill.js";
describe("householdTeam", () => {
  const file = {
    borrower: { name: "Lee Home", email: "lee@home.example", phone: "5550100" },
    coborrower: { name: "Sam Home", email: "sam@home.example" },
    deal_team: [{ role: "escrow", name: "Escrow Co" }, { role: "coborrower", name: "Sam Home", email: "sam@home.example", source: "arive" }],
  };
  const co = (t) => t.find((e) => e.role === "coborrower");
  it("a client under the primary keeps the file's co-borrower", () => {
    expect(co(householdTeam("lee@home.example", [], file)).name).toBe("Sam Home");
  });
  it("a client found under the co-borrower gets the primary in that seat", () => {
    const seat = co(householdTeam("sam@home.example", [], file));
    expect([seat.name, seat.email, seat.phone]).toEqual(["Lee Home", "lee@home.example", "5550100"]);
  });
  it("replaces a seat holding the client's own email or none, keeps anyone else", () => {
    expect(co(householdTeam("sam@home.example", [{ role: "coborrower", name: "Sam Home", email: "SAM@home.example" }], file)).name).toBe("Lee Home");
    expect(co(householdTeam("sam@home.example", [{ role: "coborrower", name: "Sam Home" }], file)).name).toBe("Lee Home");
    expect(co(householdTeam("sam@home.example", [{ role: "coborrower", name: "Kin", email: "kin@home.example" }], file)).name).toBe("Kin");
  });
  it("other roles: existing entries win", () => {
    const t = householdTeam("lee@home.example", [{ role: "escrow", name: "Mine" }], file);
    expect(t.find((e) => e.role === "escrow").name).toBe("Mine");
  });
});
