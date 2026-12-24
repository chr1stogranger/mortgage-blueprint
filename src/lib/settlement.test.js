import { describe, it, expect } from "vitest";
import {
  statementFromReading, classifyLine, buildPlan, planPatch, cleanLabel, statementNoteText, statementName,
  withSharedFees, sharedFeesSig, SHARED_FEE_KEYS, feeLabel, normalizeFeeLabels, settledOff, settledTerms, normalizeSettled, stampSettled, paidByScenario, withoutSettled, settledTotals, PATCH_KEYS,
  prorationLabel, prorationText, monthlyOf, statedMonthly, monthlyFields, statementDate, payoffSplit, payoffFields, balanceOffer, escrowFields, unsplitMonthly, withSubjectDebt, subjectDebtNow,
} from "./settlement.js";
import { BUYER_SAMPLE as BUYER } from "./settlement.sample.js";

const fees = (plan) => plan.custom.filter((f) => !f.proration);
const L = (section, description, debit, credit = null) => ({ section, description, debit, credit });

const read = (r = BUYER, address = "12 Sample Ln") => statementFromReading(r, address).statement;

describe("statementFromReading", () => {
  it("adds up to the statement's own subtotals, to the cent", () => {
    const s = read();
    expect(s.debit).toBe(920563.95);
    expect(s.credit).toBe(920800);
    expect(s.sumsOk).toBe(true);
  });
  it("reads the loan, the price, the funds and the address", () => {
    const s = read();
    expect(s.loan).toBe(200000);
    expect(s.price).toBe(900000);
    expect(s.deposits).toBe(718400);
    expect(s.funds).toBe(718163.95); // deposits less the refund due to the buyer
    expect(s.addressMatch).toBe(true);
    expect(statementName(s)).toBe("Final settlement statement");
  });
  it("says so when a line was dropped", () => {
    const s = read({ ...BUYER, lines: BUYER.lines.filter((l) => l.description !== "Wire Fee") });
    expect(s.sumsOk).toBe(false);
  });
  it("flags another house number, and turns away what is not a buyer's statement", () => {
    expect(read(BUYER, "14 Oak Street").addressMatch).toBe(false);
    expect(read(BUYER, "").addressMatch).toBe(null);
    expect(statementFromReading({ ...BUYER, kind: "seller_only" }).reason).toBe("seller_only");
    expect(statementFromReading({ ...BUYER, kind: "not_a_statement" }).reason).toBe("not_statement");
    expect(statementFromReading({ ...BUYER, lines: BUYER.lines.slice(0, 6) }).reason).toBe("unclear");
  });
});

describe("classifyLine", () => {
  const role = (section, description, debit, credit) => classifyLine(L(section, description, debit, credit));
  it("knows what is not a fee", () => {
    expect(role("Financial", "Sale Price", 900000).role).toBe("price");
    expect(role("Financial", "Deposit", null, 100).role).toBe("deposit");
    expect(role("Financial", "Loan Amount", null, 200000).role).toBe("loan");
    // A title company's own wording, under its "New Loans" heading.
    expect(role("New Loans", "1st from New lender (Loan ID# 0000000000)", null, 200000).role).toBe("loan");
    expect(role("Financial", "1st from New lender", null, 200000).role).toBe("loan");
    expect(role("New Loans", "Anything at all", null, 200000).role).toBe("loan");
    expect(role("Loan Charges", "Prepaid Interest 12/15/26 to 01/01/27", 612).role).toBe("interest");
    expect(role("Impounds", "Aggregate Adjustment", null, 2400).role).toBe("impound");
    expect(role("Impounds", "County Property Taxes 4 mo(s)", 4600).role).toBe("impound");
    expect(role("Miscellaneous", "Homeowner's Insurance Premium", 3000).role).toBe("premium");
    expect(role("Prorations/Adjustments", "County Taxes 12/15/26 to 01/01/27", 240).role).toBe("proration");
    expect(role("Government Recording and Transfer Charges", "County Documentary Transfer Tax", 968).role).toBe("transferTax");
    expect(role("Loan Charges", "1.25% of Loan Amount (Points)", 2500).role).toBe("points");
    expect(role("Financial", "Seller Credit", null, 5000)).toEqual({ role: "credit", key: "sellerCredit" });
    expect(role("Financial", "Lender Credit", null, 900)).toEqual({ role: "credit", key: "lenderCredit" });
  });
  it("puts a fee on its own row, or in a section", () => {
    expect(role("Title Charges", "Title - Owner's Title Insurance", 2489).key).toBe("ownersTitleIns");
    expect(role("Title Charges", "Title - ALTA Loan Policy - Extended", 585).key).toBe("titleInsurance");
    expect(role("Title Charges", "Title - New Loan Services Fee", 430).key).toBe("loanTieInFee");
    expect(role("Title Charges", "Title - Notary/Signing Fee", 150).key).toBe("notaryFee");
    expect(role("Title Charges", "Title - Recording Service", 33)).toEqual({ role: "fee", sec: "C" });
    expect(role("Title Charges", "Wire Fee", 30)).toEqual({ role: "fee", sec: "C" });
    expect(role("Loan Charges", "Wire Fee", 295).key).toBe("lenderWireFee");
    expect(role("Loan Charges", "Appraisal Re-Inspection", 200)).toEqual({ role: "fee", sec: "B" });
    expect(role("Loan Charges", "Commitment Fee", 400)).toEqual({ role: "fee", sec: "A" });
    expect(role("Miscellaneous", "Natural Hazard Disclosure", 95)).toEqual({ role: "fee", sec: "H" });
    expect(role("Government Recording", "Record Deed", 17).key).toBe("recordingFee");
  });
  it("a refinance has no purchase-only rows", () => {
    expect(classifyLine(L("Title Charges", "Title - Notary/Signing Fee", 150), { isRefi: true })).toEqual({ role: "fee", sec: "C" });
  });
});

describe("buildPlan", () => {
  const s = read();
  const plan = buildPlan(s);
  it("fills the rows and names them as the statement does", () => {
    expect(plan.fees).toEqual({
      processingFee: 650, underwritingFee: 1250, adminFee: 795, lenderWireFee: 295,
      creditReportFee: 219, floodCertFee: 8, taxServiceFee: 85, mersFee: 24.95,
      ownersTitleIns: 2489, titleInsurance: 585, escrowFee: 1760, loanTieInFee: 430, notaryFee: 150,
      recordingFee: 88,
    });
    expect(plan.labels).toEqual({
      lenderWireFee: "Wire Fee", creditReportFee: "Credit Report",
      floodCertFee: "Flood Certification", taxServiceFee: "Tax Service", mersFee: "Electronic Registration (MERS) Fee",
      titleInsurance: "ALTA Loan Policy - Extended", loanTieInFee: "New Loan Services Fee", notaryFee: "Notary/Signing Fee",
    });
    expect(fees(plan)).toEqual([{ section: "C", label: "Recording Service", amount: 33 }]);
  });
  it("takes points as the percent when it reproduces the dollars", () => {
    expect(plan.points).toEqual({ amt: 2500, pct: 1.25 });
    const off = buildPlan(read({ ...BUYER, lines: BUYER.lines.map((l) => (/Points/.test(l.description) ? { ...l, debit: 2200 } : l)), subtotal_debit: null }));
    expect(off.points).toEqual({ amt: 2200, pct: null });
  });
  it("hides the rows the statement does not list, and totals the fees", () => {
    expect(plan.hidden.sort()).toEqual(["appraisalFee", "courierFee", "envProtectionLien", "homeWarranty", "originatorComp"].sort());
    expect(plan.feeTotal).toBe(11361.95);
    expect(plan.info.map((i) => i.role)).toEqual(["price", "deposit", "deposit", "deposit", "deposit", "loan", "interest", "impound", "impound", "impound", "premium"]);
  });
  it("leaves out an unticked line and moves a line to another row", () => {
    const wire = s.lines.find((l) => l.description === "Wire Fee").id;
    const rec = s.lines.find((l) => l.description === "Title - Recording Service").id;
    const p = buildPlan(s, { picks: { [wire]: { use: false }, [rec]: { key: "recordingFee" } } });
    expect(p.fees.lenderWireFee).toBeUndefined();
    expect(p.hidden).toContain("lenderWireFee");
    expect(p.fees.recordingFee).toBe(121);
    expect(fees(p)).toEqual([]);
  });
});

