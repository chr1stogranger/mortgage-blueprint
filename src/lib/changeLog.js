// ─── Borrower change log: turning saved diffs into plain lines ──────────────
// The Changes tab (loan team only, Chris 2026-12-03) reads Ops
// collab?resource=client-changes: one row per borrower save, each with
// field_diffs { key: { old, new } } straight from the Blueprint state. This
// module turns those into lines a loan officer can read: "Purchase price:
// $800,000 → $850,000", "Assets: added Chase checking ($12,000)". Pure, so it
// is tested on its own.

const LABELS = {
  salesPrice: "Purchase price", purchasePrice: "Purchase price", downPct: "Down payment %",
  downPayment: "Down payment", downDollar: "Down payment", loanAmount: "Loan amount",
  rate: "Rate", rateCustom: "Custom rate", term: "Term", loanType: "Loan type",
  propType: "Property type", propUse: "Occupancy", propertyZip: "Property ZIP",
  propertyState: "Property state", propertyCounty: "County", city: "City", address: "Address",
  annualIns: "Insurance (yearly)", annualTax: "Property tax (yearly)", hoa: "HOA",
  includeEscrow: "Escrow taxes and insurance", escrowInsWaived: "Insurance escrow waived",
  sellerCredit: "Seller credit", sellerCreditPct: "Seller credit %", emdFlat: "Earnest money",
  emdPaid: "Earnest money paid", appraisalPaid: "Appraisal paid outside closing", closingYear: "Closing year", closingDate: "Closing date",
  creditScore: "Credit score", fico: "Credit score", married: "Marital status",
  numBorrowers: "Number of borrowers", borrowerNames: "Borrower names",
  firstTimeBuyer: "First-time buyer", incomes: "Income", biz: "Tax return figures", otherIncomeItems: "Other income",
  otherIncome: "Other income", debts: "Debts", assets: "Assets", reos: "Properties owned", freeClear: "Free and clear", helocPayment: "HELOC payment", helocBalance: "HELOC balance", payIncludesTax: "Property tax in the payment", payIncludesIns: "Insurance in the payment", lienPos: "Lien position",
  unitRents: "Unit rents", sideNotes: "Side notes", creditReport: "Credit report",
  discountPts: "Discount points %", discountAmt: "Discount points amount", originatorComp: "Origination fee", originatorPct: "Origination fee %",
  buydownType: "Buydown", buydownPaidBy: "Buydown paid by", nonQm: "Non-QM details",
  vaResidual: "VA residual income", vaElig: "VA entitlement", maxDtiOverrides: "Max DTI", rateLadder: "Rate options", rateLock: "Rate lock", lenderCredit: "Lender credit",
  sellPrice: "Sale price", sellPayoff: "Sale payoff",
  insEffectiveDate: "Insurance start date", taxBaseRateOverride: "Tax rate",
};

// Words that read better spelled out when a key has no label of its own.
const WORDS = { refi: "refi", cur: "current", ins: "insurance", pmt: "payment", amt: "amount", pct: "%", emd: "earnest money", hoa: "HOA", dti: "DTI", arm: "ARM", mi: "MI", pmi: "PMI", va: "VA", fha: "FHA", ltv: "LTV", reo: "REO", ytd: "YTD", heloc: "HELOC", qm: "QM", aq: "AQ", dscr: "DSCR", fico: "FICO", ltv: "LTV", cltv: "CLTV" };

/** "refiCurEscrowIns" → "Refi current escrow insurance". */
export function fieldLabel(key) {
  if (LABELS[key]) return LABELS[key];
  const words = String(key).replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase().split(/\s+/).filter(Boolean);
  const text = words.map(w => WORDS[w] ?? w).join(" ").replace(/ %/g, " %");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const isPctKey = (k) => /(pct|percent|rate$|^rate|Rate[A-Z]?|ltv|dti)/i.test(k) && !/score/i.test(k);
const isMoneyKey = (k) => !/(score|year|zip|months|term|count|num|units|last4|id$)/i.test(k)
  && /(price|payment|pmt|fee|balance|amount|amt|value|ins$|ins[A-Z]|insurance|tax|hoa|credit|income|monthly|cost|payoff|rent|emd|lien|forclosing|bonus|salary|overtime|commission|assessment|reserve|gift|annual|cash|loan$|^loan|equity|proceeds|principal|escrow[A-Z]*combined|deposit)/i.test(k);

const money = (n) => (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 2 });

/** One value as it reads in a sentence. */
export function formatValue(key, v) {
  if (v == null || v === "") return "blank";
  if (typeof v === "boolean") return v ? "on" : "off";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return String(v);
    if (isPctKey(key) && Math.abs(v) <= 100) return `${+v.toFixed(3)}%`;
    if (isMoneyKey(key)) return money(v);
    if (/(year|zip|last4|score|id$)/i.test(key)) return String(v);   // never "2,027"
    return v.toLocaleString("en-US", { maximumFractionDigits: 3 });
  }
  if (typeof v === "string") {
    const n = Number(v);
    if (v.trim() !== "" && Number.isFinite(n) && (isMoneyKey(key) || isPctKey(key))) return formatValue(key, n);
    return v.length > 80 ? `${v.slice(0, 77)}…` : v;
  }
  if (Array.isArray(v)) return v.length ? `${v.length} item${v.length === 1 ? "" : "s"}` : "none";
  return "set";
}

