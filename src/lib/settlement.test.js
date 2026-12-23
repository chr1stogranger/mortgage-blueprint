import { describe, it, expect } from "vitest";
import {
  statementFromReading, classifyLine, buildPlan, planPatch, cleanLabel, statementNoteText, statementName,
  withSharedFees, sharedFeesSig, SHARED_FEE_KEYS, feeLabel, normalizeFeeLabels, settledOff, settledTerms, normalizeSettled, stampSettled, paidByScenario, withoutSettled, settledTotals, PATCH_KEYS,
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
    { id: 100, section: "H", label: "County Taxes 12/15/26 to 01/01/27", amount: 240 },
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
    expect(plan.custom).toEqual([{ section: "CR", label: "Tax Proration 01/01/27 to 01/08/27", amount: 140, proration: true }]);
    expect(plan.feeTotal).toBe(1500);
    expect(plan.info).toEqual([]);
    const patch = planPatch(plan, s, { customFees: [{ id: 1, section: "CR", label: "Tax Proration 12/20/26 to 01/01/27", amount: 90 }, { id: 2, section: "CR", label: "Builder credit", amount: 500 }] }, { idBase: 10 });
    expect(patch.customFees).toEqual([{ id: 10, section: "CR", label: "Tax Proration 01/01/27 to 01/08/27", amount: 140 }, { id: 2, section: "CR", label: "Builder credit", amount: 500 }]);
  });
  it("owed to the seller is a row under Other, and unticked it is left out", () => {
    const s = mk(140, null);
    expect(buildPlan(s).custom).toEqual([{ section: "H", label: "Tax Proration 01/01/27 to 01/08/27", amount: 140, proration: true }]);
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

describe("the statement's own figures", () => {
  const s = read();
  const plan = buildPlan(s, { loanType: "Conventional" });
  it("a final statement's are used, an estimate's or a Closing Disclosure's only when asked", () => {
    expect(plan.settled).toMatchObject({ price: 900000, loan: 200000, interest: 612, premium: 3000, impounds: 2950, funds: 718400, due: -236.05 });
    const est = read({ ...BUYER, estimated: true });
    expect(buildPlan(est).settled).toBe(null);
    expect(buildPlan(est, { lock: true }).settled.due).toBe(-236.05);
    expect(buildPlan(read({ ...BUYER, kind: "closing_disclosure" })).settled).toBe(null);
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
    const s2 = buildPlan(words, { loanType: "VA - First Use" }).settled;
    const dirty = { ...stampSettled(s2, { loanType: "VA", vaUsage: "First Use", rate: 6, debts: [{ name: "Made Up Credit Union", payoff: "Yes - at Escrow", balance: 10 }] }), note: "Pat Sample", payee: "x" };
    const strings = (o, at = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[at + k, v]] : v && typeof v === "object" ? strings(v, at + k + ".") : []));
    [normalizeSettled(dirty), normalizeSettled({ ...dirty, loanType: "Pat Sample", vaUsage: "Pat Sample", date: "Pat Sample" }), s2].forEach((x) => {
      strings(x).forEach(([k, v]) => {
        if (k === "date") expect(v).toMatch(/^(\d{4}-\d{2}-\d{2})?$/);
        else if (k === "loanType") expect(["", "VA"]).toContain(v);
        else { expect(k).toBe("vaUsage"); expect(["", "First Use"]).toContain(v); }
      });
      expect(Object.keys(x).sort()).toEqual(["commission", "date", "due", "estimated", "financed", "funds", "impounds", "interest", "isRefi", "loan", "loan2", "loanType", "paid", "parts", "payoffs", "premium", "price", "rate", "taxInstallment", "transferCity", "transferCounty", "vaFee", "vaUsage"]);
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