describe("planPatch", () => {
  const s = read();
  const patch = planPatch(buildPlan(s), s, { customFees: [{ id: 1, section: "CR", label: "Builder credit", amount: 500 }, { id: 2, section: "C", label: "Old fee", amount: 75 }] }, { now: new Date("2026-12-15T20:00:00Z"), idBase: 100 });
  it("writes every fee row, zero for the ones that are gone", () => {
    expect(patch.escrowFee).toBe(1760);
    expect(patch.appraisalFee).toBe(0);
    expect(patch.originatorComp).toBe(0);
    expect(patch.originatorPct).toBe(null);
    expect(patch.discountPts).toBe(1.25);
    expect(patch.discountAmt).toBe(null);
  });
  it("turns the paid-outside switch off only when the statement collects the appraisal", () => {
    expect("appraisalPaid" in patch).toBe(false);
    const p = { ...buildPlan(s) };
    expect(planPatch({ ...p, fees: { ...p.fees, appraisalFee: 850 } }, s, { appraisalPaid: true }).appraisalPaid).toBe(false);
  });
  const mine = [
    { id: 100, section: "H", label: "County taxes 12/15 to 1/1", amount: 240 },
    { id: 101, section: "C", label: "Recording Service", amount: 33 },
  ];
  const credit = { id: 1, section: "CR", label: "Builder credit", amount: 500 };
  it("a final statement is the whole column: a credit it does not show comes off", () => {
    expect(patch.customFees).toEqual(mine);
    expect(patch).toMatchObject({ sellerCredit: 0, lenderCredit: 0, realtorCredit: 0, sellerCreditPct: null });
  });
  it("an estimate leaves the price, the loan, the date and the credits alone", () => {
    const est = read({ ...BUYER, estimated: true });
    const p = planPatch(buildPlan(est), est, { customFees: [credit] }, { idBase: 100 });
    expect(p.customFees).toEqual([...mine, credit]);
    ["sellerCredit", "salesPrice", "downPct", "closingDay"].forEach((k) => expect(k in p).toBe(false));
    expect(p.settled).toBe(null);
  });
  it("stamps where the fees came from", () => {
    expect(patch.feesFrom).toEqual({ kind: "settlement_statement", estimated: false, date: "2026-12-15", loan: 200000, price: 900000, at: "2026-12-15T20:00:00.000Z" });
  });
});

describe("names and the note", () => {
  it("cleans a printed name", () => {
    expect(cleanLabel("Title - Escrow Fee")).toBe("Escrow Fee");
    expect(cleanLabel("Credit Report to Credco")).toBe("Credit Report");
    expect(cleanLabel("Notice to borrower fee")).toBe("Notice to borrower fee");
  });
  it("a row shows the statement's name, else its own", () => {
    expect(feeLabel({ escrowFee: "Settlement Fee" }, "escrowFee", "Escrow Fee")).toBe("Settlement Fee");
    expect(feeLabel({}, "escrowFee", "Escrow Fee")).toBe("Escrow Fee");
    expect(normalizeFeeLabels({ escrowFee: " Settlement Fee ", nope: "x", adminFee: "" })).toEqual({ escrowFee: "Settlement Fee" });
  });
  it("the note holds figures, never a name", () => {
    const s = read();
    const text = statementNoteText(s, buildPlan(s), new Date("2026-12-15T20:00:00Z"));
    expect(text.split("\n")[0]).toBe("Final settlement statement: 12 Sample Lane");
    expect(text).toContain("Fees and points $11,361.95");
    expect(text).toContain("Funds from the buyer, deposits included $718,163.95");
  });
});

describe("the same fees on every scenario", () => {
  const src = { escrowFee: 1760, adminFee: 795, discountPts: 1.25, lenderCredit: 0, rate: 6.5, customFees: [{ id: 9, section: "C", label: "Recording Service", amount: 33 }], hiddenFees: ["appraisalFee"], feeLabels: { escrowFee: "Settlement Fee" }, sellerCredit: 5000 };
  const other = { escrowFee: 2400, adminFee: 795, discountPts: 0.5, lenderCredit: 250, rate: 6.125, customFees: [], hiddenFees: [], sellerCredit: 0 };
  it("copies the contract's fees and never the points or the lender credit", () => {
    const next = withSharedFees(other, src, 50);
    expect(next.escrowFee).toBe(1760);
    expect(next.sellerCredit).toBe(5000);
    expect(next.feeLabels).toEqual({ escrowFee: "Settlement Fee" });
    expect(next.customFees).toEqual([{ id: 50, section: "C", label: "Recording Service", amount: 33 }]);
    expect(next.discountPts).toBe(0.5);
    expect(next.lenderCredit).toBe(250);
    expect(next.rate).toBe(6.125);
    expect(next.feesShared).toBe(true);
    expect(SHARED_FEE_KEYS).not.toContain("discountAmt");
    expect(SHARED_FEE_KEYS).not.toContain("lenderCredit");
  });
  it("is the same object when nothing would change", () => {
    const once = withSharedFees(other, src, 50);
    expect(withSharedFees(once, src, 99)).toBe(once);
    expect(sharedFeesSig(once)).toBe(sharedFeesSig({ ...src, customFees: [{ id: 1, section: "C", label: "Recording Service", amount: 33 }] }));
  });
});

