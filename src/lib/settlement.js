// src/lib/settlement.js — a closing settlement statement read into the Costs
// tab (Chris 2026-12-15): "scans and reads a closing settlement statement and
// then inputs the fees into Blueprint ... updates the name of the fee and the
// cost", for files in contract.
//
// Two halves, like the tax bill reader (lib/taxBill.js):
//   1. api/settlement-read.js asks the model to COPY the buyer's column into
//      SETTLEMENT_SCHEMA. It decides nothing.
//   2. Everything here is plain code: statementFromReading checks the copy
//      against the statement's own printed totals, classifyLine says what each
//      line is, and buildPlan / planPatch turn the lines the loan officer
//      ticked into scenario fields.
//
// Every statement fills the fee rows (sections A, B, C, E, H), their names,
// points, prorations and the credits.
//
// A FINAL statement is the truth (Chris 2026-12-22): it also writes one
// `settled` object holding the figures the Blueprint otherwise works out by
// itself (price, loan, prepaid interest, premium, impounds, tax paid, transfer
// tax, commission, payoffs, the financed fee, money received) and the printed
// balance. The closing math reads those in place of its own, so cash to close
// comes to the statement's balance to the cent. An ESTIMATE whose lines come to
// its own printed balance starts the same way (2026-12-24) and stays marked an
// estimate; one that does not starts on "Keep mine". A Closing Disclosure is read the
// same way: page 2's columns, a refinance's Payoffs and Payments, and its cash
// to close as the balance.
//
// Pinned in settlement.test.js to the fee lines of an ALTA buyer statement
// (settlement.sample.js; its address and transaction figures are made up).

import { FEE_META, FEE_KEYS, feeMetaFor } from "./feeDefaults.js";
import { parseStreet } from "./taxBill.js";
import { subjectFirstRow } from "./subjectLiens.js";
import { statedHoa } from "./settlementHoa.js";

const money = { type: ["number", "null"] };

export const SETTLEMENT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["kind", "estimated", "disclosure_marked", "property_address", "settlement_date", "disbursement_date", "date_issued", "sale_price", "loan_amount", "lines", "subtotal_debit", "subtotal_credit", "due_from_buyer", "due_to_buyer", "escrow_account", "tax_in_escrow", "insurance_in_escrow", "monthly_taxes_insurance", "summary_lines", "payoff_lines", "payoff_total", "insurance_paid_outside"],
  properties: {
    kind: { type: "string", enum: ["settlement_statement", "closing_disclosure", "loan_estimate", "seller_only", "not_a_statement"], description: "settlement_statement = an escrow or title company's settlement statement (ALTA, HUD-1, estimated or final closing statement) that has a buyer / borrower column. closing_disclosure = the lender's Closing Disclosure. loan_estimate = a Loan Estimate. seller_only = a statement with only the seller's figures. not_a_statement = anything else." },
    estimated: { type: ["boolean", "null"], description: "Settlement statement only: true when it says Estimated or Preliminary, false when it (or a stamp on it) says Final or Certified. null if it says neither, and always null on a Closing Disclosure or a Loan Estimate." },
    // A disclosure is never judged by the reader (2026-12-26): the same one was
    // read as final and then as an estimate. The word is copied, code decides.
    disclosure_marked: { type: "string", description: "Closing Disclosure only: the word Estimated, Preliminary, Draft or Final when it is stamped across the page or printed in the document's title, copied as it is. Empty when there is none, and on anything else. Never a word from the form's own rows, which every disclosure has: 'Estimated Total Monthly Payment', 'Estimated Taxes, Insurance & Assessments', 'Estimated Escrow', the 'Final' column of Calculating Cash to Close, 'final loan terms'." },
    property_address: { type: ["string", "null"], description: "The property's street address with city, state and ZIP, as printed" },
    settlement_date: { type: ["string", "null"], description: "Settlement or closing date as YYYY-MM-DD" },
    disbursement_date: { type: ["string", "null"], description: "Disbursement Date as YYYY-MM-DD, when one is printed apart from the closing date" },
    date_issued: { type: ["string", "null"], description: "A Closing Disclosure's Date Issued as YYYY-MM-DD. null on anything else." },
    sale_price: money,
    loan_amount: { ...money, description: "The new loan's amount. On a statement with more than one new loan, the first lien." },
    lines: {
      type: "array",
      description: "Every line that has an amount in the BUYER / BORROWER column, in the order printed. A line with an amount only in the seller's column, or on a Closing Disclosure only in the Before Closing, Seller-Paid or Paid by Others columns, is left out (a charge printed on more than one row of a combined statement is copied each time, with its side).",
      items: {
        type: "object", additionalProperties: false, required: ["section", "description", "side", "debit", "credit"],
        properties: {
          section: { type: "string", description: "The heading the line is printed under, e.g. Loan Charges, Impounds, Title Charges & Escrow / Settlement Charges. Empty when there is none." },
          description: { type: "string", description: "The line's name as printed, without the payee and without any person's name. A line printed on two rows (a title, then the detail under it) is the title row." },
          side: { type: "string", enum: ["buyer", "both", "seller"], description: "Whose columns this row's amounts are printed in. On a combined statement: seller when the only amount is to the LEFT of the description, buyer when it is only to the RIGHT, both when there is one on each side. On a buyer's own statement or a Closing Disclosure: always buyer." },
          debit: { ...money, description: "Buyer / borrower debit (charge), dollars. null when the line has none." },
          credit: { ...money, description: "Buyer / borrower credit, dollars. null when the line has none." },
        },
      },
    },
    subtotal_debit: { ...money, description: "The buyer column's printed total of debits BEFORE the balancing 'due to / due from buyer' line (Subtotals). null if not printed." },
    subtotal_credit: { ...money, description: "The buyer column's printed total of credits before the balancing line. null if not printed." },
    due_from_buyer: { ...money, description: "The balancing line, only when it is printed as due FROM the buyer / borrower (they still owe it; it sits in the credit column, because debits are larger than credits). On a Closing Disclosure, Cash to Close marked From Borrower. null when the balance is due TO them." },
    due_to_buyer: { ...money, description: "The balancing line, only when it is printed as due TO the buyer / borrower (a refund; it sits in the debit column, because credits are larger than debits). On a Closing Disclosure, Cash to Close marked To Borrower. null when the balance is due FROM them." },
    // Page 1's Projected Payments and page 4's Escrow Account (2026-12-23).
    // Words, not nullable booleans: the reader's schema has room for only so
    // many nullable fields. A reading saved before these has none of them.
    escrow_account: { type: "string", enum: ["yes", "no", "not_printed"], description: "Closing Disclosure only: will the loan have an escrow (impound) account? not_printed on anything else." },
    tax_in_escrow: { type: "string", enum: ["yes", "no", "not_printed"], description: "Closing Disclosure, Projected Payments, 'In escrow?' beside Property Taxes. not_printed when it says neither, or only some." },
    insurance_in_escrow: { type: "string", enum: ["yes", "no", "not_printed"], description: "The same beside Homeowner's Insurance." },
    monthly_taxes_insurance: { ...money, description: "Closing Disclosure, Projected Payments, 'Estimated Taxes, Insurance & Assessments': the one monthly total as printed. null when it is not printed." },
    // A disclosure's page 3 (2026-12-24): one was read with none of it, so it
    // has a place of its own the reader has to fill. No nullable fields.
    summary_lines: {
      type: "array",
      description: "Closing Disclosure for a PURCHASE only, page 3 'Summaries of Transactions', the BORROWER'S TRANSACTION half only (sections K and L, printed on the left): every row with an amount. Never a row of sections M or N (the seller's). Empty on anything else.",
      items: {
        type: "object", additionalProperties: false, required: ["section", "description", "amount"],
        properties: {
          section: { type: "string", enum: ["K", "L"], description: "K = Due from Borrower at Closing (sale price, adjustments for items paid by seller in advance). L = Paid Already by or on Behalf of Borrower (deposit, loan amount, seller credit, other credits, adjustments for items unpaid by seller)." },
          description: { type: "string", description: "The row's name with its dates, e.g. 'County Taxes 01/01/2026 to 03/10/2026'" },
          amount: { type: "number", description: "Dollars as printed, positive" },
        },
      },
    },
    // A refinance's page 3 (2026-12-26): one was read without its payoff, the
    // largest line on it. A place of its own, like summary_lines. No nullable fields.
    payoff_lines: {
      type: "array",
      description: "Closing Disclosure for a REFINANCE only, page 3 'Payoffs and Payments': every row that has an amount, the payoff of the current mortgage first of all. A row's name can be printed a little above its number and its amount. Empty on anything else.",
      items: {
        type: "object", additionalProperties: false, required: ["description", "amount"],
        properties: {
          description: { type: "string", description: "What is paid, with the company and the kind of debt, e.g. 'Payoff to Sample Bank for Mortgage Loan'. Never a person's name." },
          amount: { type: "number", description: "Dollars as printed. Negative only when it is printed as a negative (a cure or a principal reduction)." },
        },
      },
    },
    payoff_total: { type: "number", description: "The printed 'TOTAL PAYOFFS AND PAYMENTS' (K) of that table, dollars. 0 when it is not printed, and on anything else." },
    // Never part of any column (2026-12-24): the year's premium, for the payment.
    insurance_paid_outside: {
      type: "array",
      description: "Homeowner's, hazard, fire, flood, wind and hail or earthquake insurance premiums printed as paid outside closing (POC) or, on a Closing Disclosure, in the Borrower-Paid Before Closing column. Empty when there are none. Never a premium charged in the buyer's column.",
      items: {
        type: "object", additionalProperties: false, required: ["description", "amount"],
        properties: {
          description: { type: "string", description: "The policy as printed ('Wind and Hail Insurance Premium (12 mo.)' is never shortened to insurance or called homeowner's), with its month count when there is one, without the company or any person's name" },
          amount: { type: "number", description: "The amount printed as paid outside closing, dollars, positive" },
        },
      },
    },
  },
};
const YES_NO = { yes: true, no: false };
const yesNo = (v) => (v in YES_NO ? YES_NO[v] : null);

const num = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0);
const cents = (v) => Math.round(v * 100) / 100;
const sum = (list, f) => cents(list.reduce((t, x) => t + f(x), 0));

// ── What a line is ──────────────────────────────────────────────────────────
// role: fee | points | credit | price | deposit | loan | interest | impound |
// premium | mi | taxInstallment | proration | transferTax | commission |
// payoff | other
// A fee carries `key` (a built-in row) or `sec` (the section its own row goes
// in). A credit carries `key` (sellerCredit, lenderCredit, realtorCredit).
// deposit = any money the buyer has sent in (earnest money, wires, funds to
// close). other = a credit with no name we know: its own row in Credits.

const LENDER_SEC = /loan|lender|origination/;
const TITLE_SEC = /title|escrow|settlement/;
const GOV_SEC = /government|recording|transfer|taxes and/;
// Third-party services a lender orders: section B when they have no row of their own.
const THIRD_PARTY = /apprais|valuation|collateral|desk(top)? (review|analysis)|\b(avm|bpo|cda|1004d|voe|voi|ives|4506(-?[ct])?)\b|broker price opinion|property value|credit|flood|tax (related )?(service|monitor|status|transcript)|transcript|mers|registration|inspect|verif|condo|hoa|survey|pest|certif|fraud|undisclosed debt|debt monitor/;

// What a lender gives back for a fee over the legal limit.
// Credits a lender gives, however the line starts: "Lender Appraisal Credit".
const LENDER_CREDIT = /\blender'?s?\b.*\bcredits?\b|\bcredits? (from|by) (the )?lender\b|^appraisal( fee)? credit\b/;
const LENDER_CURE = /\bcure\b|tolerance|legal limits?|principal (reduction|curtailment)/;

// "3.000 Months at $90.00 per Month", "4 mo @ $120/mo": money held for the
// impound account, wherever escrow prints it.
const PER_MONTH = /(months?|\bmos?\b\.?|mo\(s\))\s*(at|@)|(\/|\bper )\s*mo/;
const HOME_INS = /(homeowner|hazard|fire|flood|earthquake|wind|\bhail\b|hurricane|property).*(insurance|premium)|insurance premium|\b(windstorm|hail|hurricane)\b.*\bpolicy\b/;
const PROP_TAX = /\btax(es)?\b/;
const NOT_PROP_TAX = /service|monitor|status|transcript|transfer|documentary|\bcert|guarant|research|search|report|disclos/;
// A tax bill that does not say "tax": "Supplemental", "2nd Installment 2025-26".
const TAX_BILL = /\bsupplemental\b(?!.*(title|policy|report|disclos|fee|endorse))|\b(1st|2nd|first|second) (half|installment)\b(?!.*loan)/;
const propTax = (d) => (PROP_TAX.test(d) || TAX_BILL.test(d)) && !NOT_PROP_TAX.test(d);
const TRANSFER_TAX = /transfer tax|documentary|\btax(es)?\s*(\/|and|&)?\s*stamps?\b|\b(revenue|deed|excise) (tax )?stamps?\b/;
const INTEREST = /prepaid interest|daily interest|odd days|per diem|\binterest\b[\s,:–-]*(from\b|to\b|\d)/;

