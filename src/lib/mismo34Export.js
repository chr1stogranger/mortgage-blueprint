/**
 * Blueprint scenario → Fannie Mae 3.4 (MISMO 3.4 / ULAD XML), the file every
 * LOS imports (Chris 2026-12-07: "download this as a 3.4 file to import it
 * into Arive", after working a client's numbers up in Blueprint first).
 *
 * The mirror of mismo34Import.js: the same containers, enums and xlink
 * relationships that reader takes in, so a file written here reads back into
 * the same assets, debts and properties (mismo34Export.test.js holds that).
 * On top of what the importer reads it writes the borrowers, their employers
 * and income, the subject property and the loan.
 *
 * Rules:
 *  - Views, not copies. Income is each row's qualifying monthly figure from
 *    finance.js; REO figures are reoRow's; the loan and payment figures are
 *    handed in from the live engine (`figures`). Nothing is worked out here.
 *  - Never a made-up value. A blank field is left out of the file, never
 *    written as 0 or a default (the tax city defaults to Alameda on an empty
 *    scenario, so the city only ever comes from a typed address).
 *  - Blueprint holds no SSN, birth date, declarations, demographic answers or
 *    residence history, so the file has none; `missing` says so.
 *  - Built in the browser and handed to the loan officer as a download. It is
 *    never uploaded. Account numbers (last 4) are not written.
 *
 * Element order inside each container is alphabetical, as the MISMO schema
 * wants it.
 *
 * Checked against Arive (2026-12-07): a file from here was imported into a
 * loan and Arive's own "Export MISMO 3.4" of that loan read back the same
 * containers. Three things come from Arive's files, not the DU spec:
 *  - a lien's position rides in LIABILITY_DETAIL/EXTENSION/MISMO/
 *    TERMS_OF_LOAN/LienPriorityType. Without it Arive files every mortgage
 *    payment on a property under "Subordinate Lien(s)";
 *  - a phone is a second CONTACT_POINT (telephone, then its detail);
 *  - Arive writes no ROLE → LOAN relationship, so neither does this.
 */
import { incomeRowMonthly } from "./finance.js";
import { reoRow, reoPayIncludes, reoExtra, reoTypedHeloc, reoTypedMortgage } from "./reoDti.js";
import { isRefiSubjectLien } from "./subjectLiens.js";
import { ownerSlot } from "./assetOwners.js";
import { lienToMismo } from "./lienPosition.js";
import { refiOccupancyOf } from "./occupancy.js";

const ARC = "urn:fdc:mismo.org:2009:residential/";

// ── XML writing ─────────────────────────────────────────────────────────────

const esc = (v) => String(v)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

const blank = (v) => v === undefined || v === null || v === "" || v === false;

/** A data point: nothing at all when the value is blank. */
const dp = (name, value) => (blank(value) ? "" : `<${name}>${esc(value)}</${name}>`);
/** A container: nothing at all when every child came out empty. */
function box(name, children, attrs = "") {
  const inner = (Array.isArray(children) ? children : [children]).filter(Boolean).join("");
  return inner ? `<${name}${attrs ? ` ${attrs}` : ""}>${inner}</${name}>` : "";
}
const money = (v) => {
  const x = Number(v);
  return Number.isFinite(x) && x !== 0 ? (Math.round(x * 100) / 100).toFixed(2) : "";
};
const posMoney = (v) => (Number(v) > 0 ? money(v) : "");
const yes = (v) => (v ? "true" : "");
const tf = (v) => (v ? "true" : "false");
const label = (l) => `xlink:label="${l}"`;