describe("an escrow-only fee sheet (no lender fees on it)", () => {
  const reading = {
    kind: "settlement_statement", estimated: true, side: "buyer", address: "12 Sample Lane, Anytown, CA 90000", date: "2026-12-15",
    lines: [
      L("Title Charges", "Title - Escrow Fee", 1500),
      L("Title Charges", "Title - Lender's Policy", 900),
      L("Recording Charges", "Deed", 40),
      L("Recording Charges", "Deed of Trust", 110),
      L("Miscellaneous", "Natural Hazard Report", 99),
    ],
  };
  const s = statementFromReading(reading, "12 Sample Ln").statement;
  const current = {
    adminFee: 795, appraisalFee: 850, discountPts: 0.5, discountAmt: null, originatorPct: 1,
    hiddenFees: ["mersFee", "courierFee"], feeLabels: { adminFee: "Lender Admin", escrowFee: "Old name" },
    customFees: [{ id: 1, section: "B", label: "Condo Questionnaire", amount: 300 }, { id: 2, section: "C", label: "Old title fee", amount: 75 }, { id: 3, section: "CR", label: "Builder credit", amount: 500 }],
  };
  it("files Deed and Deed of Trust under Recording Fees, added up", () => {
    const plan = buildPlan(s);
    expect(plan.fees.recordingFee).toBe(150);
    expect(plan.custom).toEqual([{ section: "H", label: "Natural Hazard Report", amount: 99 }]);
  });
  it("keeps sections A and B, the points and the origination fee by default", () => {
    const plan = buildPlan(s);
    expect(plan.keepLender).toBe(true);
    expect(plan.hidden.some((k) => ["adminFee", "underwritingFee", "appraisalFee", "processingFee", "originatorComp"].includes(k))).toBe(false);
    const patch = planPatch(plan, s, current, { idBase: 100 });
    ["adminFee", "appraisalFee", "originatorComp", "discountPts", "discountAmt", "originatorPct"].forEach((k) => expect(k in patch).toBe(false));
    expect(patch.escrowFee).toBe(1500);
    expect(patch.hiddenFees).toContain("mersFee");
    expect(patch.hiddenFees).toContain("homeWarranty");
    expect(patch.feeLabels.adminFee).toBe("Lender Admin");
    expect(patch.feeLabels.escrowFee).toBeUndefined();
    expect(patch.customFees.map((f) => f.label)).toEqual(["Natural Hazard Report", "Condo Questionnaire", "Builder credit"]);
  });
  it("a new fee filed under B is added and still keeps the lender's rows", () => {
    const id = s.lines.find((l) => l.description === "Natural Hazard Report").id;
    const plan = buildPlan(s, { picks: { [id]: { key: null, sec: "B" } } });
    expect(plan.keepLender).toBe(true);
    expect(plan.custom).toEqual([{ section: "B", label: "Natural Hazard Report", amount: 99 }]);
    const patch = planPatch(plan, s, current, { idBase: 100 });
    expect("adminFee" in patch).toBe(false);
    expect(patch.customFees.map((f) => f.label)).toEqual(["Natural Hazard Report", "Condo Questionnaire", "Builder credit"]);
  });
  it("Use the statement's takes the lender rows and points off, as before", () => {
    const plan = buildPlan(s, { lender: "replace" });
    expect(plan.hidden).toContain("adminFee");
    const patch = planPatch(plan, s, current, { idBase: 100 });
    expect(patch.adminFee).toBe(0);
    expect(patch.discountPts).toBe(0);
    expect(patch.originatorPct).toBe(null);
    expect(patch.customFees.map((f) => f.label)).toEqual(["Natural Hazard Report", "Builder credit"]);
  });
  it("a full statement replaces the lender's fees unless told to keep them", () => {
    const full = read();
    expect(buildPlan(full).keepLender).toBe(false);
    const kept = buildPlan(full, { lender: "keep" });
    expect(kept.hidden).not.toContain("appraisalFee");
    expect(kept.points).toEqual({ amt: 2500, pct: 1.25 });
    expect("appraisalFee" in planPatch(kept, full, current)).toBe(false);
  });
});

describe("a new row's name", () => {
  it("is the one typed in the review, else the statement's", () => {
    const s = read();
    const id = s.lines.find((l) => l.description === "Title - Recording Service").id;
    expect(fees(buildPlan(s, { picks: { [id]: { key: null, sec: "E", name: " E-recording " } } }))).toEqual([{ section: "E", label: "E-recording", amount: 33 }]);
    expect(fees(buildPlan(s, { picks: { [id]: { name: "  " } } }))).toEqual([{ section: "C", label: "Recording Service", amount: 33 }]);
  });
});

describe("a tax proration", () => {
  const mk = (debit, credit) => statementFromReading({
    kind: "settlement_statement", estimated: true, side: "buyer", address: "12 Sample Lane, Anytown, CA 90000", date: "2026-12-15",
    lines: [L("Title Charges", "Title - Escrow Fee", 1500), L("Prorations and Adjustments", "Tax Proration 01/01/27 to 01/08/27, 7 days @ $20.00", debit, credit)],
  }, "12 Sample Ln").statement;
  it("coming back to the buyer is a credit row, kept out of the fee total, and replaces the last read's", () => {
    const s = mk(null, 140);
    const plan = buildPlan(s);
    expect(plan.custom).toEqual([{ section: "CR", label: "Tax proration 1/1 to 1/8", amount: 140, proration: true }]);
    expect(plan.feeTotal).toBe(1500);
    expect(plan.info).toEqual([]);
    const patch = planPatch(plan, s, { customFees: [{ id: 1, section: "CR", label: "Tax Proration 12/20/26 to 01/01/27", amount: 90 }, { id: 2, section: "CR", label: "Builder credit", amount: 500 }] }, { idBase: 10 });
    expect(patch.customFees).toEqual([{ id: 10, section: "CR", label: "Tax proration 1/1 to 1/8", amount: 140 }, { id: 2, section: "CR", label: "Builder credit", amount: 500 }]);
  });
  it("owed to the seller is a row under Other, and unticked it is left out", () => {
    const s = mk(140, null);
    expect(buildPlan(s).custom).toEqual([{ section: "H", label: "Tax proration 1/1 to 1/8", amount: 140, proration: true }]);
    const id = s.lines.find((l) => l.role === "proration").id;
    expect(buildPlan(s, { picks: { [id]: { use: false } } }).custom).toEqual([]);
  });
});

describe("classifyLine: what used to be misread", () => {
  const role = (section, description, debit, credit = null) => classifyLine(L(section, description, debit, credit));
  it("months at an amount are the impound account's, wherever they print", () => {
    expect(role("Loan Charges", "Homeowner's Insurance Premium 3.000 Months at $90.00 per Month", 270).role).toBe("impound");
    expect(role("Loan Charges", "Property Taxes 5 mo @ $400/mo", 2000).role).toBe("impound");
    expect(role("Loan Charges", "Property Taxes", 2000).role).toBe("impound");
    expect(role("Miscellaneous", "Homeowner's Insurance Premium 12 months at $90.00 per month", 1080).role).toBe("premium");
  });
  it("a tax bill is not a proration or a fee, and a proration is not a tax bill", () => {
    expect(role("Miscellaneous", "Property Taxes 1st Install 2026-2027 to Sample County", 4000).role).toBe("taxInstallment");
    expect(role("Prorations", "County Taxes 10/13/26 to 01/01/27", 400).role).toBe("proration");
    expect(role("Loan Charges", "Tax Service Fee", 85).role).toBe("fee");
  });
  it("a debt paid at closing is a payoff", () => {
    expect(role("Miscellaneous", "Payoff - Sample Auto Finance", 9000).role).toBe("payoff");
    expect(role("Payoffs", "Reconveyance Fee", 45).role).toBe("payoff");
  });
  it("a discount printed on a title policy is not points", () => {
    expect(role("Title Charges", "Title - Lender's Title Insurance; $900.00 Undiscounted Rate", 500).key).toBe("titleInsurance");
    expect(role("Title Charges", "Title - Lender's Title Insurance, less discount", 500).key).toBe("titleInsurance");
    expect(role("Loan Charges", "Loan Discount", 500).role).toBe("points");
  });
  it("money sent in is funds, however it is worded", () => {
    ["Buyers Funds to Close", "Wire from Buyer", "Incoming Wire", "Additional Funds", "Earnest Money", "Cashier's Check"].forEach((d) => expect(role("Financial", d, null, 100).role).toBe("deposit"));
    expect(role("Financial", "Seller Credit for Closing Costs", null, 100).role).toBe("credit");
  });
  it("commission is commission; the broker's compensation from a lender section is not", () => {
    expect(role("Commissions", "Commission - Selling Broker", 9000).role).toBe("commission");
    expect(role("Loan Charges", "Broker Compensation", 9000).key).toBe("originatorComp");
  });
});

