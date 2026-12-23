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
// What a statement fills: the fee rows (sections A, B, C, E, H), their names,
// points, and the seller / lender / realtor credits. What it never fills:
// prepaid interest, impounds, prorations and the insurance premium, which the
// Blueprint works out from the closing date and the rate. Those are shown
// beside the Blueprint's own figure and left alone.
//
// Pinned in settlement.test.js to the fee lines of an ALTA buyer statement
// (settlement.sample.js; its address and transaction figures are made up).

import { FEE_META, FEE_KEYS, feeMetaFor } from "./feeDefaults.js";
import { parseStreet } from "./taxBill.js";

const money = { type: ["number", "null"] };

export const SETTLEMENT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["kind", "estimated", "property_address", "settlement_date", "sale_price", "loan_amount", "lines", "subtotal_debit", "subtotal_credit", "due_from_buyer", "due_to_buyer"],
  properties: {
    kind: { type: "string", enum: ["settlement_statement", "closing_disclosure", "seller_only", "not_a_statement"], description: "settlement_statement = an escrow or title company's settlement statement (ALTA, HUD-1, estimated or final closing statement) that has a buyer / borrower column. closing_disclosure = the lender's Closing Disclosure or a Loan Estimate. seller_only = a statement with only the seller's figures. not_a_statement = anything else." },
    estimated: { type: ["boolean", "null"], description: "true when the statement says Estimated or Preliminary, false when it says Final. null if it says neither." },
    property_address: { type: ["string", "null"], description: "The property's street address with city, state and ZIP, as printed" },
    settlement_date: { type: ["string", "null"], description: "Settlement or closing date as YYYY-MM-DD" },
    sale_price: money,
    loan_amount: { ...money, description: "The new loan's amount. On a statement with more than one new loan, the first lien." },
    lines: {
      type: "array",
      description: "Every line that has an amount in the BUYER / BORROWER column, in the order printed. A line with an amount only in the seller's column is left out.",
      items: {
        type: "object", additionalProperties: false, required: ["section", "description", "debit", "credit"],
        properties: {
          section: { type: "string", description: "The heading the line is printed under, e.g. Loan Charges, Impounds, Title Charges & Escrow / Settlement Charges. Empty when there is none." },
          description: { type: "string", description: "The line's name as printed, without the payee and without any person's name. A line printed on two rows (a title, then the detail under it) is the title row." },
          debit: { ...money, description: "Buyer / borrower debit (charge), dollars. null when the line has none." },
          credit: { ...money, description: "Buyer / borrower credit, dollars. null when the line has none." },
        },
      },
    },
    subtotal_debit: { ...money, description: "The buyer column's printed total of debits BEFORE the balancing 'due to / due from buyer' line (Subtotals). null if not printed." },
    subtotal_credit: { ...money, description: "The buyer column's printed total of credits before the balancing line. null if not printed." },
    due_from_buyer: { ...money, description: "Balance due from the buyer / borrower at closing (cash to close), if printed" },
    due_to_buyer: { ...money, description: "Balance due to the buyer / borrower (a refund), if printed" },
  },
};

const num = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0);
const cents = (v) => Math.round(v * 100) / 100;
const sum = (list, f) => cents(list.reduce((t, x) => t + f(x), 0));

// ── What a line is ──────────────────────────────────────────────────────────
// role: fee | points | credit | price | deposit | loan | interest | impound |
// premium | mi | proration | transferTax | commission | payoff | other
// A fee carries `key` (a built-in row) or `sec` (the section its own row goes
// in). A credit carries `key` (sellerCredit, lenderCredit, realtorCredit).

const LENDER_SEC = /loan|lender|origination/;
const TITLE_SEC = /title|escrow|settlement/;
const GOV_SEC = /government|recording|transfer|taxes and/;
// Third-party services a lender orders: section B when they have no row of their own.
const THIRD_PARTY = /apprais|credit|flood|tax service|mers|registration|inspect|verif|condo|hoa|survey|pest|certif/;