// A consumer debt the borrower pays off through escrow, printed among the
// miscellaneous charges: named as one, or only by who is owed.
const DEBT_SEC = /unsecured|creditors?|consumer debt|revolving|debts? (to be )?paid/;
const DEBT = /\bconsumer debts?\b|\brevolving\b|\binstall?ment (loan|account|acct|debt)|\b(credit|charge|store) cards?\b|\bcard ?member\b|\b(student|auto|car|vehicle|personal) loan\b|\bpay(ment|ing)?\b.*\b(accounts?|accts?|debts?|cards?)\b|\bcollection (account|agency)\b/;
const NOT_DEBT = /\bfees?\b|monitor|undisclosed|report|verif|escrow account|impound|insurance|\btax/;
const CREDITOR = /\b(bank|bk|cbna|fcu|credit union|cards?|jpmcb(ank)?|chase|syncb|synchrony|comenity|capital one|citi(bank|cards)?|amex|american express|discover|barclays|wells fargo|navient|nelnet|mohela|sallie mae|sofi|affirm|upstart|lendingclub|ally)\b/;
const CHARGE_WORD = /\bfees?\b|charge|service|insurance|polic|premium|tax|dues|deposit|report|inspect|\bwires?\b|escrow|title|notary|\bhoa\b|association|record|complian|warranty|endorse|commission|credit(?! (union|one))|refund|\brent|repair|verif|statement|demand|certif|apprais|hold ?back|interest/;
const isDebt = (d, s) => (DEBT.test(d) && !NOT_DEBT.test(d)) || DEBT_SEC.test(s)
  || (CREDITOR.test(d) && !CHARGE_WORD.test(d) && !LENDER_SEC.test(s) && !TITLE_SEC.test(s) && !GOV_SEC.test(s));

