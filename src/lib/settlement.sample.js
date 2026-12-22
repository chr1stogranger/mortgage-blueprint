// What api/settlement-read.js copies off a buyer's statement: the fixture
// settlement.test.js is pinned to, and what `/?settle=1` reads on the dev
// server (no file leaves the machine there).
// The shape of an ALTA Settlement Statement - Buyer (final) as the reader
// copies it. The fee names are the ones escrow prints; the address, price,
// loan, deposits, prorations and impounds are made up. Never put a real
// client's address, name or transaction figures in here.
const L = (section, description, debit, credit = null) => ({ section, description, debit, credit });
export const BUYER_SAMPLE = {
  kind: "settlement_statement", estimated: false,
  property_address: "12 Sample Lane, Anytown, CA 90000", settlement_date: "2026-12-15",
  sale_price: 900000, loan_amount: 200000,
  lines: [
    L("Financial", "Sale Price", 900000),
    L("Financial", "Deposit", null, 1000),
    L("Financial", "Deposit", null, 350000),
    L("Financial", "Deposit", null, 320000),
    L("Financial", "Deposit", null, 47400),
    L("Financial", "Loan Amount", null, 200000),
    L("Prorations/Adjustments", "County Taxes 12/15/26 to 01/01/27 @$2,700.00/semi", 240),
    L("Loan Charges", "Prepaid Interest 12/15/26 to 01/01/27 @$36.000000/day", 612),
    L("Loan Charges", "Processing Fee", 650),
    L("Loan Charges", "Underwriting+ Fee", 1250),
    L("Loan Charges", "Administration Fee", 795),
    L("Loan Charges", "Wire Fee", 295),
    L("Loan Charges", "1.25% of Loan Amount (Points)", 2500),
    L("Loan Charges", "Credit Report to Credco", 219),
    L("Loan Charges", "Flood Certification to Corelogic Flood Services", 8),
    L("Loan Charges", "Tax Service to United Wholesale Fbo Corelogic", 85),
    L("Loan Charges", "Electronic Registration (MERS) Fee", 24.95),
    L("Impounds", "Aggregate Adjustment", null, 2400),
    L("Impounds", "Homeowner's Insurance 3 mo(s) @$250.00/mo", 750),
    L("Impounds", "County Property Taxes 4 mo(s) @$1150.00/mo", 4600),
    L("Title Charges & Escrow / Settlement Charges", "Title - Owner's Title Insurance", 2489),
    L("Title Charges & Escrow / Settlement Charges", "Title - ALTA Loan Policy - Extended", 585),
    L("Title Charges & Escrow / Settlement Charges", "Title - Recording Service", 33),
    L("Title Charges & Escrow / Settlement Charges", "Title - Escrow Fee", 1760),
    L("Title Charges & Escrow / Settlement Charges", "Title - New Loan Services Fee", 430),
    L("Title Charges & Escrow / Settlement Charges", "Title - Notary/Signing Fee", 150),
    L("Government Recording and Transfer Charges", "Record Deed", 17),
    L("Government Recording and Transfer Charges", "Record First Deed of Trust", 71),
    L("Miscellaneous", "Homeowner's Insurance Premium", 3000),
  ],
  subtotal_debit: 920563.95, subtotal_credit: 920800, due_from_buyer: null, due_to_buyer: 236.05,
};