const ALIASES = [
  [/origination|broker fee|loan originator/, "originatorComp"],
  [/underwrit/, "underwritingFee"],
  [/process/, "processingFee"],
  [/admin/, "adminFee"],
  [/apprais/, "appraisalFee", (d) => !/re-?inspect|1004d|final inspect|review|desk|rush|second/.test(d)],
  [/credit report/, "creditReportFee"],
  [/flood/, "floodCertFee"],
  [/\bmers\b|electronic registration/, "mersFee"],
  [/tax service/, "taxServiceFee"],
  [/wire/, "lenderWireFee", (d, s) => LENDER_SEC.test(s)],
  [/endorse/, null],
  [/owner'?s?\b.*(policy|title)|eagle/, "ownersTitleIns"],
  [/(loan|lender'?s?|mortgagee)\b.*policy|lender'?s? title|lender'?s? coverage/, "titleInsurance"],
  [/home warranty|home protection/, "homeWarranty"],
  [/tie[- ]?in|new loan services?|loan service fee/, "loanTieInFee"],
  [/escrow fee|settlement fee|closing fee|settlement or closing|escrow ?\/ ?settlement/, "escrowFee"],
  [/notary|signing/, "notaryFee"],
  [/courier|messenger|overnight|fedex|express mail|delivery/, "courierFee"],
  [/environmental|\b8\.1\b/, "envProtectionLien"],
  [/\brecord/, "recordingFee", (d) => !/service|e-?record|electronic/.test(d)],
];

const LABELS = Object.fromEntries(FEE_META.map((m) => [m.key, m.label]));

/** The name to show for a line: as printed, less the ALTA "Title - " prefix and any payee. */
export function cleanLabel(desc) {
  return String(desc || "").replace(/\s+/g, " ").trim()
    .replace(/^title\s*[-–:]\s*/i, "")
    .replace(/\s+to\s+[A-Z0-9].*$/, "")
    .slice(0, 60).trim();
}

const customSection = (d, s, isRefi) => {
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

  if (/sale price|sales price|contract price|purchase price/.test(d)) return { role: "price" };
  if (onlyCredit && /seller credit|credit from seller|seller concession|seller paid|closing cost credit/.test(d)) return { role: "credit", key: "sellerCredit" };
  if (onlyCredit && /lender credit|credit from lender/.test(d)) return { role: "credit", key: "lenderCredit" };
  if (onlyCredit && /(realtor|agent|broker).*credit|credit.*(realtor|agent|broker)|commission credit/.test(d)) return { role: "credit", key: "realtorCredit" };
  if (onlyCredit && /deposit|earnest|funds from (buyer|borrower)|wire received/.test(d)) return { role: "deposit" };
  if (onlyCredit && /loan amount|new loan|principal amount|loan proceeds|first (trust )?deed|loan from/.test(d)) return { role: "loan" };
  if (/prepaid interest|interest (from|to|\d)|per diem/.test(d) && !/payoff|demand/.test(d)) return { role: "interest" };
  if (/mortgage insurance|\bmip\b|\bpmi\b|funding fee|guarantee fee/.test(d)) return { role: "mi" };
  if (/impound|reserve|initial escrow|escrow account/.test(s) || /aggregate adjust/.test(d)) return { role: "impound" };
  if (/(homeowner|hazard|fire|flood|earthquake).*(insurance|premium)|insurance premium/.test(d) && !/title/.test(d)) return { role: "premium" };
  if (/proration|adjustment/.test(s) || /(county|property|city) tax(es)?\b.*\d.*\bto\b/.test(d)) return { role: "proration" };
  if (/transfer tax|documentary/.test(d)) return { role: "transferTax" };
  if (/commission|broker compensation/.test(d)) return { role: "commission" };
  if (/payoff|principal balance|per demand/.test(d) || /payoff/.test(s)) return { role: "payoff" };
  if (onlyCredit) return { role: "other" };
  if (!debit) return { role: "other" };

  if (/\bpoints?\b|discount|% of loan amount|buy[- ]?down/.test(d)) return { role: "points" };
  if (/\b(hoa|association)\b.*transfer|transfer.*\b(hoa|association)\b/.test(d)) return { role: "fee", key: "hoaTransferFee" };
  const keys = feeMetaFor(isRefi ? "refi" : "purchase").map((m) => m.key);
  // Under a "Recording charges" heading escrow lists the documents by name
  // ("Deed", "Deed of Trust"): they are the Recording Fees row, added up.
  if (/record/.test(s) && !/service|e-?record|electronic/.test(d) && keys.includes("recordingFee")) return { role: "fee", key: "recordingFee" };
  for (const [re, key, ok] of ALIASES) {
    if (!re.test(d) || (ok && !ok(d, s))) continue;
    if (key && keys.includes(key)) return { role: "fee", key };
    break;
  }
  return { role: "fee", sec: customSection(d, s, isRefi) };
}

// ── The reading → a statement ───────────────────────────────────────────────

/**
 * The reader's answer → { statement } or { reason }.
 *   not_statement  not a settlement statement
 *   seller_only    only the seller's side
 *   unclear        no buyer lines could be read
 * `address` is the home on screen: addressMatch is false when the statement is
 * for another house number, null when either side has none.
 * sumsOk is true only when the lines add up to the statement's own printed
 * subtotals, to the cent: a dropped or misread line shows up there.
 */
export function statementFromReading(reading, address = "", { isRefi = false } = {}) {
  const r = reading && typeof reading === "object" ? reading : {};
  if (r.kind === "seller_only") return { reason: "seller_only" };
  if (r.kind !== "settlement_statement" && r.kind !== "closing_disclosure") return { reason: "not_statement" };
  const lines = (Array.isArray(r.lines) ? r.lines : [])
    .map((l) => ({ section: String(l?.section || "").trim(), description: String(l?.description || "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 140), debit: num(l?.debit), credit: num(l?.credit) }))
    .filter((l) => l.description && (l.debit || l.credit))
    .map((l, i) => ({ id: `l${i}`, ...l, label: cleanLabel(l.description), ...classifyLine(l, { isRefi }) }));
  if (!lines.some((l) => l.role === "fee" || l.role === "points")) return { reason: "unclear" };

  const debit = sum(lines, (l) => l.debit);
  const credit = sum(lines, (l) => l.credit);
  const pDebit = num(r.subtotal_debit) || null;
  const pCredit = num(r.subtotal_credit) || null;
  const sumsOk = pDebit === null || pCredit === null ? null : debit === pDebit && credit === pCredit;
  const dueFrom = num(r.due_from_buyer);
  const dueTo = num(r.due_to_buyer);
  const deposits = sum(lines.filter((l) => l.role === "deposit"), (l) => l.credit);
  const want = parseStreet(address);
  const got = parseStreet(r.property_address);
  return {
    statement: {
      kind: r.kind,
      estimated: typeof r.estimated === "boolean" ? r.estimated : null,
      address: String(r.property_address || "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 160),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(r.settlement_date || "")) ? r.settlement_date : "",
      price: num(r.sale_price) || sum(lines.filter((l) => l.role === "price"), (l) => l.debit) || 0,
      loan: num(r.loan_amount) || sum(lines.filter((l) => l.role === "loan"), (l) => l.credit) || 0,
      lines,
      debit, credit, printedDebit: pDebit, printedCredit: pCredit, sumsOk,
      dueFrom, dueTo, deposits,
      // Everything the buyer brings, deposits included.
      funds: cents(deposits + dueFrom - dueTo),
      addressMatch: want && got ? got.number === want.number : null,
    },
  };
}

// ── Lines → what changes ────────────────────────────────────────────────────

export const CREDIT_KEYS = ["sellerCredit", "lenderCredit", "realtorCredit"];
const INFO_ROLES = ["interest", "impound", "premium", "mi", "proration", "transferTax", "commission", "payoff"];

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
 */
export function buildPlan(statement, { isRefi = false, hoa = 0, picks = {}, lender } = {}) {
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

  const lines = statement?.lines || [];
  // As read, before any line is moved in the review: filing a new fee under B
  // must not flip the answer.
  const hasLender = lines.some((l) => isLenderLine(l));
  const keepLender = lender === "keep" || (lender !== "replace" && !hasLender);

  lines.forEach((l) => {
    const p = picks[l.id] || {};
    if (p.use === false) return;
    const key = p.key !== undefined ? p.key : l.key;
    const sec = p.sec !== undefined ? p.sec : l.sec;
    if (l.role === "points") {
      const m = /(\d+(?:\.\d+)?)\s*%/.exec(l.description);
      const pct = m ? Number(m[1]) : null;
      const amt = cents((points?.amt || 0) + l.debit);
      const fits = pct !== null && !points && statement.loan > 0 && Math.abs(Math.round(statement.loan * pct) / 100 - l.debit) < 0.011;
      points = { amt, pct: fits ? pct : null };
      return;
    }
    if (l.role === "credit") { const k = key || l.key; if (CREDIT_KEYS.includes(k)) credits[k] = cents((credits[k] || 0) + l.credit); return; }
    // A tax proration is money between buyer and seller at closing: a credit
    // row when it comes back to the buyer, a row under H when the buyer owes
    // it (Chris 2026-12-22). Never left as a figure the Blueprint works out.
    if (l.role === "proration") {
      const net = cents(l.credit - l.debit);
      const label = (String(l.description || l.label || "").replace(/\s+/g, " ").split(/,|@/)[0].trim() || "Tax proration").slice(0, 60);
      if (net > 0) custom.push({ section: "CR", label, amount: net, proration: true });
      else if (net < 0) custom.push({ section: isRefi ? "C" : "H", label, amount: -net, proration: true });
      return;
    }
    if (l.role !== "fee") { if (INFO_ROLES.includes(l.role)) info.push({ id: l.id, role: l.role, label: l.label, amount: cents(l.debit - l.credit) }); return; }
    if (key === "hoaTransferFee") {
      if (hoa > 0) hoaTransferFee = cents((hoaTransferFee || 0) + l.debit);
      else custom.push({ section: isRefi ? "C" : "H", label: l.label, amount: l.debit });
      return;
    }
    if (key && meta.some((m) => m.key === key)) {
      fees[key] = cents((fees[key] || 0) + l.debit);
      count[key] = (count[key] || 0) + 1;
      names[key] = l.label;
      return;
    }
    // A row of its own takes the statement's name, or the one typed in the review.
    custom.push({ section: sec || (isRefi ? "C" : "H"), label: String(p.name || "").trim().slice(0, 60) || l.label, amount: l.debit });
  });

  const labels = {};
  Object.keys(fees).forEach((k) => { if (count[k] === 1 && names[k] && !sameName(names[k], LABELS[k])) labels[k] = names[k]; });
  // A built-in row the statement does not list comes off the sheet: never a
  // lender row while the lender's fees are being kept.
  const hidden = meta.filter((m) => !m.keep && fees[m.key] === undefined && !(keepLender && LENDER_SECTIONS.includes(m.section))).map((m) => m.key);
  const feeTotal = cents(Object.values(fees).reduce((t, v) => t + v, 0) + custom.reduce((t, f) => t + (f.section === "CR" || f.proration ? 0 : f.amount), 0) + (points?.amt || 0) + (hoaTransferFee || 0));
  return { type, fees, labels, custom, hidden, points, credits, hoaTransferFee, info, feeTotal, keepLender, hasLender };
}

// ── A plan → scenario fields ────────────────────────────────────────────────

/** Every scenario field a statement can write (what Undo puts back). */
export const PATCH_KEYS = [
  ...FEE_KEYS.filter((k) => k !== "discountAmt"), "discountAmt", "discountPts", "originatorPct", "appraisalPaid",
  "customFees", "hiddenFees", "feeLabels", "feesFrom", "hoaTransferFee", ...CREDIT_KEYS, "sellerCreditPct",
];

/**
 * The fields to write for a plan. `current` is the scenario as it is now: its
 * custom credit rows are kept, its custom fee rows are replaced.
 */
export function planPatch(plan, statement, current = {}, { now = new Date(), idBase = Date.now() } = {}) {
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
  const oldProration = (f) => plan.custom.some((n) => n.proration) && /proration/i.test(f.label || "");
  const keptRows = list(current.customFees).filter((f) => (f?.section === "CR" && !again(f) && !oldProration(f)) || (keep && lenderRow(f) && !again(f)));
  out.customFees = [...plan.custom.map((f, i) => ({ id: idBase + i, section: f.section, label: f.label, amount: f.amount })), ...keptRows];
  out.hiddenFees = keep ? [...plan.hidden, ...list(current.hiddenFees).filter((k) => isLenderKey(k) && plan.fees[k] === undefined)] : plan.hidden;
  out.feeLabels = keep
    ? { ...Object.fromEntries(Object.entries(current.feeLabels || {}).filter(([k]) => isLenderKey(k))), ...plan.labels }
    : plan.labels;
  if (plan.hoaTransferFee != null) out.hoaTransferFee = plan.hoaTransferFee;
  CREDIT_KEYS.forEach((k) => { if (plan.credits[k] != null) out[k] = plan.credits[k]; });
  if (plan.credits.sellerCredit != null) out.sellerCreditPct = null;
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
  FEE_KEYS.forEach((k) => { if (typeof raw[k] === "string" && raw[k].trim()) out[k] = raw[k].trim().slice(0, 60); });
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

const usd = (v) => `$${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const usd0 = (v) => `$${Math.round(Number(v || 0)).toLocaleString("en-US")}`;
const mdy = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? `${Number(m[2])}/${Number(m[3])}/${m[1]}` : ""; };

/** "Final settlement statement" / "Estimated settlement statement" / "Closing Disclosure". */
export function statementName(s) {
  if (!s) return "";
  if (s.kind === "closing_disclosure") return "Closing Disclosure";
  return `${s.estimated === true ? "Estimated" : s.estimated === false ? "Final" : ""} settlement statement`.trim().replace(/^s/, "S");
}

/** The block kept on the Notes page: figures only, never a name. */
export function statementNoteText(statement, plan, now = new Date()) {
  const street = String(statement.address || "").split(",")[0].trim();
  return [
    `${statementName(statement)}${street ? `: ${street}` : ""}`,
    [statement.date && `Settlement date ${mdy(statement.date)}`, `read ${now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`].filter(Boolean).join(" · "),
    [statement.loan && `Loan ${usd0(statement.loan)}`, statement.price && `Price ${usd0(statement.price)}`].filter(Boolean).join(" · "),
    plan.keepLender && !plan.hasLender ? `Fees on the statement ${usd(plan.feeTotal)} (the lender's fees were left as they were)` : `Fees and points ${usd(plan.feeTotal)}`,
    statement.funds > 0 ? `Funds from the buyer, deposits included ${usd(statement.funds)}` : "",
  ].filter(Boolean).join("\n");
}

// ── The same fees on every scenario ─────────────────────────────────────────
// The contract's fees are the same whatever the loan: escrow, title,
// recording, the lender's flat fees, the seller's credit, the earnest money.
// Points and the lender credit follow each scenario's own rate, so they never
// travel. An origination percent travels as a percent of each loan.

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
  const shared = sharedFees(source);
  if (sharedFeesSig({ ...target, ...shared }) === sharedFeesSig(target) && target.feesShared === true) return target;
  const next = { ...target, ...shared, feesShared: true };
  if (Array.isArray(shared.customFees)) next.customFees = shared.customFees.map((f, i) => ({ ...f, id: idBase + i }));
  return next;
}
