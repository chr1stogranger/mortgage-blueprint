/**
 * Arive import → Blueprint scenario state normalizer.
 *
 * Ops (`api/arive.js ?action=blueprint-import`) already whitelists the payload,
 * but this is the last gate before Arive data becomes `state_data`, so it:
 *
 *  1. Coerces `income.borrower` to a NUMBER. IncomeContent groups rows by
 *     borrower number (`groups.filter(g => g.borrowerNum === n)`); a string
 *     borrower — which is what Ops sent before 2026-07-18 — matches no card,
 *     so the row silently renders nowhere. This is the repo's classic
 *     shape-mismatch failure, so we fix it on the way in.
 *  2. Keeps the roster (`numBorrowers` / `borrowerNames`) consistent with the
 *     income rows that actually arrived.
 *  3. Blanks `asset.last4` and strips digit runs out of institution/creditor
 *     names — account numbers must never land in a Blueprint scenario, even if
 *     a future Ops change starts sending them.
 *
 * Unknown keys pass through untouched: an older Ops that sends no
 * incomes/assets/debts produces exactly the same result as before.
 */

import { defaultAnnualIns } from "./defaultAnnualIns.js";
import { occupancyIn, refiOccupancyOf, refiPurposeFor } from "./occupancy.js";

const ASSET_TYPES = ["Checking", "Saving", "Money Market", "Mutual Fund", "Stocks", "Bonds", "Retirement", "Gift", "Gift of Equity", "Trust", "Bridge Loan", "Other"];
const DEBT_TYPES = ["Mortgage", "HELOC", "Auto Loan", "Auto Lease", "Student Loan", "Revolving", "Installment", "Collection", "Other"];
const PAY_TYPES = ["Salary", "Hourly", "Overtime", "Bonus", "Commission", "Self-Employment", "RSU", "Rental", "Retirement", "Social Security", "Disability", "Child Support", "Alimony", "Other"];
const FREQUENCIES = ["Annual", "Bi-Annual", "Quarterly", "Monthly", "Semi-Monthly", "Bi-Weekly", "Weekly", "Hourly"];
const DEBT_BORROWERS = ["Joint", "Borrower 1", "Borrower 2"];
const ASSET_OWNERS = ["", "Borrower", "Co-Borrower", "Joint"];

const n = (v) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);