describe("which way the balance goes", () => {
  it("puts a flipped balance right and says so", () => {
    const s = read({ ...BUYER, due_from_buyer: 236.05, due_to_buyer: null });
    expect(s).toMatchObject({ balance: -236.05, dueTo: 236.05, dueFrom: 0, dueFlipped: true, dueOk: true });
  });
  it("flags a balance the lines do not come to", () => {
    expect(read({ ...BUYER, due_to_buyer: 300 })).toMatchObject({ dueOk: false, dueFlipped: false, lineBalance: -236.05 });
    expect(read().dueOk).toBe(true);
    expect(read({ ...BUYER, due_to_buyer: null }).dueOk).toBe(null);
  });
  it("a charge in parentheses is a credit", () => {
    const s = read({ ...BUYER, lines: BUYER.lines.map((l) => (/Aggregate/.test(l.description) ? { ...l, debit: -2400, credit: null } : l)) });
    expect(s.lines.find((l) => /Aggregate/.test(l.description))).toMatchObject({ debit: 0, credit: 2400 });
    expect(s.sumsOk).toBe(true);
  });
});

// A made-up refinance on a Closing Disclosure.
const CD = {
  kind: "closing_disclosure", estimated: false, property_address: "8 Invented Way, Anytown, CA 90000", settlement_date: "2026-04-06", disbursement_date: "2026-04-10", date_issued: null, sale_price: null, loan_amount: 250000,
  lines: [
    L("A. Origination Charges", "Underwriting Fee", 900), L("B. Services Borrower Did Not Shop For", "Tax Service", 80), L("B. Services Borrower Did Not Shop For", "Title - Desk Review", 410),
    L("C. Services Borrower Did Shop For", "Title - Courier Charge", 35), L("E. Taxes and Other Government Fees", "Recording Fees (Deed: $20.00, Mortgage: $90.00)", 110),
    L("F. Prepaids", "Prepaid Interest ($41.10 per day from 4/10/26 to 5/1/26)", 863.01), L("F. Prepaids", "Property Taxes (6 mo.) to Sample County 1st Installment", 2100.5), L("F. Prepaids", "Homeowner's Insurance Premium (12 mo.)", 1300),
    L("H. Other", "Sample Inspection", 60), L("J. Total Closing Costs", "Lender Credits", null, 300),
    L("J. Total Closing Costs", "Total Closing Costs", 5558.51), L("Payoffs and Payments", "Payoff to Sample Bank for Mortgage Loan", 300000), L("Payoffs and Payments", "Total Payoffs and Payments", 300000),
  ],
  subtotal_debit: null, subtotal_credit: null, due_from_buyer: 55558.51, due_to_buyer: null,
};
describe("a Closing Disclosure", () => {
  const cd = (o = {}) => statementFromReading({ ...CD, ...o }, "", { isRefi: true }).statement;
  const role = (s, re) => s.lines.find((l) => re.test(l.description));
  it("adds up to its cash to close: totals left out, the loan amount added", () => {
    const s = cd();
    expect(s).toMatchObject({ balance: 55558.51, dueOk: true, dueFlipped: false, sumsOk: null, loan: 250000 });
    expect(s.lines.some((l) => /^total/i.test(l.description))).toBe(false);
    expect(s.lines.filter((l) => l.role === "loan")).toHaveLength(1);
  });
  it("is dated the day it funds, not the day it is signed", () => {
    expect(cd().date).toBe("2026-04-10");
    expect(cd({ disbursement_date: null }).date).toBe("2026-04-06");
    expect(statementFromReading({ ...CD, kind: "settlement_statement" }, "", { isRefi: true }).statement.date).toBe("2026-04-06");
  });
  it("is final when it says so or was issued on closing day; a Loan Estimate or an early one is not", () => {
    const lock = (o) => !!buildPlan(cd(o), { isRefi: true, loanType: "Conventional" }).settled;
    expect(lock({})).toBe(true);
    expect(lock({ estimated: null })).toBe(false);
    expect(lock({ estimated: null, date_issued: "2026-04-01" })).toBe(false);
    expect(lock({ estimated: null, date_issued: "2026-04-06" })).toBe(true);
    expect(lock({ estimated: true })).toBe(false);
  });
  it("files each line under the section it is printed in", () => {
    const s = cd();
    expect(role(s, /desk review/i)).toMatchObject({ role: "fee", sec: "B" });
    expect(role(s, /courier/i)).toMatchObject({ role: "fee" });
    expect(role(s, /^property taxes/i).role).toBe("taxInstallment");
    expect(role(s, /^homeowner/i).role).toBe("premium");
    expect(role(s, /inspection/i)).toMatchObject({ role: "fee", sec: "C" });
    expect(role(s, /payoff to/i)).toMatchObject({ role: "payoff", label: "Payoff to Sample Bank for Mortgage Loan" });
  });
  it("a cure or a principal reduction under Payoffs comes back to the borrower", () => {
    const s = cd({ lines: [...CD.lines, L("Payoffs and Payments", "Principal Reduction for exceeding legal limits", null, 25), L("Payoffs and Payments", "Principal Reduction", 40)], due_from_buyer: 55573.51 });
    expect(s.dueOk).toBe(true);
    expect(s.lines.filter((l) => /principal/i.test(l.description)).map((l) => l.role)).toEqual(["other", "payoff"]); // other = a credit row of its own
  });
});
describe("a tax bill and a tax split", () => {
  const of = (d, isRefi, sec = "Miscellaneous", debit = 100) => classifyLine(L(sec, d, debit), { isRefi }).role;
  it("months without days is a bill; days are a split on a purchase", () => {
    expect(of("Property Taxes (6 mo.) to Sample County", false)).toBe("taxInstallment");
    expect(of("Property Taxes (6 mo.) to Sample County", true)).toBe("taxInstallment");
    expect(of("County Taxes 07/01/26 to 08/20/26", false)).toBe("proration");
  });
});
describe("payoffSplit", () => {
  const split = (...rows) => payoffSplit(rows.map(([d, debit, credit = 0]) => ({ role: "payoff", description: d, debit, credit })));
  it("tells the loans and the debts apart", () => {
    expect(split(["Payoff of First Mortgage", 100], ["Interest to 1/1/26", 5], ["Sample Bank HELOC", 40], ["Reconveyance Fee", 2], ["Third Mortgage", 9], ["Sample Visa credit card", 7], ["Student Loan", 3]))
      .toEqual({ second: 42, third: 9, debts: 10, heloc: true });
    expect(split(["Payoff to Bank A for Mortgage", 30], ["Payoff to Bank B for Mortgage", 100])).toMatchObject({ second: 30, third: 0, debts: 0 });
    expect(split(["Payoff - Sample Lender", 100], ["Sample Finance Co", 12])).toEqual({ second: 0, third: 0, debts: 12, heloc: false });
    expect(split(["Payoff to Bank A for Mortgage", 100], ["Refund of impounds", 0, 8])).toEqual({ second: 0, third: 0, debts: 0, heloc: false });
  });
  it("fills only a loan the scenario does not have", () => {
    const s = { isRefi: true, payoffs: 150, payoff2: 40, payoff3: 0, payoffDebts: 10, funds: 0, due: -20 };
    expect(payoffFields(s, {}, { heloc: true })).toEqual({ refiHasStatement: true, refiCurrentBalance: 100, refiPayoffFees: 0, refiSecondLien: true, refiSecondKind: "heloc", refiSecondBalance: 40, refiSecondPlan: "payoff" });
    expect(payoffFields(s, { refiCurrentBalance: 98, refiSecondLien: true, refiSecondBalance: 39, refiPurpose: "Cash-Out" })).toEqual({ refiCashOut: 20 });
    expect(payoffFields({ ...s, isRefi: false }, {})).toEqual({});
  });
  it("a lock saved before the split reads as one first mortgage", () => {
    const s = buildPlan(statementFromReading(CD, "", { isRefi: true }).statement, { isRefi: true, loanType: "Conventional" }).settled;
    const { payoff2, payoff3, payoffDebts, ...old } = s;
    expect([payoff2, payoff3, payoffDebts]).toEqual([0, 0, 0]);
    expect(normalizeSettled(old)).toMatchObject({ payoffs: 300000, payoff2: 0, payoff3: 0, payoffDebts: 0 });
  });
});

