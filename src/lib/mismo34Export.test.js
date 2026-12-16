import { describe, it, expect } from "vitest";
import { buildMismo34, splitAddress } from "./mismo34Export.js";
import { parseMismo34, parseXml } from "./mismo34Import.js";

// Fake people, fake accounts.
const NOW = new Date(2026, 11, 7);
const PEOPLE = [{ n: 1, name: "Jon Q Sample", named: true }, { n: 2, name: "Ana Sample", named: true }];
const STATE = {
  isRefi: false, loanPurpose: "Purchase Primary", loanType: "Conventional", term: 30, rate: 6.625,
  salesPrice: 900000, propType: "Condo", propertyState: "California", propertyZip: "94611", propertyCounty: "Alameda County",
  propertyAddress: "45 Sample Way #3, Oakland, California 94611, United States", city: "Alameda",
  hasSellProperty: true, sellLinkedReoId: "72",
  incomes: [
    { id: 1, borrower: 1, source: "Acme & Sons", start: "2019-03-04", end: "", payType: "Salary", amount: 120000, frequency: "Annual", selection: "Amount" },
    { id: 2, borrower: 1, source: "Old Shop <LLC>", start: "2015-01-05", end: "2019-02-20", payType: "Salary", amount: 80000, frequency: "Annual", selection: "Amount" },
    { id: 3, borrower: 2, source: "Ana Sample Design", start: "2018-06-01", end: "", payType: "Self-Employment", amount: 60000, frequency: "Annual", selection: "Amount" },
  ],
  otherIncome: 500, otherIncome2: 0, otherIncomeItems: { 1: [{ id: "a", type: "Social Security", amount: 500 }] },
  assets: [
    { id: 11, bank: "Chase", last4: "4321", owner: "Borrower", type: "Checking", value: 25000.5, forClosing: 0 },
    { id: 12, bank: "Fidelity", last4: "", owner: "Joint", type: "Retirement", value: 120000, forClosing: 0 },
    { id: 13, bank: "Empty", owner: "Borrower", type: "Saving", value: 0 },
    { id: 14, bank: "Family", owner: "", type: "Gift", value: 10000 },
  ],
  debts: [
    { id: 21, name: "Capital One", type: "Revolving", borrower: "Borrower 2", balance: 2400, monthly: 85, months: 0, payoff: "No", linkedReoId: "" },
    { id: 22, name: "Toyota Financial", type: "Auto Loan", borrower: "Joint", balance: 18000, monthly: 310, months: 40, payoff: "Yes - at Escrow", linkedReoId: "" },
    { id: 23, name: "Wells Fargo", type: "Mortgage", borrower: "Joint", balance: 300000, monthly: 1900, months: 0, payoff: "No", linkedReoId: "71" },
    { id: 24, name: "Old Card", type: "Revolving", borrower: "Borrower 1", balance: 900, monthly: 30, payoff: "Omit", linkedReoId: "" },
    { id: 25, name: "Nothing", type: "Other", borrower: "Joint", balance: 0, monthly: 0, payoff: "No" },
  ],
  reos: [
    { id: 71, address: "12 Elm St, Portland, OR 97230", propType: "Duplex", occupancy: "Invest.", propUse: "Investment", value: 650000, mortgageBalance: 0, payment: 0, includesTI: false, reoTax: 300, reoIns: 100, reoHoa: 50, rentalIncome: 3600 },
    { id: 72, address: "5 Home Rd, Gresham, OR 97030", propType: "Single Family", occupancy: "Departing", propUse: "Primary", value: 500000, mortgageBalance: 210000, payment: 1500, includesTI: true, reoTax: 0, reoIns: 0, reoHoa: 0, rentalIncome: 0 },
  ],
};
const FIGURES = { baseLoan: 720000, noteAmount: 720000, pi: 4610.24, tax: 937.5, ins: 150, mi: 0, hoa: 420, value: 900000 };
const build = (over = {}) => buildMismo34({ state: STATE, people: PEOPLE, figures: FIGURES, email: "jon@example.com", phone: "(555) 010-2030", now: NOW, ...over });

const find = (el, name, out = []) => { for (const c of el.children) { if (c.name === name) out.push(c); find(c, name, out); } return out; };
const text = (el, name) => (find(el, name)[0]?.text || "").trim();