/** Remove digit runs / masked account fragments from a free-text name. */
export function safeName(s) {
  return String(s ?? "")
    .replace(/[*xX#•·]{2,}\s*\d*/g, " ")
    .replace(/\b\d{3,}\b/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/[-–—:,#]+\s*$/, "")
    .trim()
    .slice(0, 80);
}

/**
 * Map a borrower reference to slot 1 or 2.
 * Accepts a number (1/2), "Borrower 2"/"Co-Borrower", or a borrower's name
 * (which is what the pre-2026-07-18 Ops payload sent).
 */
export function toBorrowerSlot(value, names = {}) {
  const num = Number(value);
  if (Number.isFinite(num) && num >= 1) return Math.min(2, Math.round(num));
  const s = String(value ?? "").trim().toLowerCase();
  if (!s) return 1;
  if (/co[\s-]?borrower|borrower\s*2|secondary/.test(s)) return 2;
  if (/borrower\s*1|primary/.test(s)) return 1;
  // Name match against the roster, e.g. borrower: "Sam Reyes"
  for (const key of [2, 1]) {
    const nm = String(names[key] ?? "").trim().toLowerCase();
    if (nm && (nm === s || s.includes(nm) || nm.includes(s))) return key;
  }
  return 1;
}

function normIncome(row, names, i) {
  const freq = oneOf(row.freq ?? row.frequency, FREQUENCIES, "Monthly");
  const amount = n(row.amount);
  const cy = new Date().getFullYear();
  return {
    id: row.id ?? Date.now() + i,
    borrower: toBorrowerSlot(row.borrower, names),
    source: safeName(row.source),
    start: String(row.start ?? ""),
    end: String(row.end ?? ""),
    payType: oneOf(row.payType, PAY_TYPES, "Salary"),
    amount,
    frequency: freq,
    ytd: n(row.ytd),
    py1: n(row.py1),
    py2: n(row.py2),
    py1Year: n(row.py1Year) || cy - 1,
    py2Year: n(row.py2Year) || cy - 2,
    selection: row.selection === "YTD" || row.selection === "1Y" || row.selection === "2Y" ? row.selection : "Amount",
    verifiedBy: String(row.verifiedBy ?? ""),
    monthlyIncome: n(row.monthlyIncome),
  };
}

function normAsset(row, i) {
  return {
    id: row.id ?? Date.now() + i,
    bank: safeName(row.bank),
    last4: "",                                   // never imported
    owner: oneOf(row.owner, ASSET_OWNERS, ""),
    type: oneOf(row.type, ASSET_TYPES, "Other"),
    value: n(row.value),
    forClosing: n(row.forClosing),
  };
}

function normDebt(row, i) {
  return {
    id: row.id ?? Date.now() + i,
    name: safeName(row.name),
    type: oneOf(row.type, DEBT_TYPES, "Revolving"),
    borrower: oneOf(row.borrower, DEBT_BORROWERS, "Joint"),
    balance: n(row.balance),
    monthly: n(row.monthly),
    rate: n(row.rate),
    months: n(row.months),
    payoff: oneOf(row.payoff, ["No", "Yes - at Escrow", "Yes - POC", "Omit"], "No"),
    payoffAmount: n(row.payoffAmount),
    linkedReoId: String(row.linkedReoId ?? ""),
    lienPos: oneOf(row.lienPos, ["", "1st", "2nd", "3rd"], ""),
  };
}

export function normalizeArivePrefill(prefill) {
  const pf = { ...(prefill || {}) };

  const names = pf.borrowerNames && typeof pf.borrowerNames === "object" ? { ...pf.borrowerNames } : {};

  if (Array.isArray(pf.incomes)) {
    pf.incomes = pf.incomes
      .filter((r) => r && typeof r === "object")
      .map((r, i) => normIncome(r, names, i));
  }
  if (Array.isArray(pf.assets)) {
    pf.assets = pf.assets.filter((r) => r && typeof r === "object").map(normAsset);
  }
  if (Array.isArray(pf.debts)) {
    pf.debts = pf.debts.filter((r) => r && typeof r === "object").map(normDebt);
  }

  // Roster must cover every borrower slot that actually has an income row —
  // otherwise IncomeContent never renders the card holding that income.
  const maxSlot = Array.isArray(pf.incomes)
    ? pf.incomes.reduce((m, r) => Math.max(m, r.borrower || 1), 0)
    : 0;
  const declared = n(pf.numBorrowers);
  const needed = Math.max(maxSlot, declared);
  if (needed >= 2) pf.numBorrowers = Math.min(2, needed);
  else delete pf.numBorrowers;

  if (Object.keys(names).length && pf.numBorrowers >= 2) pf.borrowerNames = names;
  else delete pf.borrowerNames;

  // ── Field-name mismatches between the Ops payload and the refi UI ──
  // Ops sends the property value as `refiHomeValue`, but SetupContent's refi
  // "Home Value" input is bound to `salesPrice` (the refi flow reuses the
  // purchase field under a different label). Without this the imported value
  // never appears and the field keeps whatever was there before.
  if (pf.isRefi && n(pf.refiHomeValue) > 0 && !(n(pf.salesPrice) > 0)) {
    pf.salesPrice = n(pf.refiHomeValue);
  }
  // Likewise the address box renders `addressInput || propertyAddress`, and
  // `addressInput` is the one that wins — so a prefill that sets only
  // propertyAddress shows the previously typed address instead.
  if (pf.propertyAddress) pf.propertyAddress = dashZip(pf.propertyAddress);
  if (pf.propertyAddress && pf.addressInput === undefined) {
    pf.addressInput = pf.propertyAddress;
  }

  // ── Setup-question answers (Ops helpers/_ariveQuestions.js, 2026-11-16) ──
  // Each is present only when the Arive file answers it. Anything that isn't
  // a clean answer is dropped, so the question stays open instead of being
  // answered with junk (a "false" string would read as Yes in a truthy check).
  for (const k of QUESTION_BOOLEANS) {
    if (!(k in pf)) continue;
    const v = pf[k] === "true" ? true : pf[k] === "false" ? false : pf[k];
    if (typeof v === "boolean") pf[k] = v;
    else delete pf[k];
  }
  if ("married" in pf && !FILING_STATUSES.includes(pf.married)) delete pf.married;
  // First-time buyer is a purchase question; a refi file never answers it.
  if (pf.isRefi) delete pf.firstTimeBuyer;

  // The one score Arive gives: the loan's FICO, no bureau and no borrower.
  // Remember where it came from so the Credit Report card can say so.
  if (n(pf.creditScore) > 0) pf.creditScoreFrom = { src: "arive", score: n(pf.creditScore) };

  return pf;
}

const LEAD_STATUSES = ["APPLICATION_INTAKE", "QUALIFICATION", "PREAPPROVED"];
const isoDay = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? String(v).slice(0, 10) : "");
const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Arive writes a ZIP+4 with no dash: "…, CA, 941230456" → "…, CA, 94123-0456". */
export const dashZip = (s) => String(s ?? "").replace(/(^|[,\s])(\d{5})(\d{4})\s*$/, "$1$2-$3");

/**
 * The loan the file describes, exactly: its note rate, its loan amount to the
 * dollar, its closing date and its program. For an import that opens the file
 * as the loan it is. "Refi in Blueprint" restates a funded file as the loan
 * being paid off instead, so it never comes through here.
 *
 * `loan` is the payload's own block: base_loan_amount and funded_date today;
 * closing_date, mortgage_type, current_balance and payoff_amount are read when
 * Ops sends them.
 */
export function withAriveLoan(prefill, loan, { today = new Date() } = {}) {
  const pf = { ...(prefill || {}) };
  const file = loan || {};
  // The file's rate is a rate somebody quoted or locked: it must not follow today's market.
  if (n(pf.rate) > 0) pf.rateCustom = true;

  const base = n(file.base_loan_amount);
  if (pf.isRefi) {
    // Ops says only rate and term or cash-out here, which both read as a primary
    // home; who lives there is the file's own occupancy. refiPurpose keeps the other half.
    const use = occupancyIn(file.occupancy);
    if (use && refiOccupancyOf(pf.loanPurpose) === "primary") {
      if (!pf.refiPurpose && /cash/i.test(pf.loanPurpose || "")) pf.refiPurpose = "Cash-Out";
      pf.loanPurpose = refiPurposeFor(use);
    }
    // Ops puts the file's loan amount in the old loan's balance; it is the new loan.
    // The amount field is the whole new loan, so FHA, VA and USDA take the
    // file's total, the financed fee in it (a total far over the base is a second).
    const total = n(file.total_loan_amount);
    const newLoan = (["FHA", "VA", "USDA"].includes(pf.loanType) && base > 0 && total > base && total <= base * 1.04 ? total : base) || n(pf.refiCurrentBalance);
    delete pf.refiCurrentBalance;
    if (newLoan > 0) pf.refiNewLoanAmtOverride = newLoan;
    const owed = n(file.current_balance) || n(file.payoff_amount);
    if (owed > 0) pf.refiCurrentBalance = owed;
    // The app's insurance estimate follows the price on purchases only, so a
    // refinance kept the blank page's flat $1,500 whatever the home is worth.
    const value = n(pf.salesPrice) || n(pf.refiHomeValue) || n(file.property_value);
    const premium = n(pf.refiAnnualIns) || n(pf.annualIns) || (value > 0 ? defaultAnnualIns(value, pf.propType) : 0);
    if (premium > 0) Object.assign(pf, { annualIns: premium, refiAnnualIns: premium });
  } else if (base > 0 && base <= n(pf.salesPrice)) {
    // Never rounded: two decimals of a percent is $100 on a $1,000,000 home.
    pf.downPct = ((pf.salesPrice - base) / pf.salesPrice) * 100;
  }

  const day = isoDay(file.funded_date) || isoDay(file.closing_date);
  // A lead's old target date says nothing about when it will close.
  if (day && !(LEAD_STATUSES.includes(file.status) && day < localDay(today))) {
    const [y, m, d] = day.split("-").map(Number);
    Object.assign(pf, { closingYear: y, closingMonth: m, closingDay: d });
  }
  if (/non[\s_-]*qm/i.test(`${file.mortgage_type || ""} ${pf.loanType || ""}`)) pf.loanType = "Non-QM";
  return pf;
}

const QUESTION_BOOLEANS = ["firstTimeBuyer", "ownsProperties", "hasSellProperty", "showInvestor", "includeEscrow", "escrowInsWaived", "refiNewEscrowTax", "refiNewEscrowIns"];
const FILING_STATUSES = ["Single", "MFJ", "MFS", "HOH"];

/**
 * Totals for the import preview. Mirrors the calculator's own income math
 * (selection + frequency), so the modal shows the number the Income tab will.
 */
export function summarizePrefill(prefill) {
  const pf = prefill || {};
  const incomes = Array.isArray(pf.incomes) ? pf.incomes : [];
  const assets = Array.isArray(pf.assets) ? pf.assets : [];
  const debts = Array.isArray(pf.debts) ? pf.debts : [];
  const perMonth = (r) => {
    const a = n(r.amount);
    switch (r.frequency) {
      case "Annual": return a / 12;
      case "Bi-Annual": return (a * 2) / 12;
      case "Quarterly": return (a * 4) / 12;
      case "Semi-Monthly": return a * 2;
      case "Bi-Weekly": return (a * 26) / 12;
      case "Weekly": return (a * 52) / 12;
      case "Hourly": return (a * 2080) / 12;
      default: return a;
    }
  };
  return {
    monthlyIncome: Math.round(incomes.reduce((s, r) => s + perMonth(r), 0)),
    incomeCount: incomes.length,
    assetsTotal: Math.round(assets.reduce((s, r) => s + n(r.value), 0)),
    assetsCount: assets.length,
    monthlyDebts: Math.round(debts.filter((d) => d.payoff === "No").reduce((s, r) => s + n(r.monthly), 0)),
    debtsCount: debts.length,
    borrowers: Math.max(1, n(pf.numBorrowers) || 1),
  };
}

/**
 * A new refinance lists the loan it replaces under Debts, when its balance or
 * payment came with it. For a scenario being created only, never one being
 * opened: a row somebody deleted stays deleted.
 */
export function withCurrentMortgage(state, id = Date.now()) {
  const balance = Number(state?.refiCurrentBalance) || 0; const monthly = Number(state?.refiCurrentPayment) || 0;
  const debts = Array.isArray(state?.debts) ? state.debts : [];
  if (state?.isRefi !== true || !(balance > 0 || monthly > 0) || debts.some((d) => d?.type === "Mortgage")) return state;
  return { ...state, debts: [...debts, {
    id, name: "Current Mortgage", type: "Mortgage", balance, monthly, rate: Number(state.refiCurrentRate) || 0, months: Number(state.refiRemainingMonths) || 0,
    payoff: "Yes - at Escrow", linkedReoId: "", subjectLien: "first",
  }] };
}

/**
 * The co-borrower email a client gets from an imported file (2026-12-23).
 * The client's own email is never its co-borrower: when the client was found
 * under the file's CO-borrower (saved under the spouse's email), the other
 * borrower is the file's primary. A co-borrower already on the client wins,
 * unless it is the client's own email (an earlier import wrote that).
 */
export function householdCoEmail(clientEmail, existingCo, payload) {
  const same = (a, b) => !!a && String(a).trim().toLowerCase() === String(b || "").trim().toLowerCase();
  const own = String(clientEmail || "").trim();
  if (existingCo && !same(existingCo, own)) return existingCo;
  const co = String(payload?.coborrower?.email || "").trim();
  const primary = String(payload?.borrower?.email || "").trim();
  if (co && !same(co, own)) return co;
  if (primary && !same(primary, own)) return primary;
  return "";
}

/**
 * The deal team a client gets from an imported file: existing entries win,
 * role by role. The co-borrower seat is the OTHER person: when the client was
 * found under the file's co-borrower, that seat is the file's primary
 * borrower, and a seat already holding the client's own email (or no email,
 * left by an earlier import) is replaced by it.
 */
export function householdTeam(clientEmail, existing, payload) {
  const low = (v) => String(v || "").trim().toLowerCase();
  const own = low(clientEmail);
  const underCo = !!own && own === low(payload?.coborrower?.email) && own !== low(payload?.borrower?.email);
  const fromFile = (payload?.deal_team || []).map((e) => {
    if (e?.role !== "coborrower" || !underCo) return e;
    const p = payload.borrower || {};
    return { ...e, name: p.name || "", email: p.email || "", phone: p.phone || "" };
  });
  const merged = [...(Array.isArray(existing) ? existing : [])];
  for (const e of fromFile) {
    const i = merged.findIndex((x) => x.role === e.role);
    if (i < 0) merged.push(e);
    else if (e.role === "coborrower" && underCo && (!low(merged[i].email) || low(merged[i].email) === own)) merged[i] = e;
  }
  return merged;
}