describe("the statement's own figures", () => {
  const s = read();
  const plan = buildPlan(s, { loanType: "Conventional" });
  it("a final statement's or Closing Disclosure's are used, an estimate's only when asked", () => {
    expect(plan.settled).toMatchObject({ price: 900000, loan: 200000, interest: 612, premium: 3000, impounds: 2950, funds: 718400, due: -236.05 });
    const est = read({ ...BUYER, estimated: true });
    expect(buildPlan(est).settled).toBe(null);
    expect(buildPlan(est, { lock: true }).settled.due).toBe(-236.05);
    // A final Closing Disclosure is as good; one that does not say so is asked about.
    expect(buildPlan(read({ ...BUYER, kind: "closing_disclosure" })).settled).toMatchObject({ estimated: false });
    expect(buildPlan(read({ ...BUYER, kind: "closing_disclosure", estimated: null })).settled).toBe(null);
    expect(buildPlan(s, { lock: false }).settled).toBe(null);
    expect(buildPlan(s, { loanType: "Fix & Flip" }).canLock).toBe(false);
  });
  it("adds up to the balance, part by part, and holds no name", () => {
    const total = Object.values(plan.settled.parts).reduce((a, b) => a + b, 0);
    expect(Math.round(total * 100) / 100).toBe(-236.05);
    expect(JSON.stringify(plan.settled)).not.toMatch(/Lane|Anytown|Credco/);
    expect(normalizeSettled(JSON.parse(JSON.stringify(plan.settled)))).toEqual(plan.settled);
    expect(normalizeSettled({ price: 5 })).toBe(null);
  });
  it("stop the moment the price, loan, date or type is another one", () => {
    const at = { isRefi: false, loanType: "Conventional", ...settledTerms(plan.settled) };
    const why = (o) => settledOff(plan.settled, { ...at, ...o });
    expect(why({})).toBe(null);
    expect(why({ salesPrice: 905000 })).toBe("price");
    expect(why({ downPct: 70 })).toBe("loan");
    expect(why({ closingDay: 16 })).toBe("date");
    expect(why({ isRefi: true })).toBe("type");
    expect(settledOff(null, at)).toBe("none");
  });
  it("stop when the rate, the program or the payoffs change, but not when Conventional turns Jumbo by itself", () => {
    const now = { isRefi: false, loanType: "Conventional", rate: 6.5, debts: [], ...settledTerms(plan.settled) };
    const held = normalizeSettled(JSON.parse(JSON.stringify(stampSettled(plan.settled, now))));
    const why = (o) => settledOff(held, { ...now, ...o });
    const car = { payoff: "Yes - at Escrow", balance: 9000 };
    expect(why({})).toBe(null);
    expect(why({ loanType: "Jumbo" })).toBe(null);
    expect(why({ debts: [{ ...car, payoff: "No" }] })).toBe(null);
    expect(why({ rate: 6.625 })).toBe("rate");
    expect(why({ loanType: "FHA" })).toBe("loanType");
    expect(why({ debts: [car] })).toBe("paid");
    expect(settledTerms(held)).toMatchObject({ rate: 6.5, rateCustom: true, loanType: "Conventional" });
    expect(stampSettled(held, { ...now, rate: 9 })).toBe(held); // noted once
    const va = stampSettled({ ...plan.settled, loanType: "VA" }, { ...now, loanType: "VA", vaUsage: "First Use" });
    expect(settledOff(va, { ...now, loanType: "VA", vaUsage: "Subsequent" })).toBe("vaFee");
    expect(settledOff(va, { ...now, loanType: "VA", vaUsage: "First Use" })).toBe(null);
  });
  it("count debts folded into one unnamed line the same (a guest's copy)", () => {
    const on = "Yes - at Escrow";
    expect(paidByScenario({ debts: [{ payoff: on, balance: 100 }, { payoff: on, balance: 50, payoffAmount: 52.5 }, { payoff: "No", balance: 9 }] })).toBe(152.5);
    expect(paidByScenario({ debts: [{ payoff: on, balance: 152.5 }] })).toBe(152.5);
    expect(paidByScenario({ isRefi: true, refiCurrentBalance: 1000, refiSecondLien: true, refiSecondPlan: "payoff", refiSecondBalance: 200, debts: [] })).toBe(1200);
  });
  it("carry no strings other than dates and enums, whatever the statement says", () => {
    const words = read({ ...BUYER, lines: [...BUYER.lines, L("Payoffs", "Payoff to Pat Sample at Made Up Credit Union acct 4455", 10), L("Financial", "Gift from Aunt Sample", null, 10)] });
    const s2 = buildPlan(words, { loanType: "VA - First Use", lock: true }).settled; // the extra lines no longer add up, so it is asked for
    const dirty = { ...stampSettled(s2, { loanType: "VA", vaUsage: "First Use", rate: 6, debts: [{ name: "Made Up Credit Union", payoff: "Yes - at Escrow", balance: 10 }] }), note: "Pat Sample", payee: "x" };
    const strings = (o, at = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[at + k, v]] : v && typeof v === "object" ? strings(v, at + k + ".") : []));
    [normalizeSettled(dirty), normalizeSettled({ ...dirty, loanType: "Pat Sample", vaUsage: "Pat Sample", date: "Pat Sample" }), s2].forEach((x) => {
      strings(x).forEach(([k, v]) => {
        if (k === "date") expect(v).toMatch(/^(\d{4}-\d{2}-\d{2})?$/);
        else if (k === "loanType") expect(["", "VA"]).toContain(v);
        else { expect(k).toBe("vaUsage"); expect(["", "First Use"]).toContain(v); }
      });
      expect(Object.keys(x).sort()).toEqual(["commission", "date", "due", "estimated", "financed", "funds", "impounds", "interest", "isRefi", "loan", "loan2", "loanType", "paid", "parts", "payoff2", "payoff3", "payoffDebts", "payoffs", "premium", "price", "rate", "taxInstallment", "transferCity", "transferCounty", "vaFee", "vaUsage"]);
      Object.values(x.parts).forEach((v) => expect(v === null || typeof v === "number").toBe(true));
    });
  });
  it("Compare shows what is left to bring, and a copy carries no lock", () => {
    expect(settledTotals(plan.settled)).toMatchObject({ cashToClose: -236.05 });
    expect(withoutSettled({ rate: 6, settled: plan.settled })).toEqual({ rate: 6 });
  });
  it("are one scenario's: never shared, and never written over by shared fees", () => {
    expect(SHARED_FEE_KEYS).not.toContain("settled");
    const matched = { ...planPatch(plan, s, {}), rate: 6 };
    expect(withSharedFees(matched, { escrowFee: 1 })).toBe(matched);
  });
  it("Undo knows every field a statement writes", () => {
    Object.keys(planPatch(plan, s, {})).forEach((k) => expect(PATCH_KEYS).toContain(k));
  });
});