describe("splitAddress", () => {
  it("reads street, unit, city, state and ZIP", () => {
    expect(splitAddress("12 Elm St #4, Portland, OR 97230")).toEqual({ line: "12 Elm St", unit: "4", city: "Portland", state: "OR", zip: "97230" });
    expect(splitAddress("45 Sample Way, Oakland, California 94611, United States")).toMatchObject({ line: "45 Sample Way", city: "Oakland", state: "CA", zip: "94611" });
  });
  it("never guesses: an address it cannot take apart stays whole", () => {
    expect(splitAddress("the blue house on Main")).toEqual({ line: "the blue house on Main", unit: "", city: "", state: "", zip: "" });
    expect(splitAddress("")).toMatchObject({ line: "", city: "" });
  });
});

describe("buildMismo34", () => {
  it("needs a named borrower", () => {
    const r = buildMismo34({ state: STATE, people: [{ n: 1, name: "Borrower 1 (no name yet)", named: false }], figures: FIGURES });
    expect(r.ok).toBe(false);
    expect(r.xml).toBe("");
  });

  it("is well-formed XML with every special character escaped", () => {
    const { xml } = build();
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain("Acme &amp; Sons");
    expect(xml).toContain("Old Shop &lt;LLC&gt;");
    // Every tag closes the one opened last.
    const stack = [];
    let bad = 0;
    for (const m of xml.replace(/^<\?[^>]*\?>/, "").matchAll(/<(\/?)([\w:.-]+)(?:\s[^>]*?)?(\/?)>/g)) {
      if (m[3]) continue;
      if (!m[1]) stack.push(m[2]);
      else if (stack.pop() !== m[2]) bad += 1;
    }
    expect(bad).toBe(0);
    expect(stack).toEqual([]);
  });

  it("reads back through the importer as the same assets, debts and properties", () => {
    const { xml } = build();
    const p = parseMismo34(xml, { seed: 1000 });
    expect(p.borrowers).toEqual(["Jon Q Sample", "Ana Sample"]);
    expect(p.assets.map((a) => [a.bank, a.type, a.value, a.owner])).toEqual([
      ["Chase", "Checking", 25000.5, "Borrower"],
      ["Fidelity", "Retirement", 120000, "Joint"],
      ["Family", "Gift", 10000, "Borrower"],
    ]);
    const debts = Object.fromEntries(p.debts.map((d) => [d.name, d]));
    expect(debts["Capital One"]).toMatchObject({ type: "Revolving", borrower: "Borrower 2", balance: 2400, monthly: 85, payoff: "No" });
    expect(debts["Toyota Financial"]).toMatchObject({ type: "Auto Loan", borrower: "Joint", months: 40, payoff: "Yes - at Escrow" });
    expect(debts["Old Card"]).toMatchObject({ borrower: "Borrower 1", payoff: "Omit" });
    expect(debts.Nothing).toBeUndefined();
    const [rental, departing] = p.reos;
    expect(rental).toMatchObject({ address: "12 Elm St, Portland, OR 97230", propType: "Duplex", occupancy: "Invest.", value: 650000, rentalIncome: 3600, payment: 1900, mortgageBalance: 300000, includesTI: false, reoTax: 450 });
    expect(debts["Wells Fargo"].linkedReoId).toBe(String(rental.id));
    expect(departing).toMatchObject({ address: "5 Home Rd, Gresham, OR 97030", occupancy: "Departing", payment: 1500, mortgageBalance: 210000 });
    // The lien typed on the departing home's own row went over as a mortgage.
    expect(p.debts.find((d) => d.linkedReoId === String(departing.id))).toMatchObject({ type: "Mortgage", balance: 210000, monthly: 1500 });
  });

  it("writes borrowers, employers and each row's qualifying monthly income", () => {
    const tree = parseXml(build().xml);
    const [jon, ana] = find(tree, "PARTY");
    expect(text(jon, "FirstName")).toBe("Jon Q");
    expect(text(jon, "LastName")).toBe("Sample");
    expect(text(jon, "ContactPointEmailValue")).toBe("jon@example.com");
    expect(find(ana, "ContactPointEmailValue")).toHaveLength(0);
    expect(text(jon, "FullName")).toBe("Jon Q Sample");
    // The phone is a contact point of its own, ten digits, as Arive writes it.
    expect(find(jon, "CONTACT_POINT").map((c) => c.children.map((k) => k.name).join("+"))).toEqual(["CONTACT_POINT_EMAIL", "CONTACT_POINT_TELEPHONE+CONTACT_POINT_DETAIL"]);
    expect(text(jon, "ContactPointTelephoneValue")).toBe("5550102030");
    expect(find(ana, "CONTACT_POINT")).toHaveLength(0);
    const jobs = find(jon, "EMPLOYER");
    expect(jobs.map((e) => [text(e, "FullName"), text(e, "EmploymentStatusType"), text(e, "EmploymentStartDate"), text(e, "EmploymentEndDate")])).toEqual([
      ["Acme & Sons", "Current", "2019-03-04", ""],
      ["Old Shop <LLC>", "Previous", "2015-01-05", "2019-02-20"],
    ]);
    const items = find(jon, "CURRENT_INCOME_ITEM").map((i) => [text(i, "IncomeType"), text(i, "CurrentIncomeMonthlyTotalAmount"), text(i, "EmploymentIncomeIndicator")]);
    expect(items).toEqual([["Base", "10000.00", "true"], ["SocialSecurity", "500.00", "false"]]);
    expect(text(ana, "EmploymentBorrowerSelfEmployedIndicator")).toBe("true");
    expect(text(find(ana, "CURRENT_INCOME_ITEM")[0], "CurrentIncomeMonthlyTotalAmount")).toBe("5000.00");
    // The salary is tied to its employer.
    const rels = find(tree, "RELATIONSHIP").filter((r) => /CURRENT_INCOME_ITEM_IsAssociatedWith_EMPLOYER$/.test(r.attrs.arcrole));
    expect(rels.map((r) => [r.attrs.from, r.attrs.to])).toEqual([["CURRENT_INCOME_ITEM_1", "EMPLOYER_1"], ["CURRENT_INCOME_ITEM_3", "EMPLOYER_3"]]);
  });

  it("writes the property and the loan from the figures it is handed", () => {
    const tree = parseXml(build().xml);
    const subj = find(tree, "SUBJECT_PROPERTY")[0];
    expect([text(subj, "AddressLineText"), text(subj, "AddressUnitIdentifier"), text(subj, "CityName"), text(subj, "CountyName"), text(subj, "StateCode"), text(subj, "PostalCode")])
      .toEqual(["45 Sample Way", "3", "Oakland", "Alameda", "CA", "94611"]);
    expect(text(subj, "AttachmentType")).toBe("Attached");
    expect(text(subj, "PropertyUsageType")).toBe("PrimaryResidence");
    expect(text(subj, "SalesContractAmount")).toBe("900000.00");
    const loan = find(tree, "LOAN")[0];
    expect(loan.attrs.LoanRoleType).toBe("SubjectLoan");
    expect([text(loan, "LoanPurposeType"), text(loan, "MortgageType"), text(loan, "NoteAmount"), text(loan, "NoteRatePercent"), text(loan, "LoanAmortizationPeriodCount")])
      .toEqual(["Purchase", "Conventional", "720000.00", "6.625", "360"]);
    expect(find(loan, "HOUSING_EXPENSE").map((h) => [text(h, "HousingExpenseType"), text(h, "HousingExpensePaymentAmount")])).toEqual([
      ["FirstMortgagePrincipalAndInterest", "4610.24"],
      ["HomeownersAssociationDuesAndCondominiumFees", "420.00"],
      ["HomeownersInsurance", "150.00"],
      ["RealEstateTax", "937.50"],
    ]);
  });

  it("says which lien each mortgage is, the way Arive's own files do", () => {
    const heloc = { id: 26, name: "Credit Union", type: "HELOC", borrower: "Joint", balance: 40000, monthly: 250, payoff: "No", linkedReoId: "71" };
    const tree = parseXml(build({ state: { ...STATE, debts: [...STATE.debts, heloc] } }).xml);
    const liens = Object.fromEntries(find(tree, "LIABILITY").map((l) => [text(l, "FullName"), find(l, "LienPriorityType").map((x) => x.text.trim()).join()]));
    expect(liens).toMatchObject({ "Wells Fargo": "FirstLien", "Credit Union": "SecondLien", Mortgage: "FirstLien", "Capital One": "", "Toyota Financial": "" });
    // It sits where Arive puts it: LIABILITY_DETAIL > EXTENSION > MISMO > TERMS_OF_LOAN.
    const wf = find(tree, "LIABILITY").find((l) => text(l, "FullName") === "Wells Fargo");
    const detail = wf.children.find((c) => c.name === "LIABILITY_DETAIL");
    const ext = detail.children[detail.children.length - 1];
    expect([ext.name, ext.children[0].name, ext.children[0].children[0].name]).toEqual(["EXTENSION", "MISMO", "TERMS_OF_LOAN"]);
    // Arive writes no ROLE → LOAN relationship.
    expect(find(tree, "RELATIONSHIP").some((r) => /ROLE_IsAssociatedWith_LOAN$/.test(r.attrs.arcrole))).toBe(false);
  });

  it("uses the lien position picked on the row, and reads it back", () => {
    const heloc = { id: 26, name: "Credit Union", type: "HELOC", borrower: "Joint", balance: 40000, monthly: 250, payoff: "No", linkedReoId: "71", lienPos: "3rd" };
    const xml = build({ state: { ...STATE, debts: [...STATE.debts, heloc] } }).xml;
    const cu = find(parseXml(xml), "LIABILITY").find((l) => text(l, "FullName") === "Credit Union");
    expect(find(cu, "LienPriorityType")[0].text.trim()).toBe("ThirdLien");
    const back = parseMismo34(xml).debts.find((d) => d.name === "Credit Union");
    expect(back.lienPos).toBe("3rd");
  });

  it("takes the city from the property's ZIP when the address is the street alone", () => {
    const street = { ...STATE, propertyAddress: "1375 27th Ave", propertyZip: "94122", city: "Alameda" };
    const withZip = parseXml(build({ state: street, zipCity: "San Francisco" }).xml);
    expect(text(find(withZip, "SUBJECT_PROPERTY")[0], "CityName")).toBe("San Francisco");
    const without = parseXml(build({ state: street }).xml);
    expect(find(find(without, "SUBJECT_PROPERTY")[0], "CityName")).toHaveLength(0);
  });

  it("never writes a made-up value: blanks are left out", () => {
    const r = build({
      state: { ...STATE, propertyAddress: "", propertyTBD: true, salesPrice: 0, propertyZip: "", propertyCounty: "", incomes: [], otherIncome: 0, assets: [], debts: [], reos: [] },
      figures: {}, email: "", zipCity: "Oakland",
    });
    expect(r.ok).toBe(true);
    const tree = parseXml(r.xml);
    const subj = find(tree, "SUBJECT_PROPERTY")[0];
    // The tax city (Alameda by default) is never taken for the property's city.
    expect(find(subj, "CityName")).toHaveLength(0);
    expect(find(subj, "AddressLineText")).toHaveLength(0);
    expect(find(tree, "SalesContractAmount")).toHaveLength(0);
    expect(find(tree, "NoteAmount")).toHaveLength(0);
    expect(find(tree, "HOUSING_EXPENSE")).toHaveLength(0);
    expect(find(tree, "ASSET")).toHaveLength(0);
    expect(find(tree, "LIABILITY")).toHaveLength(0);
    expect(r.xml).not.toMatch(/>0(\.00)?</);
    expect(r.notes.join(" ")).toMatch(/No purchase price yet/);
  });

  it("carries no account number, SSN or birth date", () => {
    const { xml } = build();
    expect(xml).not.toContain("4321");
    expect(xml).not.toMatch(/AccountIdentifier|TaxpayerIdentifier|BirthDate/);
  });

  it("a refinance carries the loan being paid off and says cash-out or not", () => {
    const r = build({ state: { ...STATE, isRefi: true, refiPurpose: "Cash-Out", refiCurrentBalance: 400000, refiCurrentPayment: 2600, debts: [], reos: [], hasSellProperty: false }, figures: { ...FIGURES, noteAmount: 450000, baseLoan: 450000 } });
    const tree = parseXml(r.xml);
    expect(text(tree, "LoanPurposeType")).toBe("Refinance");
    expect(text(tree, "RefinanceCashOutDeterminationType")).toBe("CashOut");
    expect(find(tree, "SALES_CONTRACT")).toHaveLength(0);
    const p = parseMismo34(r.xml, { seed: 1 });
    expect(p.debts).toHaveLength(1);
    expect(p.debts[0]).toMatchObject({ name: "Current mortgage", type: "Mortgage", balance: 400000, monthly: 2600, payoff: "Yes - at Escrow" });
  });

  it("says so when the loan type has no place in the file", () => {
    const tree = parseXml(build({ state: { ...STATE, loanType: "DSCR" } }).xml);
    expect(text(tree, "MortgageType")).toBe("Other");
    expect(text(tree, "MortgageTypeOtherDescription")).toBe("DSCR");
    expect(build({ state: { ...STATE, loanType: "DSCR" } }).notes.join(" ")).toMatch(/Set the program in Arive/);
  });
});