const ALIASES = [
  [/^(mortgage )?broker'?s?(\s+to\b|\s*$)/, "originatorComp", (d, s) => LENDER_SEC.test(s)],
  [/origination|broker fee|broker compensation|loan originator/, "originatorComp"],
  [/(?<!collateral )underwrit/, "underwritingFee"],
  [/process/, "processingFee"],
  [/admin/, "adminFee"],
  [/apprais/, "appraisalFee", (d) => !/re-?inspect|1004d|final inspect|review|desk|rush|second/.test(d)],
  [/credit report/, "creditReportFee"],
  [/flood/, "floodCertFee"],
  [/\bmers\b|electronic registration/, "mersFee"],
  [/tax (related )?(service|monitor|status)/, "taxServiceFee"],
  [/wire/, "lenderWireFee", (d, s) => LENDER_SEC.test(s) || (!s.trim() && /^wire (transfer )?fee/.test(d))],
  [/endorse/, null],
  [/owner'?s?\b.*(policy|title)|eagle/, "ownersTitleIns"],
  [/(loan|lender'?s?|mortgagee)\b.*policy|lender'?s? title|lender'?s? coverage/, "titleInsurance"],
  [/home warranty|home protection/, "homeWarranty"],
  [/tie[- ]?in|new loan services?|loan service fee/, "loanTieInFee"],
  [/escrow fee|settlement fee|closing fee|settlement or closing|escrow ?\/ ?settlement/, "escrowFee"],
  [/notary|signing/, "notaryFee"],
  [/courier|messenger|overnight|fedex|express mail|delivery/, "courierFee"],
  [/environmental|\b8\.1\b/, "envProtectionLien"],
  // California's SB 2 fee, collected by the recorder with each document.
  [/affordable housing|\bsb ?2\b/, "recordingFee"],
  [/\brecord/, "recordingFee", (d) => !/service|e-?record|electronic/.test(d)],
];

const LABELS = Object.fromEntries(FEE_META.map((m) => [m.key, m.label]));

// "$210.00", "1,300", "90.00", "20K": money. Never a form number ("ALTA 9.10-06").
const MONEY = /\$\s*\d|(^|[\s(])\d{1,3}(,\d{3})+(?![\d-])|(^|[\s(])\d+\.\d{2}(?![\d-])|\b\d+k\b/i;
const NAME_MAX = 60;

/** Parentheses that hold an amount go (the row has its own), and so does one that was never closed. */
function withoutAmountNotes(s) {
  let t = s.replace(/\s*\(([^()]*)\)/g, (all, inner) => (MONEY.test(inner) ? "" : all));
  for (let open = 0, i = t.length - 1; i >= 0; i -= 1) {
    if (t[i] === ")") open += 1;
    else if (t[i] === "(" && open) open -= 1;
    else if (t[i] === "(") t = t.slice(0, i);
  }
  return t;
}
/** At most 60 characters, cut between words, never ending on a bracket or a dash. */
function fitName(s) {
  let t = s.trim();
  if (t.length > NAME_MAX) t = t.slice(0, NAME_MAX + 1).replace(/\s+\S*$/, "").slice(0, NAME_MAX);
  return withoutAmountNotes(t).replace(/[\s([{,;:@/–-]+$/, "").trim();
}

// What a document breaks a fee into, printed after its name: "Recording Fees
// Deed: $75.00 Mortgage: $158.00" (2026-12-24). The parts go, the name stays.
const PART = "(?:deed(?: of trust)?|mortgage|releases?|assignment|security instrument|county|city|state|other)";
const PRICE = "\\$\\s?\\d[\\d,]*(?:\\.\\d{1,2})?";
const JOIN = "[\\s,;/&–-]*(?:\\band\\s+)?";
const KNOWN_PARTS = new RegExp(`(?:${JOIN}\\b${PART}(?:\\s*:\\s*\\$?\\s?\\d[\\d,]*(?:\\.\\d{1,2})?|\\s+${PRICE}))+\\s*$`, "i");
const ANY_PARTS = new RegExp(`\\s*:\\s*${PRICE}(?:${JOIN}[A-Za-z][\\w' ]{0,40}?:?\\s*${PRICE})*\\s*$`);
const END_PRICES = new RegExp(`(?:[\\s:;,/–-]*${PRICE})+\\s*$`);
/**
 * "Recording Fees Recording Fees" (a heading read into its own line) is said
 * once. What follows the repeat stays, less an amount at the end: "Recording
 * Fees Recording Fees $33.00" is "Recording Fees".
 */
const saidOnce = (s) => s.replace(/^(\S.{2,}?)[\s:;,/–-]+\1(?=$|[\s:;,/($–-])(.*)$/i, (_, name, rest) => `${name}${rest}`.replace(END_PRICES, "").trim());
/**
 * The heading to print under a line's name, or "" when the name already says
 * it: a "Recording Fees" line under "Recording Fees" read as the same words twice.
 */
export function headingUnder(section, label) {
  const words = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const h = words(section), l = words(label);
  return !h || `${l} `.startsWith(`${h} `) || l.replace(/ /g, "") === h.replace(/ /g, "") ? "" : String(section).trim();
}

/** A fee's name without the amounts it is made of. Never empty. */
export function withoutParts(s) {
  return saidOnce(nameOnly(String(s || "").trim()));
}
function nameOnly(text) {
  const name = text.replace(KNOWN_PARTS, "").replace(/[\s,;:/&–-]+$/, "");
  // "Satisfaction of Mortgage: $50.00" and a bare "Deed: $75.00" are the name itself.
  if (name !== text && name && !/\b(of|to|for|and|the|from)$/i.test(name)) return name;
  return text.replace(ANY_PARTS, "").trim() || text;
}

// A label is saved on the scenario, which the client's guests read, so a
// person's name or an account number printed on the line never becomes one
// (2026-12-27). "Credit from Willard Sample" is "Credit"; "paid by Seller
// Willard Sample" is "paid by Seller"; "HOA dues acct 44512" is "HOA dues".
// A name is two or more capitalised words after from / by / per / with / c/o /
// re:, past an optional Buyer / Seller / Borrower; words a fee is made of
// (Fee, Title, Escrow, County, and so on) are never read as a name.
const NOT_A_NAME = /^(?:at|closing|for|the|of|and|to|in|on|per|by|from|with|re|fee|fees|tax|taxes|insurance|title|escrow|company|bank|lender|lenders|credit|credits|debit|association|county|city|state|buyer|buyers|seller|sellers|borrower|borrowers|loan|funds|wire|deposit|earnest|money|premium|policy|services?|inc|llc|corp|group|mortgage|hoa|dues|prorations?|interest|extension|concession|rate|lock|processing|underwriting|recording|notary|courier|settlement|closing|disbursement|owner|owners|home|warranty|repairs?|pest|inspection|appraisal|survey|transfer|document|documents|prep|preparation|cash|check|refund|balance|due|paid|outstanding|commission|agent|broker|brokerage|real|estate|realty|properties|homes|trust|family|living|revocable)$/i;
const ROLE_WORD = /^(?:the|buyers?|sellers?|borrowers?)$/i;
const AFTER_WORD = /\b(?:from|by|per|with|c\/o|re:?)\s+/gi;
const ACCOUNT = /\s*(?:\b(?:(?:acct|account|loan|ref|no)\.?\s*#?\s*)+|#\s*)[\dXx*-]{4,}\b.*$/i;
function withoutPerson(s) {
  AFTER_WORD.lastIndex = 0;
  for (let m = AFTER_WORD.exec(s); m; m = AFTER_WORD.exec(s)) {
    const rest = s.slice(m.index + m[0].length);
    const words = rest.split(/\s+/);
    let i = 0;
    while (i < words.length && ROLE_WORD.test(words[i])) i += 1;
    let n = 0;
    while (i + n < words.length && /^[A-Z][A-Za-z'.-]*$/.test(words[i + n]) && !NOT_A_NAME.test(words[i + n])) n += 1;
    if (n >= 2) {
      // Cut from the first word of the name; a role word before it stays,
      // a dangling "from" / "by" goes with the name.
      const at = s.indexOf(words[i], m.index + m[0].length);
      return s.slice(0, at).replace(/\s*\b(?:from|by|per|with|c\/o|re:?)\s*$/i, "").trim();
    }
  }
  return s;
}
const withoutAccount = (s) => s.replace(ACCOUNT, "").trim();

/** The name to show for a line: as printed, less the ALTA "Title - " prefix, any payee, any person or account number, and any amount in brackets. */
export function cleanLabel(desc) {
  return fitName(withoutPerson(withoutAccount(withoutParts(withoutAmountNotes(String(desc || "").replace(/\s+/g, " ").trim()))
    .replace(/^title\s*[-–:]\s*/i, "")
    // "to Credco" is a payee; "to 01/01/27" and "from Seller to Buyer for ..." are the name.
    .replace(/\s+to\s+(?!\d{1,2}\/\d|(?:the )?(?:[Bb]uyer|[Ss]eller|[Bb]orrower)s? for\b)[A-Z0-9].*$/, ""))));
}

const DAY = "(\\d{1,2})\\/(\\d{1,2})(?:\\/\\d{2,4})?";
const DAYS = new RegExp(`(?:\\bfrom\\s+)?${DAY}\\s*(?:to|through|thru|[-–])\\s*${DAY}`, "i");
const PLAIN_WORDS = /^(taxes|tax|prorations?|dues|assessments?|adjustments?|credits?)$/i;

/**
 * The short name of a line under Prorations: what it is and the days it covers,
 * "County taxes 11/24 to 1/1". The amount it was worked out from never shows.
 */
export function prorationLabel(desc) {
  const full = String(desc || "").replace(/\s+/g, " ").trim();
  const m = DAYS.exec(full);
  const span = m ? `${Number(m[1])}/${Number(m[2])} to ${Number(m[3])}/${Number(m[4])}` : "";
  const bare = withoutAmountNotes(full).replace(DAYS, " ")
    .replace(/,?\s*\b\d+ days?\b/gi, " ")
    .replace(/(?:\bmonthly\s+)?(?:@|\bat\b)?\s*\$\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:\/|\bper\b)\s*[a-z]+)?(?:\s+for\b)?/gi, " ")
    .replace(/@\s*\d[\d,]*(?:\.\d+)?(?:\s*\/\s*[a-z]+)?/gi, " ")
    .replace(/\/\s*(?:credit|debit|charge)\s+(?:to\s+)?(?:the\s+)?(?:seller|buyer|borrower)\b.*$/i, "")
    .replace(/,(?!\d{3})/g, " ").replace(/\s+/g, " ").trim();
  const shout = bare === bare.toUpperCase();
  const name = cleanLabel(bare).split(" ").map((w, i) => {
    if (i > 0 && PLAIN_WORDS.test(w)) return w.toLowerCase();
    return shout && w.length > 3 ? w[0] + w.slice(1).toLowerCase() : w;
  }).join(" ").replace(/\s+(?:at|from|for|per|thru|through|to|monthly)$/i, "") || "Proration";
  return `${name.slice(0, NAME_MAX - span.length - 1).trim()} ${span}`.trim();
}

/** What a proration line is: "tax", "hoa" or "other". Only a tax one is called a tax. */
export function prorationKind(line) {
  const d = String(line?.description || line?.label || "").toLowerCase();
  // Sewer, water and garbage are billed by the city, whatever they are called.
  if (/\bhoa\b|association/.test(d) || (/\bdues\b/.test(d) && !/sewer|water|garbage|trash|refuse|utilit|solar/.test(d))) return "hoa";
  return /\btax(es)?\b|\bsupplemental\b/.test(d) ? "tax" : "other";
}
/** How the review describes the row a proration makes. */
export function prorationText(line) {
  const back = line.credit > line.debit;
  const kind = prorationKind(line);
  if (kind === "tax") return back ? "A credit row: the seller's share of the tax, back to the buyer" : "A new row: the buyer's share of the tax, owed to the seller";
  if (kind === "hoa") return back ? "A credit row: the seller's share of the HOA dues" : "A new row: the buyer's share of the HOA dues";
  return back ? "A credit row: an adjustment back to the buyer" : "A new row: an adjustment charged to the buyer";
}

// A Closing Disclosure letters its sections and says who chose the provider.
// A refinance has no section H here, so its "Other" goes with C.
const disclosureSection = (s, isRefi) => {
  const letter = /^([abceh])\s*[.:)]\s/.exec(s)?.[1]?.toUpperCase();
  if (letter) return letter === "H" && isRefi ? "C" : letter;
  if (/did not shop|cannot shop/.test(s)) return "B";
  if (/did shop|can shop/.test(s)) return "C";
  return null;
};

const customSection = (d, s, isRefi) => {
  const printed = disclosureSection(s, isRefi);
  if (printed) return printed;
  if (LENDER_SEC.test(s)) return THIRD_PARTY.test(d) ? "B" : "A";
  if (TITLE_SEC.test(s)) return "C";
  if (GOV_SEC.test(s)) return "E";
  if (TITLE_SEC.test(d)) return "C";
  return isRefi ? "C" : "H";
};

export function classifyLine(line, { isRefi = false } = {}) {
  const d = String(line.description || "").toLowerCase();
  const s = String(line.section || "").toLowerCase();
  const debit = num(line.debit);
  const credit = num(line.credit);
  const onlyCredit = credit > 0 && !debit;
  const printed = disclosureSection(s, isRefi);
  const payoffs = /pay-? ?off/.test(s);
  const lenderSec = LENDER_SEC.test(s) && !payoffs;

  if (/sales? price|\bsale of (the )?property\b|contract price|purchase price/.test(d)) return { role: "price" };
  // Section E of a disclosure is recording and transfer tax: a tax there is
  // never the property's own bill unless it says so.
  if (TRANSFER_TAX.test(d) || (printed === "E" && PROP_TAX.test(d) && !NOT_PROP_TAX.test(d) && !/record|property|real estate|install|supplement/.test(d))) return { role: "transferTax" };
  // Part of the impound account, whatever heading it prints under.
  if (/\baggregate\b.*\badj/.test(d)) return { role: "impound" };
  if (!payoffs && !/pay-? ?off|demand/.test(d) && (INTEREST.test(d) || (/^interest\b/.test(d.trim()) && (lenderSec || /prepaid/.test(s))))) return { role: "interest" };
  if (onlyCredit && (/seller credit|credit from seller|seller concession|seller paid/.test(d) || (!lenderSec && /closing cost credit/.test(d)))) return { role: "credit", key: "sellerCredit" };
  if (onlyCredit && LENDER_CREDIT.test(d)) return { role: "credit", key: "lenderCredit" };
  if (onlyCredit && /(realtor|agent|broker).*credit|credit.*(realtor|agent|broker)|commission credit/.test(d)) return { role: "credit", key: "realtorCredit" };
  if (onlyCredit && !/credit|refund|proration/.test(d) && /deposit|earnest|\bemd\b|\bgifts?\b(?!.*equity)|\bwires?\b|cashier|(buyer|borrower)'?s?'? (funds|money|cash)|(funds|money|cash|proceeds) (from|by) (the )?(buyer|borrower)|(funds|cash) (to|for|at) clos|funds received|third[- ]party funds|(additional|closing) funds/.test(d)) return { role: "deposit" };
  // Under a Payoffs heading everything is the payoff: its interest, its
  // reconveyance fee, a refund of the old impounds. A cure or a principal
  // reduction given back to the borrower there is a credit.
  // A Closing Disclosure prints the new loan as the first line of "Payoffs
  // and Payments": that credit is the loan, never money off the payoff.
  const newLoanLine = onlyCredit && /^(new |total )?loan amount\b|^new loan\b|^loan proceeds\b/.test(d.trim());
  if (payoffs && !newLoanLine && !(onlyCredit && LENDER_CURE.test(d))) return { role: "payoff" };
  // Old Republic prints it as "1st from New lender (Loan ID# ...)" under a
  // "New Loans" heading, with the lender's own credits below it. A credit there
  // that names itself something else is the lender's, never more loan.
  if (onlyCredit) {
    const notLoan = /\bcredits?\b|adjust|refund|\bcure\b|outside (of )?clos|\bpoc\b/.test(d.replace(/lines? of credit/g, ""));
    if (!notLoan && /loan amount|new loan|principal amount|loan proceeds|(first|second|1st|2nd) (trust )?(deed|loan|mortgage)|(1st|2nd|first|second) from\b|loan from|deed of trust|heloc|line of credit/.test(d)) return { role: "loan" };
    if (lenderSec && notLoan) return { role: "credit", key: "lenderCredit" };
    // Nothing but the heading says so: statementFromReading checks the amount.
    if (/^new loans?$|^new (1st|2nd|first|second) loan/.test(s.trim())) return { role: "loan", unnamed: true };
  }
  if (/impound|reserve|initial escrow|escrow account/.test(s) && !/hoa|association/.test(s)) return { role: "impound" };
  const isMi = /mortgage insurance|\bmip\b|\bpmi\b|funding fee|guarantee fee/.test(d);
  const isIns = HOME_INS.test(d) && !/title|disclos/.test(d);
  // Never one of a disclosure's loan costs (A, B, C): those are services.
  const isTax = propTax(d) && !["A", "B"].includes(printed) && !(printed === "C" && !isRefi);
  const months = /(\d+(?:\.\d+)?)\s*(months?|mos?\b|mo\(s\))/.exec(d);
  // A policy is a year's premium; "3 months of premium" is the impound account's.
  if (PER_MONTH.test(d) && (isMi || isTax || (isIns && !(/premium/.test(d) && !(months && Number(months[1]) < 12))))) return { role: "impound" };
  if (isMi) return { role: "mi" };
  // "Property Taxes (6 mo.) to the county" is a bill being paid, not a split
  // with a seller: no days on it. Nor is one under Prepaids, or on a refinance.
  const taxBill = isTax && debit > 0 && (isRefi || /prepaid/.test(s) || (months && !DAYS.test(d)));
  // Page 3 of a disclosure: a row with its days is a split ("HOA 5/6/26 to 6/1/26").
  if (/proration|adjustment/.test(s) || /prorat/.test(d) || (/^[kl]\.\s|summar(y|ies) of trans/.test(s) && DAYS.test(d)) || (!taxBill && !/install/.test(d) && /(county|property|city) tax(es)?\b.*\d.*\bto\b/.test(d))) return { role: "proration" };
  // Among the lender's charges, tax or insurance with no premium named is the
  // impound account's; anywhere else it is a bill being paid.
  if (LENDER_SEC.test(s) && (isTax || (isIns && !/premium/.test(d)))) return { role: "impound" };
  if (isIns) return { role: "premium" };
  if (isTax) return { role: "taxInstallment" };
  if (/commission/.test(d) || (/broker compensation|agent compensation/.test(d) && !LENDER_SEC.test(s))
    // "Broker Fee" under Commissions is a real estate office's, not the loan's.
    // Old Republic lists each brokerage under "Compensation".
    || (debit > 0 && ((/\bcommissions?\b/.test(s) && /broker|agent|brokerage/.test(d)) || /^(real estate |broker )?compensation$/.test(s.trim())))) return { role: "commission" };
  if (debit > 0 && isDebt(d, s)) return { role: "payoff" };
  if (/pay-? ?off|principal balance|per demand|additional payment|pay-? ?down/.test(d) || (isRefi && debit > 0 && /principal (reduction|curtailment)/.test(d))) return { role: "payoff" };
  if (onlyCredit) return { role: "other" };
  if (!debit) return { role: "other" };

  // Title companies print the discount they gave on a policy: that is not points.
  if (/\bpoints?\b|discount|% of loan amount|buy[- ]?down/.test(d) && !/title (insurance|policy)|\bpolicy\b|\bcoverage\b/.test(d)) return { role: "points" };
  if (/\b(hoa|association)\b.*transfer|transfer.*\b(hoa|association)\b/.test(d)) return { role: "fee", key: "hoaTransferFee" };
  // An association's "Admin Fee" or "Processing Fee" is not the lender's.
  if (/^(hoa|homeowners'? association|association)\b/.test(s.trim())) return /transfer/.test(d) ? { role: "fee", key: "hoaTransferFee" } : { role: "fee", sec: isRefi ? "C" : "H" };
  const keys = feeMetaFor(isRefi ? "refi" : "purchase").map((m) => m.key);
  // Under a "Recording charges" heading escrow lists the documents by name
  // ("Deed", "Deed of Trust"): they are the Recording Fees row, added up.
  if (/record/.test(s) && !/service|e-?record|electronic/.test(d) && keys.includes("recordingFee")) return { role: "fee", key: "recordingFee" };
  for (const [re, key, ok] of ALIASES) {
    if (!re.test(d) || (ok && !ok(d, s))) continue;
    // A disclosure prints which section it is in: a standard row that sits in
    // another one is not it ("Processing Fee" under A stays in A).
    if (key && keys.includes(key) && (!printed || SECTION_OF[key] === printed)) return { role: "fee", key };
    break;
  }
  return { role: "fee", sec: customSection(d, s, isRefi) };
}

// ── What a payoff line pays off ─────────────────────────────────────────────

/** The name of a payoff in the review: who and what for, since "Payoff" alone says nothing. */
const payoffLabel = (d) => fitName(withoutAccount(withoutAmountNotes(String(d || "").replace(/\s+/g, " ").trim())));

const PAYOFF_THIRD = /\b(third|3rd)\b/;
const PAYOFF_SECOND = /\b(second|2nd|heloc|junior|subordinate)\b|home equity|(?<!credit )line of credit/;
const PAYOFF_DEBT = /\bcards?\b|revolving|\bacc(oun)?ts?\b|\bauto\b|\bcar\b|vehicle|student|personal loan|install?ment|collection|judge?ment|tax lien|consumer|unsecured|\bdebts?\b/;
const PAYOFF_FIRST = /\b(first|1st)\b/;
const PAYOFF_HOME = /mortgage|deed of trust|home loan/;
// Part of the payoff above it, not another loan.
const PAYOFF_PART = /interest|per diem|\bfees?\b|charge|reconvey|recording|principal|refund|escrow|impound|statement|demand|late|penalty/;

/**
 * How a refinance's payoffs split: { second, third, debts, heloc }; the first
 * mortgage is the rest of the total. For the screens that list each loan: the
 * total is always the statement's, whatever a line is called.
 */
export function payoffSplit(lines) {
  const of = (lines || []).filter((l) => l.role === "payoff");
  const out = { second: 0, third: 0, debts: 0, heloc: false };
  const net = (l) => cents(l.debit - l.credit);
  const homes = []; const unnamed = [];
  let last = null;
  of.forEach((l) => {
    const d = String(l.description || "").toLowerCase();
    const add = (k) => { out[k] = cents(out[k] + net(l)); last = k; };
    if (PAYOFF_THIRD.test(d)) add("third");
    else if (PAYOFF_SECOND.test(d)) { if (/heloc|line of credit|home equity/.test(d)) out.heloc = true; add("second"); }
    else if (PAYOFF_FIRST.test(d)) last = "first";
    else if (PAYOFF_DEBT.test(d)) add("debts");
    else if (PAYOFF_PART.test(d) && !(PAYOFF_HOME.test(d) && /pay-? ?off/.test(d))) { if (last && last !== "first") add(last); }
    else { (PAYOFF_HOME.test(d) ? homes : unnamed).push(l); last = "first"; }
  });
  const named = of.some((l) => PAYOFF_FIRST.test(String(l.description).toLowerCase()));
  // Two mortgages with no rank printed: the larger is the first.
  homes.sort((a, b) => net(b) - net(a));
  homes.slice(named ? 0 : 1).forEach((l, i) => { const k = i === 0 && !out.second ? "second" : "third"; out[k] = cents(out[k] + net(l)); });
  // A payoff to a company with nothing said about it: the first mortgage when
  // no line is one (the largest of them), else a debt.
  unnamed.sort((a, b) => net(b) - net(a));
  unnamed.slice(named || homes.length ? 0 : 1).forEach((l) => { out.debts = cents(out.debts + net(l)); });
  return out;
}

// ── The reading → a statement ───────────────────────────────────────────────

const DISCLOSURE_TOTAL = /^\s*(?:[a-k]\.\s*)?(?:sub)?totals?\b|^\s*(?:[a-k]\.\s*)?closing costs (?:paid|subtotals?|financed)|^\s*cash to close/i;

// The row that balances the two columns, when the reader copied it as a line:
// Old Republic prints it as "Proceeds Payable" / "Funds to Close" under "Funds
// Transferred". It is the answer, not a charge.
const isBalanceRow = (l) => {
  const d = String(l.description || "").trim().toLowerCase(); const s = String(l.section || "").toLowerCase();
  if (/^proceeds payable\b|^(balance )?due (to|from)\b/.test(d)) return true;
  return /funds transferred/.test(s) && /proceeds|funds (to|for|at) clos|refund|balance/.test(d);
};
const nameOf = (l) => String(l.description || "").toLowerCase().replace(/\s+to\s+(?!\d).*$/, "").replace(/[^a-z0-9]/g, "");

/**
 * A charge that looks like the seller's: the lines run over the printed total
 * of charges by exactly this one, and the same charge is printed again (or the
 * reader saw this amount in the seller's columns). Null unless one line fits
 * and the credits agree. Told in the review, never dropped without a click.
 */
function sellersLine(lines, sellers, { debit, credit, pDebit, pCredit }) {
  const over = pDebit === null ? 0 : cents(debit - pDebit);
  if (!(over > 0) || credit !== pCredit) return null;
  const fits = lines.filter((l) => l.role !== "price" && l.debit === over && !l.credit
    && (lines.some((o) => o !== l && nameOf(o) === nameOf(l)) || sellers.some((o) => (num(o.debit) || num(o.credit)) === over)));
  // The same charge twice over is one answer; two different charges are not.
  return fits.length && fits.every((l) => nameOf(l) === nameOf(fits[0])) ? fits[fits.length - 1].id : null;
}

/** The statement without one line, its totals and balance checked again. */
export function withoutLine(statement, id) {
  const lines = statement.lines.filter((l) => l.id !== id);
  const debit = sum(lines, (l) => l.debit); const credit = sum(lines, (l) => l.credit);
  const lineBalance = cents(debit - credit);
  const { printedDebit, printedCredit, dueOk } = statement;
  const balance = dueOk === null ? lineBalance : statement.balance;
  return {
    ...statement, lines, debit, credit, lineBalance, balance, sellerLine: null,
    sumsOk: printedDebit === null || printedCredit === null ? null : debit === printedDebit && credit === printedCredit,
    dueOk: dueOk === null ? null : balance === lineBalance,
  };
}

const isoDay = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? v : "");
/**
 * Is a Closing Disclosure an estimate? true, false (final) or null (not closed
 * yet). The form never says, so it is worked out and the reader's opinion is not
 * asked: a word stamped on it or in its title decides, then the dates. One
 * issued on or after the closing day, or whose money has already moved, is the
 * closing as it happened.
 */
export function disclosureEstimated(r, now = new Date()) {
  // A row's label is not a stamp: "Estimated Total Monthly Payment" is on every one.
  const mark = String(r?.disclosure_marked || "").trim().toLowerCase();
  if (mark && !/payment|escrow|tax|total|cash|loan terms|assessment/.test(mark)) {
    if (/estimate|prelim|draft|pro ?forma/.test(mark)) return true;
    if (/\bfinal\b|certified/.test(mark)) return false;
  }
  const closing = isoDay(r?.settlement_date);
  const funded = isoDay(r?.disbursement_date) || closing;
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  if (closing && isoDay(r?.date_issued) >= closing) return false;
  return funded && funded < today ? false : null;
}

/**
 * The scenario already holds this very statement (same document, closing day,
 * loan, price and balance, to the cent) and says whether it is final: that
 * status, { was, read }, stays unless the loan officer changes it. A second read
 * must never relabel a closed loan by itself. null when it is another statement,
 * or both agree.
 */
export function heldStatus(statement, feesFrom, settled, { isRefi = false } = {}) {
  const same = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.005;
  if (!statement || !feesFrom || !settled || typeof feesFrom.estimated !== "boolean" || !!settled.isRefi !== !!isRefi) return null;
  if (feesFrom.kind !== statement.kind || !statement.date || feesFrom.date !== statement.date) return null;
  if (!same(feesFrom.loan, statement.loan) || !same(settled.due, statement.balance) || (!isRefi && !same(feesFrom.price, statement.price))) return null;
  return feesFrom.estimated === statement.estimated ? null : { was: feesFrom.estimated, read: statement.estimated };
}

/**
 * The reader's answer → { statement } or { reason }.
 *   not_statement  not a settlement statement
 *   seller_only    only the seller's side
 *   unclear        no buyer lines could be read
 * `address` is the home on screen: addressMatch is false when the statement is
 * for another house number, null when either side has none.
 * sumsOk is true only when the lines add up to the statement's own printed
 * subtotals, to the cent: a dropped or misread line shows up there.
 * `balance` is what is due from the buyer (negative: due to them). dueOk says
 * whether the lines come to the printed balance, dueFlipped that the reader had
 * its direction backwards and it was put right. `sellerLine` is the id of a line
 * that looks like the seller's (sellersLine).
 */
export function statementFromReading(reading, address = "", { isRefi = false, now = new Date() } = {}) {
  const raw = reading && typeof reading === "object" ? reading : {};
  const loanEstimate = raw.kind === "loan_estimate";
  const r = loanEstimate ? { ...raw, kind: "closing_disclosure" } : raw;
  if (r.kind === "seller_only") return { reason: "seller_only" };
  if (r.kind !== "settlement_statement" && r.kind !== "closing_disclosure") return { reason: "not_statement" };
  const disclosure = r.kind === "closing_disclosure";
  const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? v : "");
  // A disclosure numbers its rows: "03 Underwriting Fee".
  const all = (Array.isArray(r.lines) ? r.lines : []).map((l) => (disclosure && l ? { ...l, description: String(l.description || "").replace(/^\s*\d{2}\s+(?=[A-Za-z(.\d])/, "") } : l));
  const sellers = all.filter((l) => l?.side === "seller");
  const copied = all.filter((l) => l && l.side !== "seller" && !isBalanceRow(l));
  const rows = all.filter((l) => l && l.side !== "seller" && isBalanceRow(l));
  // Page 3's rows, less the ones already copied among the charges.
  const left = [...copied];
  const summary = (disclosure && !isRefi && Array.isArray(r.summary_lines) ? r.summary_lines : [])
    .map((l) => ({ section: l?.section === "K" ? "K. Due from Borrower at Closing" : "L. Paid Already by or on Behalf of Borrower at Closing", description: String(l?.description || ""), [l?.section === "K" ? "debit" : "credit"]: l?.amount }))
    .filter((l) => {
      const role = classifyLine(l).role;
      const i = left.findIndex((o) => num(o.debit) === num(l.debit) && num(o.credit) === num(l.credit) && (nameOf(o) === nameOf(l) || classifyLine(o).role === role));
      if (i >= 0) left.splice(i, 1);
      return i < 0;
    });
  // A refinance's payoffs, the same way. A purchase has none: a stray row the
  // reader copied off page 3 would otherwise become a "Debts paid at closing"
  // debit that "Use the statement's" writes into cash to close.
  const table = (Array.isArray(r.payoff_lines) ? r.payoff_lines : []).filter((l) => l && Number(l.amount) && !DISCLOSURE_TOTAL.test(String(l.description || "")));
  const payoffs = (disclosure && isRefi ? table : [])
    .map((l) => ({ section: "Payoffs and Payments", description: String(l.description || "").replace(/^\s*\d{2}\s+(?=[A-Za-z(])/, "") || "Payoff", [l.amount > 0 ? "debit" : "credit"]: Math.abs(l.amount) }))
    .filter((l) => {
      const role = classifyLine(l, { isRefi }).role;
      const i = left.findIndex((o) => cents(num(o.debit) - num(o.credit)) === cents(num(l.debit) - num(l.credit)) && (nameOf(o) === nameOf(l) || classifyLine(o, { isRefi }).role === role));
      if (i >= 0) left.splice(i, 1);
      return i < 0;
    });
  const read = [...copied, ...summary, ...payoffs];
  const rowDue = rows.length ? cents(sum(rows, (l) => num(l.credit)) - sum(rows, (l) => num(l.debit))) : null;
  // A printed zero balance is one 0 beside a null. Two zeros are the reader
  // filling the shape (the schema says null, but "required" plus number
  // invites 0): not printed, so the lines decide and nothing reads as a
  // balance that does not agree.
  const zero = (v) => v != null && num(v) === 0;
  const printed = num(r.due_from_buyer) || num(r.due_to_buyer) ? cents(num(r.due_from_buyer) - num(r.due_to_buyer))
    : rowDue ?? ((zero(r.due_from_buyer) && r.due_to_buyer == null) || (zero(r.due_to_buyer) && r.due_from_buyer == null) ? 0 : null);
  // A disclosure prints the loan amount on page 1, away from the charges.
  const noLoan = disclosure && num(r.loan_amount) > 0 && !read.some((l) => num(l?.credit) && classifyLine(l, { isRefi }).role === "loan");
  // Its sale price too, when page 3 was not copied: the rest of that page then
  // shows up as a balance that does not agree. A statement's price line left
  // out by the reader goes back only when that is exactly what is missing.
  const net = () => cents(sum(read, (l) => (Number(l.debit) || 0)) - sum(read, (l) => (Number(l.credit) || 0)));
  const noPrice = !isRefi && num(r.sale_price) > 0 && !read.some((l) => num(l?.debit) && classifyLine(l).role === "price")
    && (disclosure || (printed !== null && cents(net() + num(r.sale_price)) === printed));
  const lines = [...(noPrice ? [{ section: "Summary", description: "Sale Price of Property", debit: r.sale_price }] : []), ...(noLoan ? [{ section: "Loan", description: "Loan Amount", credit: r.loan_amount }] : []), ...read]
    // Its section totals are not charges of their own.
    .filter((l) => !(disclosure && DISCLOSURE_TOTAL.test(String(l?.description || ""))))
    .map((l) => {
      // A figure printed in parentheses is the other column's: (50.00) charged is 50.00 back.
      const back = (v) => (typeof v === "number" && v < 0 ? num(-v) : 0);
      return {
        section: String(l?.section || "").trim(), description: String(l?.description || "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 140),
        debit: cents(num(l?.debit) + back(l?.credit)), credit: cents(num(l?.credit) + back(l?.debit)), moved: back(l?.debit) > 0 || back(l?.credit) > 0,
      };
    })
    .filter((l) => l.description && (l.debit || l.credit))
    .map(({ moved, ...l }, i) => {
      const is = classifyLine(l, { isRefi });
      return { id: `l${i}`, ...l, ...(moved ? { moved } : {}), label: is.role === "proration" ? prorationLabel(l.description) : is.role === "payoff" ? payoffLabel(l.description) : cleanLabel(l.description), ...is };
    });
  if (!lines.some((l) => l.role === "fee" || l.role === "points")) return { reason: "unclear" };
  // Payoffs the paper prints and no line carries: the largest charge of a refinance was not read.
  const payoffUnread = isRefi && !lines.some((l) => l.role === "payoff" || (l.debit > 0 && /^payoffs and payments/i.test(l.section))) ? num(r.payoff_total) || num(sum(table, (l) => Number(l.amount))) : 0;
  // Premiums paid outside closing: never in a sum, only the year's insurance.
  const outside = [...(Array.isArray(r.insurance_paid_outside) ? r.insurance_paid_outside : []),
    ...read.filter((l) => !num(l?.debit) && !num(l?.credit) && pocOf(l?.description)).map((l) => ({ description: l.description, amount: pocOf(l.description) }))]
    .map((o) => ({ description: String(o?.description || "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 140), amount: num(o?.amount) }))
    .filter((o) => o.amount && isPolicy(o.description));
  // Under "New Loans" one line is the loan. Another credit there that never says
  // loan is something the lender gave back.
  const loans = lines.filter((l) => l.role === "loan");
  const main = loans.find((l) => l.credit === num(r.loan_amount)) || [...loans].sort((a, b) => b.credit - a.credit)[0];
  loans.forEach((l) => { if (l.unnamed && l !== main) Object.assign(l, { role: "credit", key: "lenderCredit" }); delete l.unnamed; });
  lines.forEach((l) => { if (l.key === "originatorComp" && /^broker$/i.test(l.label)) l.label = "Broker Fee"; });

  const debit = sum(lines, (l) => l.debit);
  const credit = sum(lines, (l) => l.credit);
  let pDebit = num(r.subtotal_debit) || null;
  let pCredit = num(r.subtotal_credit) || null;
  // Only the final totals are printed, balance included and so equal: the
  // balance comes off the side it was added to.
  if (printed && pDebit !== null && pDebit === pCredit) { if (printed > 0) pCredit = cents(pCredit - printed); else pDebit = cents(pDebit + printed); }
  const sumsOk = pDebit === null || pCredit === null ? null
    : (debit === pDebit && credit === pCredit) || (lines.some((l) => l.moved) && cents(debit - credit) === cents(pDebit - pCredit));
  // Which way the balance goes is arithmetic: charges past the credits are owed,
  // credits past the charges come back. The printed balance is the check. A
  // reading that has the amount right and the direction wrong is put right (a
  // real refund was once read as money owed); any other disagreement is shown.
  const lineBalance = cents(debit - credit);
  const dueFlipped = printed !== null && printed !== 0 && printed === -lineBalance;
  const balance = printed === null || dueFlipped ? lineBalance : printed;
  const dueOk = printed === null ? null : balance === lineBalance;
  const dueFrom = Math.max(0, balance);
  const dueTo = Math.max(0, -balance);
  const deposits = sum(lines.filter((l) => l.role === "deposit"), (l) => l.credit);
  const want = parseStreet(address);
  const got = parseStreet(r.property_address);
  return {
    statement: {
      kind: r.kind,
      // Whole dollars on every line is a Loan Estimate, whatever it was taken for.
      estimated: loanEstimate || (disclosure && lines.every((l) => cents(l.debit + l.credit) % 1 === 0)) ? true : disclosure ? disclosureEstimated(r, now) : typeof r.estimated === "boolean" ? r.estimated : null,
      // Issued before the closing day: a later one may have replaced it. The review says so.
      issuedEarly: disclosure && !loanEstimate && day(r.date_issued) && day(r.settlement_date) && r.date_issued < r.settlement_date ? r.date_issued : "",
      address: String(r.property_address || "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 160),
      // A refinance is signed days before the money moves. Interest and the
      // first payment run from the day it funds.
      date: (disclosure && day(r.disbursement_date)) || day(r.settlement_date),
      price: num(r.sale_price) || sum(lines.filter((l) => l.role === "price"), (l) => l.debit) || 0,
      loan: num(r.loan_amount) || sum(lines.filter((l) => l.role === "loan"), (l) => l.credit) || 0,
      lines, outside, payoffUnread,
      debit, credit, printedDebit: pDebit, printedCredit: pCredit, sumsOk,
      dueFrom, dueTo, balance, lineBalance, dueOk, dueFlipped, deposits,
      sellerLine: sumsOk === false ? sellersLine(lines, sellers, { debit, credit, pDebit, pCredit }) : null,
      // Everything the buyer brings, deposits included.
      funds: cents(deposits + dueFrom - dueTo),
      addressMatch: want && got ? got.number === want.number : null,
      // What a disclosure says about the escrow account; null where it is silent.
      escrow: { account: yesNo(r.escrow_account), tax: yesNo(r.tax_in_escrow), ins: yesNo(r.insurance_in_escrow), monthly: disclosure ? num(r.monthly_taxes_insurance) || null : null },
    },
  };
}

// ── Lines → what changes ────────────────────────────────────────────────────

export const CREDIT_KEYS = ["sellerCredit", "lenderCredit", "realtorCredit"];
// Figures the Blueprint works out by itself unless the statement's are used.
const INFO_ROLES = ["price", "loan", "interest", "impound", "premium", "mi", "taxInstallment", "transferTax", "commission", "payoff", "deposit"];
const FINANCED_FEE_LOANS = ["FHA", "VA", "USDA"];

const sameName = (a, b) => String(a).toLowerCase().replace(/[^a-z0-9]/g, "") === String(b).toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The lines the loan officer kept → a plan.
 *   picks[id] = { use: false } leaves a line out; { key } or { sec } moves it.
 *   hoa: the scenario's HOA dues (an HOA transfer fee has a row only then).
 * Lines sharing a built-in row are added together; the row takes the
 * statement's name only when one line fills it.
 */
/** Sections A and B: the lender's own fees and the services it orders. */
const LENDER_SECTIONS = ["A", "B"];
const SECTION_OF = Object.fromEntries(FEE_META.map((m) => [m.key, m.section]));
/** The section a built-in fee row sits in. */
export const sectionOfKey = (key) => SECTION_OF[key] || null;
export const isLenderKey = (key) => LENDER_SECTIONS.includes(SECTION_OF[key]);
const lenderRow = (f) => LENDER_SECTIONS.includes(f?.section);

/** Is this line a lender fee (A, B or points) as it is mapped now? */
export function isLenderLine(line, pick = {}) {
  if (line.role === "points") return true;
  if (line.role !== "fee") return false;
  const key = pick.key !== undefined ? pick.key : line.key;
  if (key) return isLenderKey(key);
  return LENDER_SECTIONS.includes(pick.sec !== undefined ? pick.sec : line.sec);
}

/**
 * `lender`: "keep" never takes a lender row (A, B), the points or the
 * origination fee off: a lender line the statement does list, or one the
 * review files under A or B, is still written. "replace" makes A and B the
 * statement's, so a row it does not list comes off. Left off, it is keep when
 * the statement as read lists no lender fee at all: escrow's first fee sheet
 * has only escrow's and title's own fees, and reading it must not wipe the
 * lender's (Chris 2026-12-22).
 *
 * `lock`: use the statement's own figures for what the Blueprint works out
 * (plan.settled). Left off, that is any document whose lines come to its own
 * printed balance (checksOut), final or not. It needs a whole statement (canLock): a purchase's
 * price or a refinance's new loan, never a bare fee sheet.
 *
 * `monthly`: { ins, tax, hoa } true or false, take the statement's monthly
 * insurance, tax or HOA dues for the payment. Dues the scenario already has at
 * another figure stay unless taken. Left off, yes on a statement in use that checks out. `monthlyNow` is what the scenario has; a figure already the same is
 * not offered.
 *
 * `balanceNow` is the current first mortgage's balance on a refinance and
 * `escrowNow` what is in the payment ({ tax, ins }); `balance` and `escrow`
 * true or false take the statement's. Left off, they follow `monthly`'s rule.
 */
export function buildPlan(statement, { isRefi = false, hoa = 0, picks = {}, lender, lock, loanType, monthly = {}, monthlyNow = {}, balance, balanceNow = null, escrow, escrowNow = null } = {}) {
  const type = isRefi ? "refi" : "purchase";
  const meta = feeMetaFor(type);
  const fees = {};
  const names = {};
  const count = {};
  const custom = [];
  const credits = {};
  const info = [];
  let points = null;
  let hoaTransferFee = null;
  const dues = statedHoa(statement);

  const lines = statement?.lines || [];
  // As read, before any line is moved in the review: filing a new fee under B
  // must not flip the answer.
  const hasLender = lines.some((l) => isLenderLine(l));
  const keepLender = lender === "keep" || (lender !== "replace" && !hasLender);
  // A fix and flip's loan is sized by its deal, never by the statement.
  const canLock = loanType !== "Fix & Flip" && (isRefi ? statement?.loan > 0 : statement?.price > 0);
  const locked = canLock && (typeof lock === "boolean" ? lock : checksOut(statement));
  // An FHA, VA or USDA fee is rolled into a purchase's loan. Anywhere else
  // mortgage insurance paid at closing is a charge with its own row in B.
  const financesFee = (l) => !isRefi && (loanType ? FINANCED_FEE_LOANS.includes(loanType) : /funding|guarantee|\bmip\b|up-?front/i.test(l.description));
  const own = isRefi ? "C" : "H";
  const takeHoa = dues.amount !== null && dues.amount !== cents(hoa || 0) && (typeof monthly.hoa === "boolean" ? monthly.hoa : !(hoa > 0) && locked && checksOut(statement));
  const hasHoa = hoa > 0 || takeHoa;

  lines.forEach((l) => {
    const p = picks[l.id] || {};
    if (p.use === false) return;
    const key = p.key !== undefined ? p.key : l.key;
    const sec = p.sec !== undefined ? p.sec : l.sec;
    if (l.role === "points") {
      const m = /(\d+(?:\.\d+)?)\s*%/.exec(l.description);
      const pct = m ? Number(m[1]) : null;
      const amt = cents((points?.amt || 0) + l.debit);
      const fits = pct !== null && !points && statement.loan > 0 && Math.abs(Math.round(statement.loan * pct) / 100 - l.debit) < (locked ? 0.005 : 0.011);
      points = { amt, pct: fits ? pct : null };
      return;
    }
    if (l.role === "credit") {
      const k = key || l.key;
      // A refinance only has a row for the lender's credit.
      if (isRefi && k !== "lenderCredit") custom.push({ section: "CR", label: l.label, amount: l.credit });
      else if (CREDIT_KEYS.includes(k)) credits[k] = cents((credits[k] || 0) + l.credit);
      return;
    }
    if (l.role === "other") {
      const net = cents(l.credit - l.debit);
      if (net > 0) custom.push({ section: "CR", label: l.label, amount: net });
      return;
    }
    if (l.role === "mi" && locked && !financesFee(l)) { custom.push({ section: "B", label: l.label, amount: cents(l.debit - l.credit), part: "mi" }); return; }
    // A tax proration is money between buyer and seller at closing: a credit
    // row when it comes back to the buyer, a row under H when the buyer owes
    // it (Chris 2026-12-22). Never left as a figure the Blueprint works out.
    if (l.role === "proration") {
      const net = cents(l.credit - l.debit);
      const label = prorationLabel(l.description || l.label);
      if (net > 0) custom.push({ section: "CR", label, amount: net, proration: true });
      else if (net < 0) custom.push({ section: own, label, amount: -net, proration: true });
      return;
    }
    if (l.role !== "fee") { if (INFO_ROLES.includes(l.role)) info.push({ id: l.id, role: l.role, label: l.label, amount: cents(l.debit - l.credit) }); return; }
    if (key === "hoaTransferFee") {
      if (hasHoa && !isRefi) hoaTransferFee = cents((hoaTransferFee || 0) + l.debit);
      else custom.push({ section: own, label: l.label, amount: l.debit });
      return;
    }
    if (key && meta.some((m) => m.key === key)) {
      fees[key] = cents((fees[key] || 0) + l.debit);
      count[key] = (count[key] || 0) + 1;
      // One document's own name ("Deed", "Affordable Housing Fee") is not the row's.
      names[key] = key === "recordingFee" && !/record/i.test(l.label) ? "" : l.label;
      return;
    }
    // A row of its own takes the statement's name, or the one typed in the review.
    custom.push({ section: sec || (own), label: String(p.name || "").trim().slice(0, 60) || l.label, amount: l.debit });
  });

  const labels = {};
  Object.keys(fees).forEach((k) => { if (count[k] === 1 && names[k] && !sameName(names[k], LABELS[k])) labels[k] = names[k]; });
  // A built-in row the statement does not list comes off the sheet: never a
  // lender row while the lender's fees are being kept.
  const hidden = meta.filter((m) => !m.keep && fees[m.key] === undefined && !(keepLender && LENDER_SECTIONS.includes(m.section))).map((m) => m.key);
  const feeTotal = cents(Object.values(fees).reduce((t, v) => t + v, 0) + custom.reduce((t, f) => t + (f.section === "CR" || f.proration ? 0 : f.amount), 0) + (points?.amt || 0) + (hoaTransferFee || 0));
  const plan = { type, fees, labels, custom, hidden, points, credits, hoaTransferFee, info, feeTotal, keepLender, hasLender, canLock: !!canLock, lock: !!locked };
  plan.settled = locked ? settledFrom(statement, plan, { isRefi, picks, loanType, financesFee }) : null;
  const stated = statedMonthly(statement);
  // Insurance is kept by the year: a printed premium is compared with the year's figure, a few cents aside.
  const already = (k) => typeof monthlyNow[k] === "number" && (k === "ins" && stated.insurance.year ? Math.abs(monthlyNow.ins * 12 - stated.insurance.year) < 0.065 : cents(monthlyNow[k]) === stated[k]);
  plan.insApart = stated.apartOnly;
  plan.monthly = ["ins", "tax"].filter((k) => stated[k] !== null && !already(k))
    .map((k) => ({ key: k, amount: stated[k], use: typeof monthly[k] === "boolean" ? monthly[k] : locked && checksOut(statement), ...(stated.parts[k].length > 1 ? { of: stated.parts[k] } : {}), ...(k === "ins" ? stated.insurance : {}) }));
  if (dues.amount !== null && dues.amount !== cents(hoa || 0)) plan.monthly.push({ key: "hoa", amount: dues.amount, use: takeHoa, ...(dues.parts.length > 1 ? { of: dues.parts } : {}), ...(dues.how === "split" ? { split: true } : {}) });
  // Dues are charged and the monthly figure is not printed: the review says so.
  plan.hoaUnclear = dues.seen && dues.amount === null;
  const pick = (v) => (typeof v === "boolean" ? v : checksOut(statement));
  const old = plan.settled && balanceNow !== null ? balanceOffer(plan.settled, balanceNow) : null;
  plan.balance = old && { ...old, use: old.blank || pick(balance) };
  const esc = plan.settled && escrowNow ? escrowOffer(statement, plan.settled, escrowNow, loanType) : null;
  plan.escrow = esc && { ...esc, use: pick(escrow) };
  return plan;
}

/**
 * The current loan's balance beside what the statement paid off, or null when
 * they are the same loan. A payoff runs a little over the balance (up to two
 * months of interest, a few fees) and a balance typed months ago runs a little
 * over the payoff, so a gap is only a gap past 3% of the payoff and $2,000.
 * No balance on the scenario (`blank`): the payoff fills it, and the review says so.
 */
export function balanceOffer(settled, now) {
  if (!settled?.isRefi) return null;
  const payoff = firstPayoff(settled);
  if (!(now > 0)) return payoff > 0 ? { now: 0, payoff, blank: true } : null;
  return payoff > 0 && Math.abs(payoff - now) > Math.max(2000, payoff * 0.03) ? { now: cents(now), payoff } : null;
}

/**
 * Whether tax and insurance are in the new payment, by the document: what a
 * disclosure says outright, else its impound lines. { tax, ins, was, lines } or
 * null when it says nothing or nothing would change. An item it does not
 * settle stays as it is. FHA and VA always escrow in the Blueprint.
 */
export function escrowOffer(statement, settled, now, loanType) {
  if (["FHA", "VA"].includes(programOf(loanType)) || loanType === "HELOC") return null;
  const said = statement?.escrow || {};
  const lines = (statement?.lines || []).filter((l) => l.role === "impound" && l.debit > l.credit && !/aggregate/i.test(l.description));
  const isMi = (d) => /mortgage insurance|\bmip\b|\bpmi\b/.test(d);
  const is = { tax: propTax, ins: (d) => !isMi(d) && /insurance|hazard/.test(d) };
  const of = lines.map((l) => l.description.toLowerCase()).filter((d) => !isMi(d));
  // One line for the whole account, with nothing said about what is in it.
  const lump = of.some((d) => !is.tax(d) && !is.ins(d));
  // Escrow's own fee sheet lists no lender charges: it is silent, not zero.
  const none = said.account === false || (said.account === null || said.account === undefined ? !of.length && settled.impounds !== null : false);
  const want = (k) => {
    if (typeof said[k] === "boolean") return said[k];
    if (of.some(is[k]) || lump || (said.account === true && !of.length)) return true;
    return none ? false : !!now[k];
  };
  const tax = want("tax"); let ins = want("ins");
  // A purchase has insurance in the payment only along with the tax.
  if (!settled.isRefi && !tax) ins = false;
  return tax === !!now.tax && ins === !!now.ins ? null : { tax, ins, was: { tax: !!now.tax, ins: !!now.ins }, lines: of.length > 0 };
}

/** The scenario fields behind an escrow offer that was taken. */
export function escrowFields(plan) {
  if (!plan.escrow?.use) return {};
  const { tax, ins } = plan.escrow;
  return plan.type === "refi" ? { refiNewEscrowTax: tax, refiNewEscrowIns: ins } : { includeEscrow: tax, escrowInsWaived: tax && !ins };
}

/** A disclosure's one monthly total when it does not print the split: told, never divided up. */
export function unsplitMonthly(statement) {
  const total = statement?.escrow?.monthly || 0;
  const { ins, tax } = statedMonthly(statement);
  return total > 0 && (ins === null || tax === null) ? total : null;
}

/** A final statement takes over by itself only when its lines add up: one that was misread starts on "Keep mine". */
export const addsUp = (s) => isFinal(s) && s.dueOk !== false && s.sumsOk !== false && !s.payoffUnread;
export const isFinal = (s) => (s?.kind === "settlement_statement" || s?.kind === "closing_disclosure") && s.estimated === false;
/**
 * Are the document's figures used unless the loan officer says otherwise? A
 * final one's that adds up. An estimate's too (2026-12-24), but it has to prove
 * itself: its lines come to the balance it prints, and the lender's fees are on
 * it (escrow's first fee sheet is not the whole closing). It stays marked an
 * estimate. A Loan Estimate prints whole dollars only, and is never taken.
 */
export const checksOut = (s) => !s?.payoffUnread && (isFinal(s) ? addsUp(s) : s?.dueOk === true && s.sumsOk !== false && (s.lines || []).some((l) => isLenderLine(l))
  && (s.kind !== "closing_disclosure" || s.lines.some((l) => cents(l.debit + l.credit) % 1 !== 0)));

/**
 * Was the payoff of the current loan missed on a refinance? { amount }, what the
 * paper prints as paid off (0 = not known), or null. With nothing printed, only
 * when the lines do not add up and the scenario has a loan to pay off (its
 * balance, or the payoff of a statement it already holds).
 */
export function payoffMissed(statement, { isRefi = false, balance = 0, settled = null } = {}) {
  if (!isRefi || !statement || (statement.lines || []).some((l) => l.role === "payoff")) return null;
  if (statement.payoffUnread > 0) return { amount: statement.payoffUnread };
  const off = statement.dueOk === false || statement.sumsOk === false;
  return off && (Number(balance) > 0 || (settled?.isRefi === true && settled.payoffs > 0)) ? { amount: 0 } : null;
}

/** The day prepaid interest starts when it is before the closing date: a lender's money can go out days ahead. "" otherwise. */
export function interestEarly(statement) {
  const m = statement?.date && (statement.lines || []).filter((l) => l.role === "interest").map((l) => /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(l.description)).find(Boolean);
  if (!m) return "";
  const iso = `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return iso < statement.date ? iso : "";
}

// ── The monthly insurance and tax ───────────────────────────────────────────
// The impound lines say what the servicer collects each month ("3 mo @
// $210.00/mo"). The payment has to read the same after a final statement.

const MONTHS = /(\d+(?:\.\d+)?)\s*(?:months?\b|mos?\b|mo\(s\))/i;
const RATE = /\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(?:\/|\bper\b)\s*mo/i;
const AT_RATE = /(?:@|\bat\b)\s*\$\s*(\d[\d,]*(?:\.\d+)?)(?!\s*(?:\/|\bper\b)\s*(?:day|semi|year|yr|annum))/i;

/** One impound line's monthly amount, or null unless it is printed (and agrees) or divides to the cent. */
export function monthlyOf(line) {
  const total = Math.round((line.debit - line.credit) * 100);
  if (!(total > 0)) return null;
  const d = String(line.description || "");
  const n = Number(MONTHS.exec(d)?.[1]) || 0;
  const printed = (RATE.exec(d) || (n ? AT_RATE.exec(d) : null))?.[1];
  if (printed) {
    const each = Math.round(Number(printed.replace(/,/g, "")) * 100);
    if (!(each > 0)) return null;
    return (n ? Math.round(each * n) === total : total % each === 0) ? each / 100 : null;
  }
  return Number.isInteger(n) && n > 0 && total % n === 0 ? total / n / 100 : null;
}

// A policy of its own: never the homeowner's premium, even when it is the only one printed.
const APART = /flood|earthquake|\bwind(storm)?\b|\bhail\b|hurricane|named storm|\bhoa\b|association|\bmaster\b/i;
const isPolicy = (d) => HOME_INS.test(String(d).toLowerCase()) && !/title|disclos|mortgage insurance/i.test(d);
const POC = /\$\s*(\d[\d,]*(?:\.\d+)?)\s*\(?\s*(?:p\.?\s?o\.?\s?c\b|paid (?:outside|before|prior))|(?:\bp\.?\s?o\.?\s?c\b\.?|outside (?:of )?closing)\)?[^$\d]{0,20}\$\s*(\d[\d,]*(?:\.\d+)?)/i;
/** "$405.00 paid outside closing" inside a description: 405, else 0. */
const pocOf = (d) => { const m = POC.exec(String(d || "")); return m ? num(Number((m[1] || m[2]).replace(/,/g, ""))) : 0; };
// A premium that does not print its months is the year's when it is this close to the impound line, a month.
const INS_GAP = 3;

/** The year's premium off the premium lines and what was paid outside closing, or null. Two policies add up; one for part of a year, or part of a premium, leaves it unknown. */
function yearlyPremium(lines, outside) {
  const paid = lines.map((l) => { const poc = pocOf(l.description), at = cents(l.debit - l.credit); return { description: l.description, at, poc, total: poc && poc !== at ? cents(at + poc) : at }; });
  // The same premium copied in both places is one premium.
  const extra = outside.filter((o) => !paid.some((p) => [p.at, p.poc, p.total].includes(o.amount))).map((o) => ({ description: o.description, total: o.amount, poc: o.amount }));
  const all = [...paid, ...extra];
  const whole = (p) => { const m = Number(MONTHS.exec(p.description)?.[1]) || 12; return p.total > 0 && m === 12 && !/balance|remaining|partial|install?ment|down ?payment/i.test(p.description); };
  const said = all.every((p) => Number(MONTHS.exec(p.description)?.[1]) === 12);
  return all.length && all.every(whole) ? { said, year: sum(all, (p) => p.total), parts: all.map((p) => p.total), outside: sum(all, (p) => p.poc || 0) } : null;
}

/**
 * { ins, tax } a month, and the figures behind each in `parts`. Tax comes off
 * the impound lines alone. Insurance is a twelfth of the year's premium, paid at
 * closing or outside it (2026-12-26: it is the bill; an impound month is often a
 * few cents or dollars off it), else its impound line. A premium far off the
 * impound line that does not print its twelve months may be part of a bill: the
 * impound line's is used then and both are shown. Two policies (a homeowner's
 * and a fire one) add up; flood, wind and hail, earthquake and an association's
 * policy are never the homeowner's premium, alone or not. A line that
 * does not say leaves its figure null: never a guess.
 *   insurance: { from: "premium", year, outside?, held? } when the premium gave
 *     it (`held` = the impound line's month when that differs), { other: { month,
 *     year } } when the impound line's is used over a premium, and `apart` when a
 *     policy of its own was left out. `apartOnly`: no other policy is printed.
 */
export function statedMonthly(statement) {
  const lines = (statement?.lines || []).filter((l) => l.role === "impound" && !/aggregate/i.test(l.description));
  const isMi = (d) => /mortgage insurance|\bmip\b|\bpmi\b/i.test(d);
  const add = (list) => {
    const each = list.map((l) => (/premium|annual|yearly/i.test(l.description) && !(Number(MONTHS.exec(l.description)?.[1]) < 12) ? null : monthlyOf(l)));
    return each.length && !each.includes(null) ? each : [];
  };
  const total = (l) => (l.length ? cents(l.reduce((t, v) => t + v, 0)) : null);
  const held = lines.filter((l) => !isMi(l.description) && /insurance|hazard/i.test(l.description));
  const premiums = (statement?.lines || []).filter((l) => l.role === "premium");
  const outside = statement?.outside || [];
  const policies = [...held, ...premiums, ...outside];
  const main = (l) => !APART.test(l.description);
  const parts = { ins: add(held.filter(main)), tax: add(lines.filter((l) => propTax(l.description.toLowerCase()))) };
  let ins = total(parts.ins);
  const paid = yearlyPremium(premiums.filter(main), outside.filter(main));
  const month = paid ? cents(paid.year / 12) : null;
  const insurance = {};
  if (paid && ins !== null && !paid.said && Math.abs(ins - month) > INS_GAP) insurance.other = { month, year: paid.year };
  else if (paid && paid.year !== cents((ins ?? 0) * 12)) {
    Object.assign(insurance, { from: "premium", year: paid.year }, paid.outside ? { outside: paid.outside } : {}, ins !== null && ins !== month ? { held: ins } : {});
    ins = month;
    parts.ins = paid.parts.length > 1 ? paid.parts : [];
  }
  if (ins !== null && !policies.every(main)) insurance.apart = true;
  return { ins, tax: total(parts.tax), parts, insurance, apartOnly: policies.length > 0 && !policies.some(main) };
}

/**
 * The scenario fields behind the plan's ticked monthly figures. Insurance is
 * kept by the year. A refinance keeps its tax bill by the year; a purchase
 * works its tax out as a rate on the price plus the fixed assessments, so the
 * assessments stay and the rate is set to come to the statement's figure.
 */
export function monthlyFields(plan, current = {}, { exemption = 0, price } = {}) {
  const out = {};
  const refi = plan.type === "refi";
  (plan.monthly || []).filter((m) => m.use).forEach(({ key, amount, year: printed }) => {
    if (key === "hoa") { out.hoa = amount; return; }
    const year = printed || cents(amount * 12);
    if (key === "ins") Object.assign(out, { annualIns: year, annualInsAuto: false }, refi ? { refiAnnualIns: year } : {});
    else if (refi) Object.assign(out, { refiAnnualTax: year, refiTaxAssessedMode: false });
    else {
      const taxable = Math.max(0, (price ?? plan.settled?.price ?? (Number(current.salesPrice) || 0)) - exemption);
      if (!taxable) return;
      const had = Number(current.fixedAssessments) || 0;
      const fixed = had < year ? had : 0;
      const exact = ((year - fixed) / taxable) * 100;
      // As few decimals as come to the statement's figure, to the cent.
      const pct = [4, 5, 6, 7, 8].map((n) => Number(exact.toFixed(n))).find((r) => cents((taxable * r / 100 + fixed) / 12) === amount) ?? exact;
      Object.assign(out, { taxBaseRateOverride: pct, taxRateLocked: false, fixedAssessments: fixed, fixedAssessmentsAuto: false });
    }
  });
  return out;
}

// ── The statement's own figures (`settled`) ─────────────────────────────────

/** Every part of a borrower's column, in the order it is shown. */
export const PARTS = [
  ["price", "Sale price"], ["loan", "New loan"], ["mi", "Financed mortgage insurance or funding fee"], ["payoffs", "Payoffs"],
  ["points", "Points"], ["A", "Section A fees"], ["B", "Section B fees"], ["C", "Section C fees"], ["E", "Recording and government fees"], ["H", "Section H fees"],
  ["transferTax", "Transfer tax"], ["commission", "Buyer's agent commission"],
  ["interest", "Prepaid interest"], ["premium", "Insurance premium"], ["taxInstallment", "Property tax paid at closing"], ["impounds", "Impounds"],
  ["credits", "Credits"], ["funds", "Funds received"],
];
export const partName = (key) => (PARTS.find(([k]) => k === key) || [])[1] || key;
const LENDER_PARTS = ["points", "A", "B", "interest", "premium", "impounds"];
const ROLE_PART = { price: "price", loan: "loan", deposit: "funds", interest: "interest", impound: "impounds", premium: "premium", taxInstallment: "taxInstallment", transferTax: "transferTax", commission: "commission", payoff: "payoffs", points: "points", credit: "credits", other: "credits" };

/** The part of the column a line belongs to, as it is mapped now. */
export function partOf(line, { isRefi = false, pick = {}, financed = true } = {}) {
  if (line.role === "proration") return line.credit > line.debit ? "credits" : isRefi ? "C" : "H";
  if (line.role === "mi") return financed ? "mi" : "B";
  if (line.role !== "fee") return ROLE_PART[line.role] || "credits";
  const key = pick.key !== undefined ? pick.key : line.key;
  const sec = pick.sec !== undefined ? pick.sec : line.sec;
  if (key === "hoaTransferFee") return isRefi ? "C" : "H";
  return SECTION_OF[key] || sec || (isRefi ? "C" : "H");
}

function settledFrom(statement, plan, { isRefi, picks, loanType, financesFee }) {
  const parts = Object.fromEntries(PARTS.map(([k]) => [k, 0]));
  const seen = new Set();
  let countyTax = 0;
  statement.lines.forEach((l) => {
    const k = partOf(l, { isRefi, pick: picks[l.id], financed: financesFee(l) });
    seen.add(k);
    parts[k] = cents(parts[k] + l.debit - l.credit);
    if (k === "transferTax" && !/city/i.test(l.description)) countyTax = cents(countyTax + l.debit - l.credit);
  });
  // With no lender fee on it, a statement is silent about the lender's side, not zero.
  const silent = plan.hasLender ? [] : LENDER_PARTS.filter((k) => !seen.has(k));
  const at = (k) => (silent.includes(k) ? null : parts[k]);
  const total = -parts.loan || statement.loan || 0;
  const loan = statement.loan > 0 && statement.loan <= total ? statement.loan : total;
  const split = isRefi ? payoffSplit(statement.lines) : { second: 0, third: 0, debts: 0 };
  return {
    ...UNSTAMPED,
    isRefi, estimated: statement.estimated, date: statement.date || "", loanType: programOf(loanType),
    price: isRefi ? 0 : parts.price || statement.price, loan, loan2: cents(total - loan), financed: parts.mi,
    interest: at("interest"), premium: at("premium"), impounds: at("impounds"), taxInstallment: parts.taxInstallment,
    transferCity: cents(parts.transferTax - countyTax), transferCounty: countyTax, commission: parts.commission,
    payoffs: parts.payoffs, payoff2: split.second, payoff3: split.third, payoffDebts: split.debts, funds: cents(0 - parts.funds), due: statement.balance,
    parts: Object.fromEntries(PARTS.map(([k]) => [k, at(k)])),
  };
}

// The programs a lock may name. Anything else is saved as "", so no free text can.
const PROGRAMS = ["Conventional", "Jumbo", "FHA", "VA", "USDA", "Non-QM", "DSCR", "Fix & Flip", "Asset Qualifier", "HELOC", "All In One"];
const VA_USES = ["First Use", "Subsequent", "Disabled"];
const programOf = (v) => { const s = /^VA\b/.test(String(v || "")) ? "VA" : String(v || ""); return PROGRAMS.includes(s) ? s : ""; };
// Conventional turns to Jumbo by itself at the county limit: the same loan here.
const family = (v) => { const p = programOf(v); return p === "Jumbo" ? "Conventional" : p; };

/**
 * What the scenario would pay off by its own figures: debts marked paid at
 * escrow and, on a refinance, the old loans. One total, so a guest's copy with
 * its debts folded into one unnamed line still reads the same.
 */
export function paidByScenario(s) {
  const n = (v) => Number(v) || 0;
  const debts = s.debtFree || !Array.isArray(s.debts) ? 0
    : s.debts.filter((d) => d && d.payoff === "Yes - at Escrow").reduce((t, d) => t + (n(d.payoffAmount) || n(d.balance)), 0);
  if (!s.isRefi) return cents(debts);
  const second = s.refiSecondLien ? (s.refiSecondPlan === "sub" ? 0 : n(s.refiSecondBalance)) : 0;
  const third = s.refiSecondLien && s.refiThirdLien ? (s.refiThirdPlan === "sub" ? 0 : n(s.refiThirdBalance)) : 0;
  return cents(debts + n(s.refiCurrentBalance) + (s.refiHasStatement === false ? n(s.refiOriginalAmount) : 0) + n(s.refiPayoffFees) + second + third);
}

const vaFeeOf = (s) => (programOf(s.loanType) === "VA" && s.vaFundingFeeLocked === false && Number(s.vaFundingFeeOverride) > 0 ? Number(s.vaFundingFeeOverride) : 0);
const vaUseOf = (s) => (programOf(s.loanType) === "VA" && VA_USES.includes(s.vaUsage) ? s.vaUsage : "");

// What the scenario had when the statement was applied (null = not applied yet).
const UNSTAMPED = { rate: null, paid: null, vaFee: null, vaUsage: "" };
/** Note the rate, program and payoffs the figures were matched at. One already noted is left alone. */
export function stampSettled(settled, state) {
  if (!settled || settled.rate !== null) return settled;
  return { ...settled, rate: Number(state.rate) || 0, paid: paidByScenario(state), vaFee: vaFeeOf(state), vaUsage: vaUseOf(state), loanType: programOf(state.loanType) || settled.loanType };
}

const SETTLED_SUMS = ["loan2", "financed", "taxInstallment", "transferCity", "transferCounty", "commission", "payoffs", "payoff2", "payoff3", "payoffDebts", "funds", "due"];
/** A saved `settled`, or null when it is not one. Figures only: never a name. */
export function normalizeSettled(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const n = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const orNull = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const isRefi = raw.isRefi === true;
  if (typeof raw.due !== "number" || !(isRefi ? n(raw.loan) > 0 : n(raw.price) > 0)) return null;
  return {
    isRefi, estimated: typeof raw.estimated === "boolean" ? raw.estimated : null,
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || "")) ? raw.date : "", loanType: programOf(raw.loanType),
    rate: orNull(raw.rate), paid: orNull(raw.paid), vaFee: orNull(raw.vaFee), vaUsage: VA_USES.includes(raw.vaUsage) ? raw.vaUsage : "",
    price: n(raw.price), loan: n(raw.loan),
    ...Object.fromEntries(SETTLED_SUMS.map((k) => [k, n(raw[k])])),
    interest: orNull(raw.interest), premium: orNull(raw.premium), impounds: orNull(raw.impounds),
    parts: Object.fromEntries(PARTS.map(([k]) => [k, orNull(raw.parts?.[k])])),
  };
}

/** What a purchase borrows before the financed fee, second loan left out. */
export const settledBase = (s) => cents(s.loan - s.financed);
/** The down payment behind it. */
export const settledDown = (s) => cents(s.price - settledBase(s) - s.loan2);

/**
 * Why the statement's figures are not in use right now, or null when they are.
 * They describe one closing: the moment the scenario has another price, loan,
 * closing date, program, rate or payoff, every figure goes back to the
 * Blueprint's own math, and comes back if the change is undone. `state` is a
 * scenario's own fields, live or saved.
 */
export function settledOff(settled, state) {
  const { isRefi, salesPrice, downPct, refiNewLoanAmtOverride, closingYear, closingMonth, closingDay } = state;
  if (!settled) return "none";
  if (settled.isRefi !== !!isRefi) return "type";
  if (settled.isRefi) { if (Math.abs((Number(refiNewLoanAmtOverride) || 0) - settled.loan) >= 0.01) return "loan"; } else {
    if (Math.abs((Number(salesPrice) || 0) - settled.price) >= 0.005) return "price";
    if (Math.abs(salesPrice * (Number(downPct) || 0) / 100 - settledDown(settled)) >= 1) return "loan";
  }
  if (settled.loanType && family(settled.loanType) !== family(state.loanType)) return "loanType";
  if (settled.date) {
    const [y, m, d] = settled.date.split("-").map(Number);
    if (y !== Number(closingYear) || m !== Number(closingMonth) || d !== Number(closingDay)) return "date";
  }
  if (settled.rate === null) return null;
  if (Math.abs(settled.rate - (Number(state.rate) || 0)) >= 0.0005) return "rate";
  if (settled.vaUsage !== vaUseOf(state) || Math.abs((settled.vaFee || 0) - vaFeeOf(state)) >= 0.005) return "vaFee";
  if (Math.abs((settled.paid || 0) - paidByScenario(state)) >= 0.005) return "paid";
  return null;
}

/** The same totals Compare shows, straight off a matched statement; null when it is silent on some. */
export function settledTotals(s) {
  const p = s.parts;
  if (LENDER_PARTS.some((k) => p[k] === null)) return null;
  const add = (...ks) => cents(ks.reduce((t, k) => t + (p[k] || 0), 0));
  return {
    closingCosts: add("points", "A", "B", "C", "E", "H", "transferTax", "commission"), prepaids: add("interest", "premium", "taxInstallment", "impounds"),
    // Money already received counts like a deposit marked paid: what is left to bring.
    payoffs: s.payoffs, credits: cents(s.funds - (p.credits || 0)), cashToClose: s.due,
  };
}

/** The first mortgage's payoff on a refinance: what the other payoffs leave. */
export const firstPayoff = (s) => cents(s.payoffs - s.payoff2 - s.payoff3 - s.payoffDebts);

/**
 * The refinance fields a statement's payoffs fill: only a loan the scenario
 * does not have. A balance already there came off the servicer's statement and
 * runs the savings; the payoff (interest and fees on top) is not that figure,
 * so it is not written over it here. One too far off to be the same loan is
 * offered in the review instead (balanceOffer). The locked math shows the
 * payoff either way.
 */
export function payoffFields(s, current = {}, { heloc = false } = {}) {
  const n = (v) => Number(v) || 0;
  const out = {};
  if (!s?.isRefi) return out;
  const first = firstPayoff(s);
  const has = (current.refiHasStatement !== false && n(current.refiCurrentBalance) > 0) || n(current.refiOriginalAmount) > 0;
  // The printed payoff has its fees in it.
  if (first > 0 && !has) Object.assign(out, { refiHasStatement: true, refiCurrentBalance: first, refiPayoffFees: 0 });
  const second = current.refiSecondLien && n(current.refiSecondBalance) > 0;
  if (s.payoff2 > 0 && !second) Object.assign(out, { refiSecondLien: true, refiSecondKind: heloc ? "heloc" : "closed", refiSecondBalance: s.payoff2, refiSecondPlan: "payoff" });
  if (s.payoff3 > 0 && (second || s.payoff2 > 0) && !(current.refiThirdLien && n(current.refiThirdBalance) > 0)) Object.assign(out, { refiThirdLien: true, refiThirdBalance: s.payoff3, refiThirdPlan: "payoff" });
  if (current.refiPurpose === "Cash-Out") out.refiCashOut = Math.max(0, cents(-s.due));
  return out;
}

/** The scenario fields that put the statement's terms on screen. The payoffs are taken as they are now (restampPaid). */
export function settledTerms(s) {
  const [y, m, d] = (s.date || "").split("-").map(Number);
  return {
    ...(s.isRefi ? { refiNewLoanAmtOverride: s.loan } : { salesPrice: s.price, downPct: (settledDown(s) / s.price) * 100, loanLock: null }),
    ...(d ? { closingYear: y, closingMonth: m, closingDay: d } : {}),
    ...(s.rate !== null ? { rate: s.rate, rateCustom: true } : {}),
    ...(s.rate !== null && s.loanType ? { loanType: s.loanType } : {}),
    ...(s.rate !== null && s.loanType === "VA" ? { ...(s.vaUsage ? { vaUsage: s.vaUsage } : {}), vaFundingFeeLocked: !(s.vaFee > 0), vaFundingFeeOverride: s.vaFee || 0 } : {}),
  };
}
/** The debts changed and the statement's payoffs are wanted all the same. */
export const restampPaid = (settled, state) => ({ ...settled, paid: paidByScenario(state) });

/** A copy of a scenario is for trying another rate or program: it never carries the lock. */
export function withoutSettled(state) {
  if (!state || state.settled === undefined) return state;
  const { settled: _s, ...rest } = state;
  return rest;
}

/** The Blueprint's column in the same parts, off the closing math's own figures. */
export function blueprintParts(calc, { isRefi = false, salesPrice = 0 } = {}) {
  const transfer = calc.buyerCityTT + calc.buyerCountyTT;
  const financed = isRefi ? 0 : calc.fhaUp + calc.vaFundingFee + calc.usdaFee;
  const raw = {
    price: isRefi ? 0 : salesPrice, loan: isRefi ? -calc.refiNetNewLoan : -(salesPrice - calc.dp + financed), mi: financed,
    payoffs: isRefi ? calc.refiNetPayoff + calc.payoffAtClosing : calc.payoffAtClosing,
    points: calc.pointsCost, A: calc.origCharges - calc.pointsCost, B: calc.cannotShop, C: calc.canShop,
    E: calc.govCharges - transfer, H: calc.sectionH - calc.buyerCommAmt, transferTax: transfer, commission: calc.buyerCommAmt,
    interest: calc.prepaidInt, premium: calc.prepaidIns, taxInstallment: calc.totalPrepaids - calc.prepaidInt - calc.prepaidIns,
    impounds: calc.initialEscrow, credits: -(calc.totalCredits - (calc.emdCredit || 0)), funds: -((calc.emdCredit || 0) + (calc.fundsIn || 0)),
  };
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, cents(v || 0)]));
}

/**
 * Does the Blueprint come to the statement's balance? `diff` is how much more
 * cash the Blueprint asks for; `off` names the parts that differ.
 */
export function settledCheck(settled, calc, opts) {
  const mine = blueprintParts(calc, opts);
  const bottom = cents(calc.balanceDue);
  const off = PARTS.filter(([k]) => settled.parts[k] !== null && cents(mine[k] - settled.parts[k]) !== 0)
    .map(([key, name]) => ({ key, name, statement: settled.parts[key], blueprint: mine[key], diff: cents(mine[key] - settled.parts[key]) }));
  const diff = cents(bottom - settled.due);
  return { due: settled.due, bottom, diff, off, match: diff === 0 && !off.length };
}

// ── A plan → scenario fields ────────────────────────────────────────────────

/** Every scenario field a statement can write (what Undo puts back). */
export const PATCH_KEYS = [
  ...FEE_KEYS.filter((k) => k !== "discountAmt"), "discountAmt", "discountPts", "originatorPct", "appraisalPaid",
  "customFees", "hiddenFees", "feeLabels", "feesFrom", "hoaTransferFee", ...CREDIT_KEYS, "sellerCreditPct",
  "salesPrice", "downPct", "loanLock", "closingYear", "closingMonth", "closingDay", "refiNewLoanAmtOverride", "rateCustom", "settled",
  "annualIns", "annualInsAuto", "taxBaseRateOverride", "taxRateLocked", "fixedAssessments", "fixedAssessmentsAuto", "refiAnnualIns", "refiAnnualTax", "refiTaxAssessedMode",
  "hoa", "refiHasStatement", "refiCurrentBalance", "refiPayoffFees", "refiCashOut",
  "refiSecondLien", "refiSecondKind", "refiSecondBalance", "refiSecondPlan", "refiThirdLien", "refiThirdBalance", "refiThirdPlan",
  "includeEscrow", "escrowInsWaived", "refiNewEscrowTax", "refiNewEscrowIns",
  "subjectDebt", // not a field: the current mortgage's own row under Debts (subjectDebtAt)
];
/** What planPatch reads off the scenario: those, and two it never writes. */
export const CURRENT_KEYS = [...PATCH_KEYS, "refiPurpose", "refiOriginalAmount", "debts", "reos"];

/**
 * The current mortgage's row under Debts at another balance: { id, balance,
 * payoffAmount }, or null when there is no such row (subjectFirstRow) or it
 * has it already. The row alone, never the whole list: Undo must not put back
 * debts changed since. A payoff amount is only changed where one was entered.
 */
export function subjectDebtAt(balance, { debts = [], reos = [] } = {}) {
  const row = balance > 0 ? subjectFirstRow(debts, reos) : null;
  if (!row || (Number(row.balance) === balance && [0, balance].includes(Number(row.payoffAmount) || 0))) return null;
  return { id: row.id, balance, payoffAmount: Number(row.payoffAmount) > 0 ? balance : 0 };
}
/** What Undo puts back on that row. */
export const subjectDebtNow = (change, debts) => {
  const row = change && (debts || []).find((d) => d.id === change.id);
  return row ? { id: row.id, balance: row.balance, payoffAmount: row.payoffAmount } : undefined;
};
/** The list with that one row changed. */
export const withSubjectDebt = (debts, change) => (change && Array.isArray(debts) ? debts.map((d) => (d.id === change.id ? { ...d, balance: change.balance, payoffAmount: change.payoffAmount } : d)) : debts);

/**
 * The fields to write for a plan. `current` is the scenario as it is now: its
 * custom credit rows are kept, its custom fee rows are replaced. When the
 * statement's own figures are used (plan.settled) it is the whole column, so a
 * credit it does not show comes off too, and the price, loan and closing date
 * become the statement's. `exemption` is the homeowner's exemption the tax is
 * worked out after.
 */
export function planPatch(plan, statement, current = {}, { now = new Date(), idBase = Date.now(), exemption = 0 } = {}) {
  const out = {};
  const keep = !!plan.keepLender;
  const list = (v) => (Array.isArray(v) ? v : []);
  feeMetaFor(plan.type).forEach((m) => {
    if (m.key === "discountAmt") return;
    if (keep && LENDER_SECTIONS.includes(m.section) && plan.fees[m.key] === undefined) return;
    out[m.key] = plan.fees[m.key] ?? 0;
  });
  if (!keep || plan.fees.originatorComp !== undefined) out.originatorPct = null;
  // An appraisal in the statement's buyer column is being collected at closing.
  if (plan.fees.appraisalFee > 0) out.appraisalPaid = false;
  if (plan.points?.pct != null) { out.discountPts = plan.points.pct; out.discountAmt = null; }
  else if (plan.points || !keep) { out.discountPts = 0; out.discountAmt = plan.points?.amt || 0; }
  // Custom credit rows always stay; the lender's own rows stay while its fees are kept.
  // A kept lender row the statement names again is replaced, not doubled.
  const again = (f) => plan.custom.some((n) => n.section === f.section && sameName(n.label, f.label));
  // An earlier read's proration credit gives way to this statement's.
  const oldProration = (f) => plan.custom.some((n) => n.proration) && /proration|\d+\/\d+(\/\d+)? to \d+\/\d+|^(county|city|property) tax/i.test(f.label || "");
  const keptRows = list(current.customFees).filter((f) => (f?.section === "CR" && !plan.settled && !again(f) && !oldProration(f)) || (keep && lenderRow(f) && !again(f)));
  out.customFees = [...plan.custom.map((f, i) => ({ id: idBase + i, section: f.section, label: f.label, amount: f.amount })), ...keptRows];
  out.hiddenFees = keep ? [...plan.hidden, ...list(current.hiddenFees).filter((k) => isLenderKey(k) && plan.fees[k] === undefined)] : plan.hidden;
  out.feeLabels = keep
    ? { ...Object.fromEntries(Object.entries(current.feeLabels || {}).filter(([k]) => isLenderKey(k))), ...plan.labels }
    : plan.labels;
  if (plan.hoaTransferFee != null) out.hoaTransferFee = plan.hoaTransferFee;
  CREDIT_KEYS.forEach((k) => { if (plan.credits[k] != null) out[k] = plan.credits[k]; });
  if (plan.credits.sellerCredit != null) out.sellerCreditPct = null;
  if (plan.settled) {
    CREDIT_KEYS.forEach((k) => { out[k] = plan.credits[k] || 0; });
    out.sellerCreditPct = null;
    out.hoaTransferFee = plan.hoaTransferFee || 0;
    // The closed loan's rate stops following the market.
    Object.assign(out, settledTerms(plan.settled), { rateCustom: true }, payoffFields(plan.settled, current, { heloc: payoffSplit(statement.lines).heloc }),
      plan.balance?.use ? { refiHasStatement: true, refiCurrentBalance: plan.balance.payoff, refiPayoffFees: 0 } : {}, escrowFields(plan));
    // The same loan's row under Debts follows it.
    const row = out.refiCurrentBalance > 0 ? subjectDebtAt(out.refiCurrentBalance, current) : null;
    if (row) out.subjectDebt = row;
  }
  Object.assign(out, monthlyFields(plan, current, { exemption }));
  // Reading another statement always replaces the last one's figures.
  out.settled = plan.settled || null;
  out.feesFrom = {
    kind: statement.kind, estimated: statement.estimated, date: statement.date || "",
    loan: statement.loan || 0, price: statement.price || 0, at: now.toISOString(),
  };
  return out;
}

/** The label a built-in fee row shows: the statement's name when it gave one. */
export const feeLabel = (labels, key, fallback) => {
  const v = labels && typeof labels[key] === "string" ? labels[key].trim() : "";
  return v || fallback;
};

export function normalizeFeeLabels(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  FEE_KEYS.forEach((k) => { if (typeof raw[k] !== "string") return;
    // One saved before its parts were taken off (cleanLabel) is cleaned as it is read.
    const name = withoutParts(raw[k]).slice(0, 60);
    if (name && !(name !== raw[k].trim() && sameName(name, LABELS[k]))) out[k] = name;
  });
  return out;
}

export function normalizeFeesFrom(raw) {
  if (!raw || typeof raw !== "object" || !raw.at) return null;
  return {
    kind: raw.kind === "closing_disclosure" ? "closing_disclosure" : "settlement_statement",
    estimated: typeof raw.estimated === "boolean" ? raw.estimated : null,
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || "")) ? raw.date : "",
    loan: Number(raw.loan) > 0 ? Number(raw.loan) : 0, price: Number(raw.price) > 0 ? Number(raw.price) : 0, at: String(raw.at),
  };
}

export const usd = (v) => `$${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const usd0 = (v) => `$${Math.round(Number(v || 0)).toLocaleString("en-US")}`;
const mdy = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? `${Number(m[2])}/${Number(m[3])}/${m[1]}` : ""; };

/** "Final settlement statement" / "Estimated settlement statement" / "Closing Disclosure". */
export function statementName(s) {
  if (!s) return "";
  if (s.kind === "closing_disclosure") return "Closing Disclosure";
  return `${s.estimated === true ? "Estimated" : s.estimated === false ? "Final" : ""} settlement statement`.trim().replace(/^s/, "S");
}

/** "settled 11/24/2026" on a final statement only; anything else has not closed yet. */
export function statementDate(s) {
  if (!s?.date) return "";
  return `${s.estimated === true ? "estimated closing" : s.estimated === false && s.kind !== "closing_disclosure" ? "settled" : "closing"} ${mdy(s.date)}`;
}

/** The block kept on the Notes page: figures only, never a name. */
export function statementNoteText(statement, plan, now = new Date()) {
  const street = String(statement.address || "").split(",")[0].trim();
  return [
    `${statementName(statement)}${street ? `: ${street}` : ""}`,
    [statement.date && `${statement.estimated === true ? "Estimated closing date" : "Settlement date"} ${mdy(statement.date)}`, `read ${now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`].filter(Boolean).join(" · "),
    [statement.loan && `Loan ${usd0(statement.loan)}`, statement.price && `Price ${usd0(statement.price)}`].filter(Boolean).join(" · "),
    plan.keepLender && !plan.hasLender ? `Fees on the statement ${usd(plan.feeTotal)} (the lender's fees were left as they were)` : `Fees and points ${usd(plan.feeTotal)}`,
    statement.funds > 0 ? `Funds from the buyer, deposits included ${usd(statement.funds)}` : "",
    statement.balance ? `Balance due ${statement.balance > 0 ? "from" : "to"} the borrower ${usd(Math.abs(statement.balance))}` : "",
    plan.settled ? (plan.settled.estimated === false ? "The Blueprint uses this statement's own figures" : "The Blueprint uses this estimate's figures: escrow's final ones can still change") : "",
  ].filter(Boolean).join("\n");
}

// ── The same fees on every scenario ─────────────────────────────────────────
// The contract's fees are the same whatever the loan: escrow, title,
// recording, the lender's flat fees, the seller's credit, the earnest money.
// Points and the lender credit follow each scenario's own rate, so they never
// travel. An origination percent travels as a percent of each loan. `settled`
// (a final statement's own figures) is one scenario's closing: never copied.

export const SHARED_FEE_KEYS = [
  ...FEE_KEYS.filter((k) => k !== "discountAmt"), "originatorPct", "appraisalPaid",
  "customFees", "hiddenFees", "feeLabels", "feesFrom", "hoaTransferFee",
  "sellerCredit", "sellerCreditPct", "realtorCredit",
  "emd", "emdPct", "emdPaid", "emdLocked", "emdFlat", "buyerPaysComm", "buyerCommPct",
];

/** The shared fee fields of a scenario's state. */
export function sharedFees(state) {
  const out = {};
  SHARED_FEE_KEYS.forEach((k) => { if (state && state[k] !== undefined) out[k] = state[k]; });
  return out;
}

const canon = (v) => JSON.stringify(v, (k, x) => (k === "id" ? undefined : x));
/** One string for a scenario's shared fees: equal strings, equal fees. */
export const sharedFeesSig = (state) => canon(SHARED_FEE_KEYS.map((k) => state?.[k] ?? null));

/**
 * Another scenario's state with this one's fees laid over it. Returns the
 * same object when nothing would change. Only a purchase takes a purchase's
 * fees (a refinance has other rows and a tiered title schedule).
 */
export function withSharedFees(target, source, idBase = Date.now()) {
  if (!target || typeof target !== "object") return target;
  // A scenario matched to its own final statement keeps that statement's fees.
  if (normalizeSettled(target.settled)) return target;
  const shared = sharedFees(source);
  if (sharedFeesSig({ ...target, ...shared }) === sharedFeesSig(target) && target.feesShared === true) return target;
  const next = { ...target, ...shared, feesShared: true };
  if (Array.isArray(shared.customFees)) next.customFees = shared.customFees.map((f, i) => ({ ...f, id: idBase + i }));
  return next;
}