describe("names are short and never cut inside a number", () => {
  it.each([
    ["County Taxes 11/18/26 to 01/01/27 @$2,345.67/semi", "County taxes 11/18 to 1/1"],
    ["County Taxes at $2,345.67 11/18/26 to 01/01/27 ($2,345.67 / 180 X 43 days)", "County taxes 11/18 to 1/1"],
    ["County Taxes at $2,345.67 07/01/26 to 10/20/26", "County taxes 7/1 to 10/20"],
    ["County Taxes at $2,345.67", "County taxes"],
    ["COUNTY TAXES 11/18/26 through 1/1/27", "County taxes 11/18 to 1/1"],
    ["HOA Prorations/Credit Seller Monthly at $300.00 11/18/26-11/30/26 ($300.00 / 30 X 12 days)", "HOA prorations 11/18 to 11/30"],
    ["HOA Dues from 11/18/26 to 11/30/26 @ $300.00/month", "HOA dues 11/18 to 11/30"],
    ["Credit from Buyer to Seller for Extension", "Credit from Buyer to Seller for Extension"],
    ["Credit from Buyer to Seller for Extension $50.00 per day for 14 days", "Credit from Buyer to Seller for Extension"],
    ["$2,345.67", "Proration"],
  ])("%s", (printed, name) => expect(prorationLabel(printed)).toBe(name));
  it("drops a bracket that holds an amount or was never closed, and keeps one that is part of the name", () => {
    expect(cleanLabel("Seller Credit (Up to 20K)")).toBe("Seller Credit");
    expect(cleanLabel("Recording Fees ($123.00)")).toBe("Recording Fees");
    expect(cleanLabel("Recording Fees ($123.00) to Sample Title (Deed $20.00, Mortgage $83.00)")).toBe("Recording Fees");
    expect(cleanLabel("Processing Fee (640.00 paid by Sample")).toBe("Processing Fee");
    expect(cleanLabel("Electronic Registration (MERS) Fee")).toBe("Electronic Registration (MERS) Fee");
    expect(cleanLabel("Endorsement (ALTA 9.10-06)")).toBe("Endorsement (ALTA 9.10-06)");
    expect(cleanLabel("Credit from Seller to Buyer for Buyer's Broker Compensation")).toBe("Credit from Seller to Buyer for Buyer's Broker Compensation");
    const long = cleanLabel("Endorsement Restrictions, Encroachments and Minerals in the Sample Form (ALTA 9.10-06)");
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long).toBe("Endorsement Restrictions, Encroachments and Minerals in the");
  });
  it("only a tax proration is called a tax", () => {
    const say = (description, debit, credit = 0) => prorationText({ description, debit, credit });
    expect(say("County Taxes at $2,345.67", 100)).toBe("A new row: the buyer's share of the tax, owed to the seller");
    expect(say("County Taxes", 0, 100)).toMatch(/seller's share of the tax/);
    expect(say("HOA Prorations/Credit Seller", 90)).toBe("A new row: the buyer's share of the HOA dues");
    expect(say("Credit from Buyer to Seller for Extension", 700)).toBe("A new row: an adjustment charged to the buyer");
    expect(say("Rent", 0, 700)).toBe("A credit row: an adjustment back to the buyer");
  });
  it("a later read replaces a proration credit named the new way or the old", () => {
    const s = read({ ...BUYER, estimated: true, lines: BUYER.lines.map((l) => (/^County Taxes/.test(l.description) ? { ...l, debit: null, credit: 240 } : l)) });
    const old = ["County taxes 11/1 to 1/1", "County Taxes 12/01/26 to 01/01/27", "County taxes"].map((label, id) => ({ id, section: "CR", label, amount: 5 }));
    expect(planPatch(buildPlan(s), s, { customFees: [...old, { id: 9, section: "CR", label: "Builder credit", amount: 5 }] }).customFees.filter((f) => f.section === "CR").map((f) => f.label)).toEqual(["County taxes 12/15 to 1/1", "Builder credit"]);
  });
});

describe("a service the lender orders is under B", () => {
  it.each(["Collateral Desktop Analysis", "Appraisal Desk Review", "Collateral Underwriter Review", "Property Valuation Fee", "AVM Fee", "CDA", "1004D Final Inspection", "Credit Supplement", "Tax Transcripts", "VOE Fee", "Fraud Report", "Life of Loan Certification"])("%s", (d) => {
    expect(classifyLine(L("Loan Charges", d, 120))).toEqual({ role: "fee", sec: "B" });
  });
  it("flood and tax monitoring fill their own rows, and are never impounds", () => {
    expect(classifyLine(L("Loan Charges", "Flood Determination", 8)).key).toBe("floodCertFee");
    expect(classifyLine(L("Loan Charges", "Tax Monitoring Fee", 85)).key).toBe("taxServiceFee");
    expect(classifyLine(L("Loan Charges", "Tax Related Service Fee", 85)).key).toBe("taxServiceFee");
    expect(classifyLine(L("Loan Charges", "Commitment Fee", 400)).sec).toBe("A");
  });
});