function indent(xml) {
  let depth = 0;
  return xml.replace(/></g, ">\n<").split("\n").map((line) => {
    if (/^<\//.test(line)) depth = Math.max(0, depth - 1);
    const out = " ".repeat(depth) + line;
    if (/^<[^/!?][^>]*[^/]>$/.test(line) && !/<\//.test(line)) depth += 1;
    return out;
  }).join("\n");
}

// ── Enum maps (Blueprint → MISMO 3.4) ───────────────────────────────────────

const ASSET_TYPE = {
  Checking: "CheckingAccount", Saving: "SavingsAccount", "Money Market": "MoneyMarketFund",
  "Mutual Fund": "MutualFund", Stocks: "Stock", Bonds: "Bond", Retirement: "RetirementFund",
  Trust: "TrustAccount", "Bridge Loan": "BridgeLoanNotDeposited", Gift: "GiftOfCash",
  "Gift of Equity": "GiftOfPropertyEquity",
};

const LIABILITY_TYPE = {
  Mortgage: "MortgageLoan", HELOC: "HELOC", "Auto Loan": "Installment", "Student Loan": "Installment",
  Installment: "Installment", "Auto Lease": "LeasePayment", Revolving: "Revolving",
  Collection: "CollectionsJudgmentsAndLiens",
};

// Pay on an employer row. `job: true` is employment income.
const PAY_TYPE = {
  Salary: { type: "Base", job: true }, Hourly: { type: "Base", job: true },
  Overtime: { type: "Overtime", job: true }, Bonus: { type: "Bonus", job: true },
  Commission: { type: "Commissions", job: true },
  "Self-Employment": { type: "Base", job: true, self: true }, "Sch-C": { type: "Base", job: true, self: true },
  "1120-S": { type: "Base", job: true, self: true }, 1065: { type: "Base", job: true, self: true }, 1120: { type: "Base", job: true, self: true },
  RSU: { type: "Other", job: true, other: "Stock vesting (RSU)" },
  Other: { type: "Other", job: true, other: "Other employment income" },
  Rental: { type: "Other", other: "Rental income" },
  Retirement: { type: "Pension" }, "Social Security": { type: "SocialSecurity" },
  Disability: { type: "Disability" }, "Child Support": { type: "ChildSupport" }, Alimony: { type: "Alimony" },
};

// The Income tab's "Other income" list is the 1003's own list.
const OTHER_INCOME_TYPE = {
  Alimony: "Alimony", "Automobile Allowance": "AutomobileAllowance", "Boarder Income": "BoarderIncome",
  "Capital Gains": "CapitalGains", "Child Support": "ChildSupport", Disability: "Disability",
  "Foster Care": "FosterCare", "Housing or Parsonage": "HousingAllowance",
  "Interest and Dividends": "DividendsInterest", "Mortgage Credit Certificate": "MortgageCreditCertificate",
  "Mortgage Differential Payments": "MortgageDifferential", "Notes Receivable": "NotesReceivableInstallment",
  "Public Assistance": "PublicAssistance", "Retirement (Pension, IRA)": "Pension",
  "Royalty Payments": "Royalties", "Separate Maintenance": "SeparateMaintenance",
  "Social Security": "SocialSecurity", Trust: "Trust", "Unemployment Benefits": "Unemployment",
  "VA Compensation": "VABenefitsNonEducational",
};

const MORTGAGE_TYPE = { Conventional: "Conventional", Jumbo: "Conventional", FHA: "FHA", VA: "VA", USDA: "USDARuralDevelopment" };

const UNITS = { "2-Unit": 2, "3-Unit": 3, "4-Unit": 4, Duplex: 2, Triplex: 3, "4-plex": 4 };
const unitsOf = (propType) => UNITS[propType] || 1;

const STATE_CODE = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT",
  Delaware: "DE", "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID",
  Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME",
  Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO",
  Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM",
  "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR",
  Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN",
  Texas: "TX", Utah: "UT", Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV",
  Wisconsin: "WI", Wyoming: "WY",
};
const stateCode = (s) => {
  const v = String(s || "").trim();
  if (/^[A-Za-z]{2}$/.test(v)) return v.toUpperCase();
  return STATE_CODE[v] || "";
};

// ── Small readers ───────────────────────────────────────────────────────────

/**
 * "12 Elm St #4, Portland, OR 97230" (how an REO row and the address search
 * store an address) → its parts. Whatever cannot be told apart stays in the
 * street line; nothing is guessed.
 */
export function splitAddress(text) {
  const parts = String(text || "").split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length && /^(united states|usa|us)$/i.test(parts[parts.length - 1])) parts.pop();
  const out = { line: "", unit: "", city: "", state: "", zip: "" };
  if (!parts.length) return out;
  if (parts.length > 1) {
    const tail = parts[parts.length - 1];
    const m = /^(.*?)\s*(\d{5})(?:-\d{4})?$/.exec(tail);
    const st = stateCode(m ? m[1] : tail);
    if (st || (m && !m[1])) {
      out.state = st;
      out.zip = m ? m[2] : "";
      parts.pop();
    }
  }
  if (parts.length > 1 && (out.state || out.zip)) out.city = parts.pop();
  let line = parts.join(", ");
  const u = /^(.*?)[,\s]+(?:#|(?:apt|unit|ste|suite)\.?\s+)\s*([\w-]+)$/i.exec(line);
  if (u) { line = u[1].trim(); out.unit = u[2]; }
  out.line = line;
  return out;
}

const address = (a, extra = "") => box("ADDRESS", [
  dp("AddressLineText", a.line), dp("AddressUnitIdentifier", a.unit), dp("CityName", a.city),
  extra, dp("PostalCode", a.zip), dp("StateCode", a.state),
]);

/** "Jane Q Doe" → first "Jane Q", last "Doe". One word is a first name. */
function splitName(name) {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return { first: words[0] || "", last: "" };
  return { first: words.slice(0, -1).join(" "), last: words[words.length - 1] };
}

const isoDate = (v) => (/^\d{4}-\d{2}-\d{2}/.exec(String(v || "")) || [""])[0];

// The Income tab's own rule for a borrower's "Other income" list
// (resolveOtherItems in IncomeContent.jsx): the per-borrower total is what
// the engine counts, so a list that disagrees with it folds into one row.
function otherItems(stored, total) {
  const list = Array.isArray(stored) ? stored : [];
  const sum = list.reduce((s, it) => s + (Number(it.amount) || 0), 0);
  if (Math.abs(sum - total) < 0.005) return list;
  if (!(total > 0)) return [];
  if (list.length === 1) return [{ ...list[0], amount: total }];
  return [{ type: "Other", amount: total }];
}

// ── The file ────────────────────────────────────────────────────────────────

/**
 * @param {object} p
 * @param {object} p.state    the scenario (getState())
 * @param {Array}  p.people   loanPeople(): [{ n, name, named }]
 * @param {object} p.figures  from the live engine, never worked out here:
 *                            { baseLoan, noteAmount, pi, tax, ins, mi, hoa, value }
 * @param {string} [p.email]  borrower 1's email
 * @param {string} [p.phone]  borrower 1's mobile number
 * @param {string} [p.zipCity] the property ZIP's own city, from the ZIP table
 * @param {Date}   [p.now]
 * @returns {{ ok, reason, xml, fileName, counts, summary, notes, missing }}
 */
export function buildMismo34({ state = {}, people = [], figures = {}, email = "", phone = "", zipCity = "", now = new Date() } = {}) {
  const s = state;
  // Ten digits, as Arive writes it; anything else is left out.
  const phoneDigits = ((d) => (d.length === 11 && d[0] === "1" ? d.slice(1) : d.length === 10 ? d : ""))(String(phone || "").replace(/\D/g, ""));
  const notes = [];
  const named = people.filter((p) => p.named);
  if (!people[0]?.named) {
    return { ok: false, reason: "Add the borrower's name first. A 3.4 file needs at least one borrower.", xml: "", fileName: "", counts: null, summary: null, notes, missing: [] };
  }
  if (named.length < people.length) notes.push("A borrower with no name yet is left out of the file.");
  const roster = named.map((p, i) => ({ ...p, label: `BORROWER_${i + 1}`, ...splitName(p.name) }));
  if (roster.some((p) => !p.last)) notes.push("A borrower has only one name on file, so the file has no last name for them.");
  const labelOfSlot = new Map(roster.map((p) => [p.n, p.label]));
  const allLabels = roster.map((p) => p.label);
  const rels = [];
  const rel = (from, to, arc) => rels.push(`<RELATIONSHIP SequenceNumber="${rels.length + 1}" xlink:from="${from}" xlink:to="${to}" xlink:arcrole="${ARC}${arc}"/>`);

  const isRefi = !!s.isRefi;
  const debts = Array.isArray(s.debts) ? s.debts : [];
  const reos = Array.isArray(s.reos) ? s.reos : [];

  // ── Assets ────────────────────────────────────────────────────────────────
  const assetXml = [];
  let assetN = 0;
  let unowned = 0;
  const accounts = (Array.isArray(s.assets) ? s.assets : []).filter((a) => Number(a.value) > 0);
  for (const a of accounts) {
    const lab = `ASSET_${++assetN}`;
    const type = ASSET_TYPE[a.type];
    assetXml.push(box("ASSET", [
      box("ASSET_DETAIL", [
        dp("AssetCashOrMarketValueAmount", money(a.value)),
        dp("AssetType", type || "Other"),
        type ? "" : dp("AssetTypeOtherDescription", a.type || "Other"),
      ]),
      box("ASSET_HOLDER", box("NAME", dp("FullName", String(a.bank || "").trim()))),
    ], `SequenceNumber="${assetN}" ${label(lab)}`));
    const slot = ownerSlot(a.owner);
    const owners = a.owner === "Joint" ? allLabels : labelOfSlot.has(slot) ? [labelOfSlot.get(slot)] : [allLabels[0]];
    if (a.owner !== "Joint" && !labelOfSlot.has(slot)) unowned += 1;
    for (const o of owners) rel(lab, o, "ASSET_IsAssociatedWith_ROLE");
  }
  if (unowned) notes.push(`${unowned === 1 ? "1 account has" : `${unowned} accounts have`} no owner on the loan picked (or is in a trust), so the file lists ${unowned === 1 ? "it" : "them"} under ${roster[0].first}.`);

  // ── Liabilities ───────────────────────────────────────────────────────────
  const liabXml = [];
  let liabN = 0;
  const liabLabelOfDebt = new Map();
  let debtMonthly = 0;
  const reoById = new Map(reos.map((r) => [String(r.id), r]));
  const addLiability = ({ name, type, balance, monthly, months, payoff, owner, includesTI, lien = "" }) => {
    const lab = `LIABILITY_${++liabN}`;
    const mismo = LIABILITY_TYPE[type];
    if (payoff === "No" && Number(monthly) > 0) debtMonthly += Number(monthly);
    liabXml.push(box("LIABILITY", [
      box("LIABILITY_DETAIL", [
        dp("LiabilityExclusionIndicator", yes(payoff === "Omit")),
        dp("LiabilityMonthlyPaymentAmount", posMoney(monthly)),
        dp("LiabilityPaymentIncludesTaxesInsuranceIndicator", yes(includesTI)),
        dp("LiabilityPayoffStatusIndicator", payoff === "Omit" || payoff === "Yes - POC" ? "" : tf(payoff === "Yes - at Escrow")),
        dp("LiabilityPayoffWithCurrentAssetsIndicator", yes(payoff === "Yes - POC")),
        dp("LiabilityRemainingTermMonthsCount", Number(months) > 0 ? Math.round(Number(months)) : ""),
        dp("LiabilityType", mismo || "Other"),
        mismo ? "" : dp("LiabilityTypeOtherDescription", type || "Other"),
        dp("LiabilityUnpaidBalanceAmount", posMoney(balance)),
        box("EXTENSION", box("MISMO", box("TERMS_OF_LOAN", dp("LienPriorityType", lien)))),
      ]),
      box("LIABILITY_HOLDER", box("NAME", dp("FullName", String(name || "").trim()))),
    ], `SequenceNumber="${liabN}" ${label(lab)}`));
    const m = /^Borrower (\d+)$/.exec(String(owner || ""));
    const one = m && labelOfSlot.get(Number(m[1]));
    for (const o of one ? [one] : allLabels) rel(lab, o, "LIABILITY_IsAssociatedWith_ROLE");
    return lab;
  };
  // Which lien each mortgage is on its property: the first Mortgage row
  // linked to a property is its first lien, anything else behind it is a
  // second. A lien not linked to a property gets no position: never a guess.
  // A position picked on the row (`lienPos`) always wins.
  const lienOf = new Map();
  for (const r of reos) {
    const linked = debts.filter((d) => String(d.linkedReoId || "") === String(r.id) && (d.type === "Mortgage" || d.type === "HELOC"));
    const typed = reoTypedMortgage(r, debts);
    const first = linked.find((d) => d.type === "Mortgage") || (typed.balance > 0 || typed.payment > 0 ? null : linked[0]);
    for (const d of linked) lienOf.set(d.id, d === first ? "FirstLien" : "SecondLien");
  }
  let debtCount = 0;
  for (const d of debts) {
    if (!(Number(d.balance) > 0) && !(Number(d.monthly) > 0)) continue;
    const reo = reoById.get(String(d.linkedReoId || ""));
    const inc = reo ? reoPayIncludes(reo, debts) : null;
    liabLabelOfDebt.set(d.id, addLiability({
      name: d.name, type: d.type, balance: d.balance, monthly: d.monthly, months: d.months, payoff: d.payoff, owner: d.borrower,
      includesTI: d.type === "Mortgage" && !!inc && inc.tax && inc.ins,
      lien: lienToMismo(d.lienPos) || lienOf.get(d.id) || "",
    }));
    debtCount += 1;
  }
  // A refinance's current loan lives in the refinance setup, not in Debts.
  if (isRefi && Number(s.refiCurrentBalance) > 0 && !debts.some((d) => isRefiSubjectLien(d, reos))) {
    addLiability({ name: "Current mortgage", type: "Mortgage", balance: s.refiCurrentBalance, monthly: s.refiCurrentPayment, months: s.refiRemainingMonths, payoff: "Yes - at Escrow", owner: "Joint", lien: "FirstLien" });
    debtCount += 1;
    notes.push("The loan being paid off comes from the refinance setup, as a mortgage paid at closing.");
  }

  // ── Properties owned ──────────────────────────────────────────────────────
  let reoCount = 0;
  for (const r of reos) {
    const row = reoRow(r, debts);
    const lab = `ASSET_${++assetN}`;
    const occ = String(r.occupancy || "");
    const selling = occ === "Departing" && !!s.hasSellProperty && String(s.sellLinkedReoId || "") === String(r.id);
    const current = occ.startsWith("Primary") || occ === "Departing" ? "PrimaryResidence" : occ.startsWith("Second") ? "SecondHome" : "Investment";
    const intended = occ === "Departing" && !selling && row.rent > 0 ? "Investment" : current;
    const units = unitsOf(r.propType);
    assetXml.push(box("ASSET", box("OWNED_PROPERTY", [
      box("OWNED_PROPERTY_DETAIL", [
        dp("OwnedPropertyDispositionStatusType", selling ? "PendingSale" : "Retain"),
        dp("OwnedPropertyLienUPBAmount", posMoney(row.liens)),
        dp("OwnedPropertyMaintenanceExpenseAmount", posMoney(reoExtra(r, debts) - reoTypedHeloc(r, debts).payment)),
        dp("OwnedPropertyRentalIncomeGrossAmount", posMoney(row.rent)),
        row.netsRent && (row.rent > 0 || row.schedE.on) && !row.isSubject ? dp("OwnedPropertyRentalIncomeNetAmount", money(row.rentCounted - row.expenses)) : "",
        dp("OwnedPropertySubjectIndicator", tf(row.isSubject)),
      ]),
      box("PROPERTY", [
        address(splitAddress(r.address)),
        box("PROPERTY_DETAIL", [
          dp("FinancedUnitCount", units > 1 ? units : ""),
          dp("PropertyCurrentUsageType", current),
          dp("PropertyEstimatedValueAmount", posMoney(r.value)),
          dp("PropertyUsageType", intended),
        ]),
      ]),
    ]), `SequenceNumber="${assetN}" ${label(lab)}`));
    for (const o of allLabels) rel(lab, o, "ASSET_IsAssociatedWith_ROLE");
    for (const d of row.linked) if (liabLabelOfDebt.has(d.id)) rel(lab, liabLabelOfDebt.get(d.id), "ASSET_IsAssociatedWith_LIABILITY");
    // A lien typed on the property itself, with no debt row behind it.
    const own = reoTypedMortgage(r, debts);
    if (own.balance > 0 || own.payment > 0) {
      const inc = reoPayIncludes(r, debts);
      const l = addLiability({ name: "Mortgage", type: "Mortgage", balance: own.balance, monthly: own.payment, payoff: "No", owner: "Joint", includesTI: inc.tax && inc.ins, lien: "FirstLien" });
      rel(lab, l, "ASSET_IsAssociatedWith_LIABILITY");
      debtCount += 1;
    }
    const heloc = reoTypedHeloc(r, debts);
    if (heloc.payment > 0 || heloc.balance > 0) {
      const l = addLiability({ name: "HELOC", type: "HELOC", balance: heloc.balance, monthly: heloc.payment, payoff: "No", owner: "Joint", lien: row.noMortgage ? "FirstLien" : "SecondLien" });
      rel(lab, l, "ASSET_IsAssociatedWith_LIABILITY");
      debtCount += 1;
    }
    reoCount += 1;
  }

  // ── Borrowers: employers and income ───────────────────────────────────────
  const incomes = Array.isArray(s.incomes) ? s.incomes : [];
  let employerN = 0, incomeN = 0, employerCount = 0, incomeCount = 0, incomeMonthly = 0;
  const parties = roster.map((p, idx) => {
    const mine = incomes.filter((i) => (Number(i.borrower) || 1) === p.n);
    const groups = new Map();
    for (const i of mine) {
      const key = String(i.source || "").trim();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(i);
    }
    const items = [];
    const employers = [];
    const item = (type, monthly, { job = false, other = "" } = {}) => {
      const lab = `CURRENT_INCOME_ITEM_${++incomeN}`;
      items.push(box("CURRENT_INCOME_ITEM", box("CURRENT_INCOME_ITEM_DETAIL", [
        dp("CurrentIncomeMonthlyTotalAmount", money(monthly)),
        dp("EmploymentIncomeIndicator", tf(job)),
        dp("IncomeType", type),
        type === "Other" ? dp("IncomeTypeOtherDescription", other || "Other") : "",
      ]), `SequenceNumber="${incomeN}" ${label(lab)}`));
      incomeCount += 1;
      incomeMonthly += Number(monthly) || 0;
      return lab;
    };
    let primaryDone = false;
    for (const [source, rows] of groups) {
      const ended = rows.some((i) => i.end && i.end !== "");
      const jobRows = rows.filter((i) => (PAY_TYPE[i.payType] || PAY_TYPE.Other).job);
      const paid = ended ? [] : rows.map((i) => ({ i, pt: PAY_TYPE[i.payType] || PAY_TYPE.Other, monthly: incomeRowMonthly(i, now) })).filter((x) => x.monthly !== 0);
      let empLabel = "";
      if (jobRows.length && (source || ended || paid.some((x) => x.pt.job))) {
        empLabel = `EMPLOYER_${++employerN}`;
        const start = rows.map((i) => isoDate(i.start)).filter(Boolean).sort()[0] || "";
        const end = rows.map((i) => isoDate(i.end)).filter(Boolean).sort().pop() || "";
        employers.push(box("EMPLOYER", [
          box("EMPLOYMENT", [
            dp("EmploymentBorrowerSelfEmployedIndicator", tf(jobRows.some((i) => PAY_TYPE[i.payType]?.self))),
            dp("EmploymentClassificationType", ended ? "" : primaryDone ? "Secondary" : "Primary"),
            dp("EmploymentEndDate", ended ? end : ""),
            dp("EmploymentStartDate", start),
            dp("EmploymentStatusType", ended ? "Previous" : "Current"),
          ]),
          box("LEGAL_ENTITY", box("LEGAL_ENTITY_DETAIL", dp("FullName", source))),
        ], `SequenceNumber="${employerN}" ${label(empLabel)}`));
        if (!ended) primaryDone = true;
        employerCount += 1;
      }
      for (const { pt, monthly } of paid) {
        const lab = item(pt.type, monthly, { job: !!pt.job, other: pt.other });
        if (pt.job && empLabel) rel(lab, empLabel, "CURRENT_INCOME_ITEM_IsAssociatedWith_EMPLOYER");
      }
    }
    // "Other income" on the Income tab: borrowers 1 and 2 carry a total.
    const otherTotal = p.n === 1 ? Number(s.otherIncome) || 0 : p.n === 2 ? Number(s.otherIncome2) || 0 : 0;
    for (const it of otherItems(s.otherIncomeItems?.[p.n], otherTotal)) {
      const amt = Number(it.amount) || 0;
      if (!(amt > 0)) continue;
      const type = OTHER_INCOME_TYPE[it.type];
      item(type || "Other", amt, { other: it.type === "Other" || !it.type ? "Other income" : it.type });
    }
    return box("PARTY", [
      box("INDIVIDUAL", [
        idx === 0 ? box("CONTACT_POINTS", [
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim())
            ? box("CONTACT_POINT", box("CONTACT_POINT_EMAIL", dp("ContactPointEmailValue", String(email).trim()))) : "",
          phoneDigits ? box("CONTACT_POINT", [
            box("CONTACT_POINT_TELEPHONE", dp("ContactPointTelephoneValue", phoneDigits)),
            box("CONTACT_POINT_DETAIL", dp("ContactPointRoleType", "Mobile")),
          ]) : "",
        ]) : "",
        box("NAME", [dp("FirstName", p.first), dp("FullName", p.name), dp("LastName", p.last)]),
      ]),
      box("ROLES", box("ROLE", [
        box("BORROWER", [
          box("BORROWER_DETAIL", dp("BorrowerClassificationType", idx === 0 ? "Primary" : "Secondary")),
          box("CURRENT_INCOME", box("CURRENT_INCOME_ITEMS", items)),
          box("EMPLOYERS", employers),
        ]),
        box("ROLE_DETAIL", dp("PartyRoleType", "Borrower")),
      ], `SequenceNumber="1" ${label(p.label)}`)),
    ], `SequenceNumber="${idx + 1}"`);
  });

  // ── Subject property ──────────────────────────────────────────────────────
  const subj = s.propertyTBD ? { line: "", unit: "", city: "", state: "", zip: "" } : splitAddress(s.propertyAddress);
  subj.state = subj.state || stateCode(s.propertyState);
  subj.zip = subj.zip || (/^\d{5}$/.test(String(s.propertyZip || "")) ? String(s.propertyZip) : "");
  // The address search stores the street alone; the city is the ZIP's own.
  // Never `s.city`: that is the tax city, Alameda on an untouched scenario.
  if (subj.line && !subj.city) subj.city = String(zipCity || "").trim();
  if (!subj.line) notes.push(isRefi ? "No property address yet, so the file has none." : "No property address yet (still shopping), so the file has none.");
  const purpose = String(s.loanPurpose || "");
  const said = isRefi ? refiOccupancyOf(purpose) : "";
  const usage = said === "investment" || (!isRefi && /investment/i.test(purpose)) ? "Investment" : said === "second" || (!isRefi && /2nd|second/i.test(purpose)) ? "SecondHome" : "PrimaryResidence";
  const price = Number(s.salesPrice) || 0;
  const value = Number(figures.value) || 0;
  const attached = s.propType === "Condo" || s.propType === "Townhouse";
  const collateral = box("COLLATERALS", box("COLLATERAL", box("SUBJECT_PROPERTY", [
    address(subj, dp("CountyName", String(s.propertyCounty || "").replace(/\s+county$/i, "").trim())),
    box("PROPERTY_DETAIL", [
      dp("AttachmentType", s.propType ? (attached ? "Attached" : "Detached") : ""),
      dp("FinancedUnitCount", unitsOf(s.propType)),
      dp("PropertyEstimatedValueAmount", posMoney(value)),
      dp("PropertyUsageType", usage),
    ]),
    isRefi ? "" : box("SALES_CONTRACTS", box("SALES_CONTRACT", box("SALES_CONTRACT_DETAIL", dp("SalesContractAmount", posMoney(price))))),
  ]), 'SequenceNumber="1"'));

  // ── The loan ──────────────────────────────────────────────────────────────
  const mortgageType = MORTGAGE_TYPE[s.loanType];
  if (s.loanType === "Jumbo") notes.push("Jumbo goes over as a conventional loan: a 3.4 file has no jumbo type.");
  else if (!mortgageType) notes.push(`${s.loanType || "This loan type"} has no place in a 3.4 file, so it goes over as "Other". Set the program in Arive.`);
  const expense = (type, amt) => (Number(amt) > 0 ? box("HOUSING_EXPENSE", [
    dp("HousingExpensePaymentAmount", money(amt)), dp("HousingExpenseTimingType", "Proposed"), dp("HousingExpenseType", type),
  ]) : "");
  const termMonths = Number(s.term) > 0 ? Math.round(Number(s.term) * 12) : "";
  const loan = box("LOANS", box("LOAN", [
    box("AMORTIZATION", box("AMORTIZATION_RULE", [
      dp("AmortizationType", mortgageType ? "Fixed" : ""),
      dp("LoanAmortizationPeriodCount", termMonths),
      dp("LoanAmortizationPeriodType", termMonths ? "Month" : ""),
    ])),
    box("HOUSING_EXPENSES", [
      expense("FirstMortgagePrincipalAndInterest", figures.pi),
      expense("HomeownersAssociationDuesAndCondominiumFees", figures.hoa),
      expense("HomeownersInsurance", figures.ins),
      expense("MIPremium", figures.mi),
      expense("RealEstateTax", figures.tax),
    ]),
    box("LOAN_DETAIL", dp("BorrowerCount", roster.length)),
    box("ORIGINATION_SYSTEMS", box("ORIGINATION_SYSTEM", dp("LoanOriginationSystemName", "Mortgage Blueprint"))),
    isRefi ? box("REFINANCE", dp("RefinanceCashOutDeterminationType", s.refiPurpose === "Cash-Out" ? "CashOut" : "NoCashOut")) : "",
    box("TERMS_OF_LOAN", [
      dp("BaseLoanAmount", posMoney(figures.baseLoan)),
      dp("LienPriorityType", "FirstLien"),
      dp("LoanPurposeType", isRefi ? "Refinance" : "Purchase"),
      dp("MortgageType", mortgageType || "Other"),
      mortgageType ? "" : dp("MortgageTypeOtherDescription", s.loanType || "Other"),
      dp("NoteAmount", posMoney(figures.noteAmount)),
      dp("NoteRatePercent", Number(s.rate) > 0 ? Number(s.rate).toFixed(3) : ""),
    ]),
  ], `LoanRoleType="SubjectLoan" ${label("LOAN_1")}`));
  if (!isRefi && !(price > 0)) notes.push("No purchase price yet, so the file has no price or loan amount.");

  const created = now.toISOString().replace(/\.\d+Z$/, "Z");
  const body = box("MESSAGE", [
    box("ABOUT_VERSIONS", box("ABOUT_VERSION", [dp("CreatedDatetime", created), dp("DataVersionIdentifier", "201703")])),
    box("DEAL_SETS", box("DEAL_SET", box("DEALS", box("DEAL", [
      box("ASSETS", assetXml),
      collateral,
      box("LIABILITIES", liabXml),
      loan,
      box("PARTIES", parties),
      box("RELATIONSHIPS", rels),
    ])))),
  ], 'MISMOReferenceModelIdentifier="3.4.032420160128" xmlns="http://www.mismo.org/residential/2009/schemas" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:ULAD="http://www.datamodelextension.org/Schema/ULAD" xmlns:DU="http://www.datamodelextension.org/Schema/DU"');

  const fileSafe = (t) => String(t || "").replace(/[^A-Za-z0-9-]+/g, "");
  const fileName = `${[fileSafe(roster[0].last), fileSafe(roster[0].first)].filter(Boolean).join("-") || "Blueprint"}-FannieMae-3.4.xml`;

  return {
    ok: true, reason: "",
    xml: `<?xml version="1.0" encoding="UTF-8"?>\n${indent(body)}\n`,
    fileName,
    counts: { borrowers: roster.length, employers: employerCount, incomes: incomeCount, assets: accounts.length, debts: debtCount, reos: reoCount },
    summary: {
      borrowers: roster.map((p) => p.name).join(" & "),
      purpose: isRefi ? "Refinance" : "Purchase",
      loanType: s.loanType || "",
      noteAmount: Number(figures.noteAmount) > 0 ? Number(figures.noteAmount) : 0,
      rate: Number(s.rate) > 0 ? Number(s.rate) : 0,
      property: [subj.line && (subj.unit ? `${subj.line} #${subj.unit}` : subj.line), subj.city, [subj.state, subj.zip].filter(Boolean).join(" ")].filter(Boolean).join(", "),
      incomeMonthly,
      assetTotal: accounts.reduce((t, a) => t + (Number(a.value) || 0), 0),
      debtMonthly,
    },
    notes,
    missing: MISSING,
  };
}

/** What a 3.4 file can carry that Blueprint never holds. */
export const MISSING = [
  "Social Security numbers and dates of birth",
  "current and past home addresses",
  "employer addresses, phone numbers and job titles",
  "declarations and the demographic questions",
  "account numbers and credit scores",
];