// What to call one row of a list (an asset, a debt, an employer).
const NAME_KEYS = ["bank", "name", "employer", "creditor", "address", "source", "label", "type", "payType", "kind"];
function rowName(row, i) {
  if (row && typeof row === "object") {
    for (const k of NAME_KEYS) if (typeof row[k] === "string" && row[k].trim()) return row[k].trim();
  }
  return `Row ${i + 1}`;
}
// A row's headline figure, for "added Chase checking ($12,000)".
const FIGURE_KEYS = ["value", "balance", "amount", "monthly", "annual", "payment", "rent"];
function rowFigure(row) {
  if (!row || typeof row !== "object") return "";
  for (const k of FIGURE_KEYS) if (typeof row[k] === "number" && row[k]) return money(row[k]);
  return "";
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Changes inside one object, one level deep: [{ label, from, to }]. */
function objectChanges(prefix, oldObj, newObj) {
  const o = oldObj && typeof oldObj === "object" ? oldObj : {};
  const n = newObj && typeof newObj === "object" ? newObj : {};
  const out = [];
  for (const k of new Set([...Object.keys(o), ...Object.keys(n)])) {
    if (k === "id" || same(o[k], n[k])) continue;
    if ((o[k] && typeof o[k] === "object") || (n[k] && typeof n[k] === "object")) {
      out.push({ label: `${prefix}${fieldLabel(k)}`, text: "edited" });
      continue;
    }
    out.push({ label: `${prefix}${fieldLabel(k)}`, from: formatValue(k, o[k]), to: formatValue(k, n[k]) });
  }
  return out;
}

/** A list field (assets, debts, incomes): rows added, removed and edited. */
function listChanges(oldList, newList) {
  const o = Array.isArray(oldList) ? oldList : [];
  const n = Array.isArray(newList) ? newList : [];
  const keyed = [...o, ...n].every(r => r && typeof r === "object" && r.id != null);
  const keyOf = (r, i) => (keyed ? String(r.id) : String(i));
  const oldBy = new Map(o.map((r, i) => [keyOf(r, i), [r, i]]));
  const newBy = new Map(n.map((r, i) => [keyOf(r, i), [r, i]]));
  const out = [];
  for (const [k, [r, i]] of newBy) {
    if (!oldBy.has(k)) {
      const fig = rowFigure(r);
      out.push({ text: `added ${rowName(r, i)}${fig ? ` (${fig})` : ""}`, kind: "add" });
    }
  }
  for (const [k, [r, i]] of oldBy) {
    if (!newBy.has(k)) {
      const fig = rowFigure(r);
      out.push({ text: `removed ${rowName(r, i)}${fig ? ` (${fig})` : ""}`, kind: "remove" });
    }
  }
  for (const [k, [r, i]] of newBy) {
    const prev = oldBy.get(k);
    if (!prev || same(prev[0], r)) continue;
    if (!(r && typeof r === "object")) { out.push({ text: `${rowName(prev[0], i)} → ${formatValue("", r)}` }); continue; }
    for (const c of objectChanges(`${rowName(r, i)} · `, prev[0], r)) out.push(c);
  }
  return out;
}

/**
 * One field's change as display items. Each item is { label, from, to } for a
 * plain value, or { label, text, kind? } for a list or object edit.
 */
export function describeField(key, diff) {
  const label = fieldLabel(key);
  const o = diff?.old ?? null, n = diff?.new ?? null;
  if (Array.isArray(o) || Array.isArray(n)) {
    const items = listChanges(o, n);
    return items.length ? items.map(c => ({ ...c, label: c.label ? `${label}: ${c.label}` : label })) : [{ label, text: "edited" }];
  }
  if ((o && typeof o === "object") || (n && typeof n === "object")) {
    const items = objectChanges("", o, n);
    return items.length ? items.map(c => ({ ...c, label: `${label}: ${c.label}` })) : [{ label, text: "edited" }];
  }
  return [{ label, from: formatValue(key, o), to: formatValue(key, n) }];
}

// Switches the app flips by itself when a borrower edits something else (a
// knock-on, not a choice). Kept in the data, left off the screen.
const AUTO_KEYS = /(Auto|AutoSwitch|^auto[A-Z]|Override$|^show[A-Z]|Modified$|Unsure$|^refiHas[A-Z])/;
export const isQuietKey = (key) => AUTO_KEYS.test(key) && !LABELS[key];

/** A saved row → { items } (quiet keys left out); null when nothing is left. */
export function describeChange(row) {
  const items = [];
  for (const [key, diff] of Object.entries(row?.field_diffs || {})) {
    if (isQuietKey(key)) continue;
    items.push(...describeField(key, diff));
  }
  return items.length ? { ...row, items } : null;
}

/** Same person, same scenario, within `gapMs` of each other: one session. */
export function groupSessions(rows, gapMs = 20 * 60 * 1000) {
  const out = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    const t = Date.parse(r.created_at);
    if (last && last.who === (r.changed_by_email || r.changed_by_name) && last.scenario_id === r.scenario_id
      && Date.parse(last.start) - t <= gapMs) {
      last.start = r.created_at;
      last.rows.push(r);
      continue;
    }
    out.push({ who: r.changed_by_email || r.changed_by_name, scenario_id: r.scenario_id, scenario_name: r.scenario_name, name: r.changed_by_name, email: r.changed_by_email, end: r.created_at, start: r.created_at, rows: [r] });
  }
  return out;
}