describe("the monthly insurance and tax", () => {
  const imp = (description, debit) => ({ role: "impound", description, debit, credit: 0 });
  it("is read when printed, or when it divides to the cent, and never guessed", () => {
    expect(monthlyOf(imp("Homeowner's Insurance 3 mo(s) @$241.50/mo", 724.5))).toBe(241.5);
    expect(monthlyOf(imp("Property Taxes 4.000 Months at $1,150.25 per Month", 4601))).toBe(1150.25);
    expect(monthlyOf(imp("Homeowner's Insurance 3 months at $241.50", 724.5))).toBe(241.5);
    expect(monthlyOf(imp("Homeowner's Insurance 3 months", 724.5))).toBe(241.5);
    expect(monthlyOf(imp("Homeowner's Insurance 3 months", 724.51))).toBe(null); // does not divide
    expect(monthlyOf(imp("Homeowner's Insurance 3 mo @ $241.50/mo", 700))).toBe(null); // does not agree with itself
    expect(monthlyOf(imp("Homeowner's Insurance", 724.5))).toBe(null);
  });
  it("adds up two of a kind, and one that does not say leaves it unknown", () => {
    const two = [imp("Homeowner's Insurance 3 mo @ $100.00/mo", 300), imp("Flood Insurance 3 mo @ $50.00/mo", 150), imp("County Taxes 4 mo @ $500.00/mo", 2000), imp("Mortgage Insurance 2 mo @ $80.00/mo", 160)];
    expect(statedMonthly({ lines: two })).toEqual({ ins: 150, tax: 500 });
    expect(statedMonthly({ lines: [...two, imp("City Taxes", 90)] })).toEqual({ ins: 150, tax: null });
  });
  const s = read();
  it("is ticked on a final statement, not on an estimate, and not offered when it is already the same", () => {
    expect(buildPlan(s).monthly).toEqual([{ key: "ins", amount: 250, use: true }, { key: "tax", amount: 1150, use: true }]);
    const est = read({ ...BUYER, estimated: true });
    expect(buildPlan(est).monthly.map((m) => m.use)).toEqual([false, false]);
    expect(buildPlan(est, { lock: true }).monthly.map((m) => m.use)).toEqual([false, false]);
    expect("annualIns" in planPatch(buildPlan(est), est, {})).toBe(false);
    expect(buildPlan(est, { monthly: { ins: true } }).monthly[0].use).toBe(true);
    expect(buildPlan(s, { monthlyNow: { ins: 250, tax: 900 } }).monthly.map((m) => m.key)).toEqual(["tax"]);
  });
  const monthlyTax = (f, price, exemption) => Math.round(((price - exemption) * f.taxBaseRateOverride / 100 + f.fixedAssessments) / 12 * 100) / 100;
  it("a purchase keeps its fixed assessments and sets the rate, on the statement's price", () => {
    const p = planPatch(buildPlan(s), s, { salesPrice: 700000, fixedAssessments: 1500, fixedAssessmentsAuto: true, taxRateLocked: false, taxBaseRateOverride: 1.2 }, { exemption: 7000 });
    expect(p).toMatchObject({ annualIns: 3000, annualInsAuto: false, fixedAssessments: 1500, fixedAssessmentsAuto: false, taxRateLocked: false });
    expect(monthlyTax(p, 900000, 7000)).toBe(1150);
    const big = monthlyFields(buildPlan(s), { fixedAssessments: 20000 }, { exemption: 7000 }); // more than the whole bill
    expect(big.fixedAssessments).toBe(0);
    expect(monthlyTax(big, 900000, 7000)).toBe(1150);
  });
  it("a refinance keeps both by the year", () => {
    const f = monthlyFields({ type: "refi", monthly: [{ key: "ins", amount: 210.15, use: true }, { key: "tax", amount: 987.65, use: true }] });
    expect(f).toEqual({ annualIns: 2521.8, annualInsAuto: false, refiAnnualIns: 2521.8, refiAnnualTax: 11851.8, refiTaxAssessedMode: false });
    Object.keys(f).forEach((k) => expect(PATCH_KEYS).toContain(k));
  });
});

describe("an estimate says it is one", () => {
  it("never settled, only an estimated closing", () => {
    const at = (o) => statementDate({ kind: "settlement_statement", date: "2026-11-18", ...o });
    expect(at({ estimated: false })).toBe("settled 11/18/2026");
    expect(at({ estimated: true })).toBe("estimated closing 11/18/2026");
    expect(at({ estimated: null })).toBe("closing 11/18/2026");
    expect(at({ estimated: false, kind: "closing_disclosure" })).toBe("closing 11/18/2026");
    expect(at({ date: "" })).toBe("");
  });
  it("on the Notes page too", () => {
    const est = read({ ...BUYER, estimated: true });
    const text = statementNoteText(est, buildPlan(est, { lock: true }));
    expect(text).toContain("Estimated closing date 12/15/2026");
    expect(text).toContain("this estimate's figures");
    expect(statementNoteText(read(), buildPlan(read()))).toContain("this statement's own figures");
  });
});

describe("a Closing Disclosure's loan line under Payoffs and Payments", () => {
  it("is the loan, never money off the payoff", () => {
    expect(classifyLine({ section: "Payoffs and Payments", description: "Loan Amount", credit: 300000 }, { isRefi: true }).role).toBe("loan");
    expect(classifyLine({ section: "Payoffs and Payments", description: "Payoff to Sample Bank for Mortgage Loan", debit: 250000 }, { isRefi: true }).role).toBe("payoff");
    expect(classifyLine({ section: "Payoffs and Payments", description: "Refund of escrow balance", credit: 900 }, { isRefi: true }).role).toBe("payoff");
  });
});

describe("a final statement whose lines do not add up", () => {
  it("starts on Keep mine; one that adds up takes over", () => {
    expect(buildPlan(read()).settled).toBeTruthy();
    const off = read({ ...BUYER, lines: [...BUYER.lines, { section: "Other", description: "Made up extra charge", debit: 500, credit: null }] });
    expect(off.dueOk === false || off.sumsOk === false).toBe(true);
    expect(buildPlan(off).settled).toBeFalsy();
    expect(buildPlan(off, { lock: true }).settled).toBeTruthy();
  });
});

// Every name, address and figure below is made up.
describe("the old loan and the escrow account follow a final document", () => {
  const refi = (o = {}) => statementFromReading({ ...CD, ...o }, "", { isRefi: true }).statement;
  const plan = (s, o = {}) => buildPlan(s, { isRefi: true, loanType: "Conventional", balanceNow: 299000, escrowNow: { tax: true, ins: true }, ...o });
  const BOTH = { tax: true, ins: true };
  it("offers the payoff as the balance only when they can't be the same loan", () => {
    expect(plan(refi()).balance).toBe(null); // 1,000 apart: interest and a fee
    expect(plan(refi(), { balanceNow: 291500 }).balance).toBe(null); // under 3%
    expect(plan(refi(), { balanceNow: 250000 }).balance).toEqual({ now: 250000, payoff: 300000, use: true });
    expect(plan(refi(), { balanceNow: 250000, balance: false }).balance.use).toBe(false);
    expect(plan(refi(), { balanceNow: 0 }).balance).toBe(null); // none on file: payoffFields fills it
    expect(balanceOffer({ isRefi: true, payoffs: 21500, payoff2: 0, payoff3: 0, payoffDebts: 0 }, 20000)).toBe(null); // small loan, 1,500 of fees
  });
  it("is not ticked for an estimate, and not there when the statement's figures are not used", () => {
    expect(plan(refi({ estimated: true }), { balanceNow: 250000 })).toMatchObject({ balance: null, escrow: null });
    const est = plan(refi({ estimated: true }), { balanceNow: 250000, lock: true });
    expect([est.balance.use, est.escrow.use]).toEqual([false, false]);
  });
  it("writes both, and leaves them alone when they are not taken", () => {
    const s = refi(); const now = { refiHasStatement: true, refiCurrentBalance: 250000, refiPayoffFees: 300 };
    expect(planPatch(plan(s, { balanceNow: 250000 }), s, now)).toMatchObject({ refiHasStatement: true, refiCurrentBalance: 300000, refiPayoffFees: 0, refiNewEscrowTax: false, refiNewEscrowIns: false });
    const kept = planPatch(plan(s, { balanceNow: 250000, balance: false, escrow: false }), s, now);
    ["refiCurrentBalance", "refiNewEscrowTax", "refiNewEscrowIns"].forEach((k) => expect(kept[k]).toBe(undefined));
    ["refiCurrentBalance", "refiPayoffFees", "refiNewEscrowTax", "refiNewEscrowIns", "includeEscrow", "escrowInsWaived"].forEach((k) => expect(PATCH_KEYS).toContain(k));
  });
  it("no impounds takes them out of the payment, impounds put them in", () => {
    const G = (d, debit) => L("G. Initial Escrow Payment at Closing", d, debit);
    const tax = G("Property Taxes $300.00 per month for 4 mo.", 1200), ins = G("Homeowner's Insurance $90.00 per month for 3 mo.", 270);
    const of = (lines, now, o) => plan(refi({ lines: [...CD.lines, ...lines], due_from_buyer: null, ...o }), { escrowNow: now }).escrow;
    expect(of([], BOTH)).toMatchObject({ tax: false, ins: false, use: true });
    expect(of([], { tax: false, ins: false })).toBe(null);
    expect(of([tax, ins], { tax: false, ins: false })).toMatchObject({ tax: true, ins: true, lines: true });
    expect(of([tax], { tax: false, ins: false })).toMatchObject({ tax: true, ins: false }); // the other is left alone
    expect(of([tax], BOTH)).toBe(null);
  });
  it("what a disclosure says outright wins over its lines, and a silent one is not a no", () => {
    expect(plan(refi({ escrow_account: "yes" })).escrow).toBe(null);
    expect(plan(refi({ escrow_account: "yes" }), { escrowNow: { tax: false, ins: false } }).escrow).toMatchObject({ tax: true, ins: true });
    expect(plan(refi({ escrow_account: "yes", tax_in_escrow: "yes", insurance_in_escrow: "no" })).escrow).toMatchObject({ tax: true, ins: false });
    expect(plan(refi({ escrow_account: "no" })).escrow).toMatchObject({ tax: false, ins: false });
    // Escrow's own fee sheet, with no lender charges on it.
    const sheet = { ...BUYER, lines: BUYER.lines.filter((l) => !/^(Loan Charges|Impounds)$/.test(l.section)), subtotal_debit: null, subtotal_credit: null, due_to_buyer: null };
    expect(buildPlan(statementFromReading(sheet).statement, { lock: true, loanType: "Conventional", escrowNow: BOTH }).escrow).toBe(null);
  });
  it("FHA and VA always escrow; a purchase has insurance in only along with tax", () => {
    expect(plan(refi(), { loanType: "FHA" }).escrow).toBe(null);
    const s = read(); const p = (now) => buildPlan(s, { loanType: "Conventional", escrowNow: now });
    expect(p(BOTH).escrow).toBe(null);
    expect(planPatch(p({ tax: false, ins: false }), s, {})).toMatchObject({ includeEscrow: true, escrowInsWaived: false });
    expect(escrowFields({ type: "purchase", escrow: { tax: true, ins: false, use: true } })).toEqual({ includeEscrow: true, escrowInsWaived: true });
    expect(escrowFields({ type: "purchase", escrow: { tax: false, ins: false, use: true } })).toEqual({ includeEscrow: false, escrowInsWaived: false });
  });
  it("tells a disclosure's one monthly total and never divides it up", () => {
    const s = refi({ escrow_account: "no", monthly_taxes_insurance: 812.4 });
    expect(unsplitMonthly(s)).toBe(812.4);
    const p = plan(s); expect(p.monthly).toEqual([]);
    const patch = planPatch(p, s, {});
    ["refiAnnualTax", "refiAnnualIns", "annualIns"].forEach((k) => expect(patch[k]).toBe(undefined));
    expect(unsplitMonthly(refi())).toBe(null);
    expect(refi().escrow).toEqual({ account: null, tax: null, ins: null, monthly: null }); // a reading from before
    expect(unsplitMonthly({ lines: [] })).toBe(null);
    expect(Object.values(p.settled).every((v) => typeof v !== "string" || /^[\w &-]*$/.test(v))).toBe(true);
    expect("escrow" in p.settled || "balance" in p.settled).toBe(false);
  });
  it("no money received is 0, never a negative zero", () => {
    expect(Object.is(plan(refi()).settled.funds, 0)).toBe(true);
  });
});

// Every name and figure below is made up.
describe("a fee's own parts printed after its name", () => {
  it("come off the name, whatever they are", () => {
    expect(cleanLabel("Recording Fees Deed: $41.00 Mortgage: $97.00")).toBe("Recording Fees");
    expect(cleanLabel("Recording Fees Deed: $41.00 Mortgage: $97.00 Releases: $12.00")).toBe("Recording Fees");
    expect(cleanLabel("Recording Fees - Deed $41.00; Deed of Trust $97.00")).toBe("Recording Fees");
    expect(cleanLabel("Transfer Taxes County: $410.00 City: $1,205.50")).toBe("Transfer Taxes");
    expect(cleanLabel("Title Insurance: $500.00")).toBe("Title Insurance");
    expect(cleanLabel("Title Insurance: $500.00 Endorsement: $50.00")).toBe("Title Insurance");
  });
  it("a name that is only a part, or has no amount in it, is kept", () => {
    expect(cleanLabel("Deed: $41.00")).toBe("Deed");
    expect(cleanLabel("Satisfaction of Mortgage: $50.00")).toBe("Satisfaction of Mortgage");
    ["Recording Fees", "Release of Mortgage", "Deed of Trust", "ALTA 9.10-06 Endorsement", "Title - Notary Fee"].forEach((s) => expect(cleanLabel(s)).toBe(s.replace("Title - ", "")));
  });
  it("the Recording Fees row keeps its name, and one saved with the parts reads clean", () => {
    const { statement } = statementFromReading({ ...CD, lines: [...CD.lines, L("E. Taxes and Other Government Fees", "Recording Fees Deed: $41.00 Mortgage: $97.00", 138)], due_from_buyer: null }, "", { isRefi: true });
    const p = buildPlan(statement, { isRefi: true, loanType: "Conventional" });
    expect(p.fees.recordingFee).toBeGreaterThanOrEqual(138);
    expect(p.labels.recordingFee).toBe(undefined);
    expect(normalizeFeeLabels({ recordingFee: "Recording Fees Deed: $41.00 Mortgage: $97.00", notaryFee: "Mobile Notary" })).toEqual({ notaryFee: "Mobile Notary" });
  });
});

describe("the current mortgage's row under Debts follows the payoff", () => {
  const { statement } = statementFromReading(CD, "", { isRefi: true });
  const row = { id: 7, name: "Current Mortgage", type: "Mortgage", balance: 250000, payoffAmount: 0, payoff: "Yes - at Escrow", linkedReoId: "", subjectLien: "first" };
  const card = { id: 8, name: "Card", type: "Revolving", balance: 900, payoffAmount: 0 };
  const now = { refiHasStatement: true, refiCurrentBalance: 250000, debts: [row, card], reos: [] };
  const plan = (o) => buildPlan(statement, { isRefi: true, loanType: "Conventional", balanceNow: 250000, ...o });
  it("only when the payoff is used, and only that row", () => {
    const { subjectDebt } = planPatch(plan(), statement, now);
    expect(subjectDebt).toEqual({ id: 7, balance: 300000, payoffAmount: 0 });
    expect(withSubjectDebt(now.debts, subjectDebt)).toEqual([{ ...row, balance: 300000 }, card]);
    expect(planPatch(plan({ balance: false }), statement, now).subjectDebt).toBe(undefined);
  });
  it("a mortgage that may be another home's is left alone", () => {
    expect(planPatch(plan(), statement, { ...now, debts: [{ ...row, name: "Sample Bank", subjectLien: undefined }] }).subjectDebt).toBe(undefined);
  });
  it("Undo puts back that row and keeps a debt added since", () => {
    const { subjectDebt } = planPatch(plan(), statement, now);
    const was = subjectDebtNow(subjectDebt, now.debts);
    const later = [...withSubjectDebt(now.debts, subjectDebt), { id: 9, name: "New card", balance: 50 }];
    expect(withSubjectDebt(later, was)).toEqual([row, card, { id: 9, name: "New card", balance: 50 }]);
  });
});
